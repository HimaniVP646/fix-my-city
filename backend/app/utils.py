import os
import re
import uuid
from datetime import datetime, timezone
from functools import wraps

from bson import ObjectId
from bson.errors import InvalidId
from flask import jsonify, g, current_app
from flask_jwt_extended import verify_jwt_in_request, get_jwt_identity

from .database import get_db

# ---------- Constants ----------

CATEGORIES = [
    "Road Damage/Potholes",
    "Garbage",
    "Water Leakage",
    "Streetlight",
    "Drainage",
    "Public Infrastructure",
    "Public Nuisance & Misuse",
    "Other"
]

CATEGORY_SUBCATEGORIES = {
    "Public Nuisance & Misuse": [
        "Public Spitting",
        "Public Littering",
        "Vandalism",
        "Damage to Public Property",
        "Illegal Dumping",
        "Misuse of Public Facilities"
    ]
}

PRIORITIES = ["Low", "Medium", "High", "Critical"]
STATUSES = ["Pending", "Verified", "Assigned", "In Progress",
            "Resolution Pending", "Resolved", "Rejected"]

# (previous_status, new_status) -> roles allowed to perform the transition
TRANSITIONS = {
    ("Pending", "Verified"): ["admin"],
    ("Pending", "Rejected"): ["admin"],
    ("Verified", "Assigned"): ["admin"],
    ("Verified", "Rejected"): ["admin"],
    ("Assigned", "In Progress"): ["worker"],
    ("In Progress", "Resolution Pending"): ["worker"],
    ("Resolution Pending", "Resolved"): ["admin"],
    ("Resolution Pending", "In Progress"): ["admin"],  # admin sends work back for rework
}

ALLOWED_EXTENSIONS = {"jpg", "jpeg", "png", "webp", "gif"}
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
PHONE_RE = re.compile(r"^[0-9+\-\s]{7,15}$")


# ---------- Responses ----------
def success(message="OK", data=None, status=200):
    return jsonify({"success": True, "message": message, "data": data}), status


def error(message="Something went wrong", status=400, errors=None):
    body = {"success": False, "message": message}
    if errors:
        body["errors"] = errors
    return jsonify(body), status


# ---------- Helpers ----------
def utcnow():
    return datetime.now(timezone.utc)


def to_object_id(value):
    """Return ObjectId or None if the value is not a valid ObjectId."""
    try:
        return ObjectId(str(value))
    except (InvalidId, TypeError):
        return None


def clean_str(value, max_len=500):
    if value is None:
        return ""
    return str(value).strip()[:max_len]


def serialize(obj):
    """Make Mongo documents JSON-safe: ObjectId->str, datetime->ISO, _id->id, drop password_hash."""
    if isinstance(obj, list):
        return [serialize(i) for i in obj]
    if isinstance(obj, dict):
        out = {}
        for k, v in obj.items():
            if k == "password_hash":
                continue
            out["id" if k == "_id" else k] = serialize(v)
        return out
    if isinstance(obj, ObjectId):
        return str(obj)
    if isinstance(obj, datetime):
        if obj.tzinfo is None:
            obj = obj.replace(tzinfo=timezone.utc)
        return obj.isoformat().replace("+00:00", "Z")
    return obj


def can_transition(previous, new, role):
    return role in TRANSITIONS.get((previous, new), [])


def next_complaint_id(db):
    doc = db.counters.find_one_and_update(
        {"_id": "complaint_id"}, {"$inc": {"seq": 1}},
        upsert=True, return_document=True)
    return f"FMC-{1000 + doc['seq']}"


def log_status(db, complaint_oid, user_oid, previous, new, remarks="", image_url=None):
    """complaint_id here is the complaint's ObjectId (_id), not the FMC-xxxx code."""
    db.status_history.insert_one({
        "complaint_id": complaint_oid,
        "updated_by": user_oid,
        "previous_status": previous,
        "new_status": new,
        "remarks": remarks,
        "image_url": image_url,
        "updated_at": utcnow(),
    })


# ---------- Image upload ----------
def _looks_like_image(header: bytes):
    return (header.startswith(b"\xff\xd8\xff") or header.startswith(b"\x89PNG\r\n\x1a\n")
            or header[:6] in (b"GIF87a", b"GIF89a")
            or (header[:4] == b"RIFF" and header[8:12] == b"WEBP"))


def save_image(file_storage):
    """Validate and save an uploaded image. Returns URL path like /uploads/<name>.
    Raises ValueError with a user-friendly message on invalid files."""
    if not file_storage or not file_storage.filename:
        raise ValueError("Empty file")
    ext = file_storage.filename.rsplit(".", 1)[-1].lower() if "." in file_storage.filename else ""
    if ext not in ALLOWED_EXTENSIONS:
        raise ValueError("Only jpg, jpeg, png, webp and gif images are allowed")
    header = file_storage.stream.read(12)
    file_storage.stream.seek(0, os.SEEK_END)
    size = file_storage.stream.tell()
    file_storage.stream.seek(0)
    if not _looks_like_image(header):
        raise ValueError("File content is not a valid image")
    max_mb = current_app.config["MAX_UPLOAD_MB"]
    if size > max_mb * 1024 * 1024:
        raise ValueError(f"Each image must be {max_mb} MB or smaller")
    filename = f"{uuid.uuid4().hex}.{ext}"
    file_storage.save(os.path.join(current_app.config["UPLOAD_FOLDER"], filename))
    return f"/uploads/{filename}"


# ---------- Auth decorator ----------
def roles_required(*roles):
    """Require a valid JWT. If roles are given, the user must have one of them.
    The user is reloaded from the DB on every request (so deactivation works instantly)
    and stored in flask.g.current_user."""
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            verify_jwt_in_request()
            uid = to_object_id(get_jwt_identity())
            user = get_db().users.find_one({"_id": uid}) if uid else None
            if not user or not user.get("is_active", True):
                return error("Account not found or deactivated", 401)
            if roles and user["role"] not in roles:
                return error("You do not have permission to perform this action", 403)
            g.current_user = user
            return fn(*args, **kwargs)
        return wrapper
    return decorator
