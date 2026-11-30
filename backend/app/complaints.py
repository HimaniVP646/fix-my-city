
import os
import re
import json

from flask import Blueprint, request, g, current_app

from .database import get_db
from .utils import (
    success, error, serialize, utcnow, clean_str,
    to_object_id, roles_required, save_image,
    next_complaint_id, log_status, can_transition,
    CATEGORIES, CATEGORY_SUBCATEGORIES
)

complaints_bp = Blueprint("complaints", __name__, url_prefix="/api/complaints")
CODE_RE = re.compile(r"^FMC-\d+$", re.I)
MAX_IMAGES = 3


# ================= Shared helpers =================

def find_complaint(db, ref):
    """Find by ObjectId string OR complaint code."""
    oid = to_object_id(ref)

    if oid:
        return db.complaints.find_one({"_id": oid})

    if CODE_RE.match(str(ref)):
        return db.complaints.find_one({"complaint_id": str(ref).upper()})

    return None


def can_view(user, complaint):
    if user["role"] == "admin":
        return True

    if user["role"] == "citizen":
        return complaint["user_id"] == user["_id"]

    if user["role"] == "worker":
        return complaint.get("assigned_worker_id") == user["_id"]

    return False


def get_page_args():
    try:
        page = max(1, int(request.args.get("page", 1)))
        limit = min(100, max(1, int(request.args.get("limit", 20))))
    except ValueError:
        page, limit = 1, 20

    return page, limit


def enrich_complaints(db, complaints, include_citizen=False):
    """Attach department, worker and optionally citizen information."""

    dept_ids = {
        c["department_id"]
        for c in complaints
        if c.get("department_id")
    }

    people_ids = {
        c["assigned_worker_id"]
        for c in complaints
        if c.get("assigned_worker_id")
    }

    if include_citizen:
        people_ids |= {c["user_id"] for c in complaints}

    depts = {
        d["_id"]: d["department_name"]
        for d in db.departments.find(
            {"_id": {"$in": list(dept_ids)}}
        )
    }

    people = {
        u["_id"]: u
        for u in db.users.find(
            {"_id": {"$in": list(people_ids)}}
        )
    }

    out = []

    for c in complaints:
        item = serialize(c)
        item["department_name"] = depts.get(c.get("department_id"))

        w = people.get(c.get("assigned_worker_id"))

        item["assigned_worker"] = (
            {
                "id": str(w["_id"]),
                "name": w["name"],
                "phone": w.get("phone", "")
            } if w else None
        )

        if include_citizen:
            u = people.get(c["user_id"])

            item["citizen"] = (
                {
                    "id": str(u["_id"]),
                    "name": u["name"],
                    "email": u["email"],
                    "phone": u.get("phone", "")
                } if u else None
            )

        out.append(item)

    return out


def get_history(db, complaint_oid):
    rows = list(
        db.status_history.find(
            {"complaint_id": complaint_oid}
        ).sort("updated_at", 1)
    )

    users = {
        u["_id"]: u
        for u in db.users.find({
            "_id": {
                "$in": list({
                    r["updated_by"] for r in rows
                })
            }
        })
    }

    out = []

    for r in rows:
        item = serialize(r)
        u = users.get(r["updated_by"])

        item["updated_by_name"] = u["name"] if u else "Unknown"
        item["updated_by_role"] = u["role"] if u else None

        out.append(item)

    return out


def apply_transition(
    db, complaint, new_status, user,
    remarks="", extra_set=None, image_url=None
):
    """Enforce role-based status transitions."""

    prev = complaint["status"]

    if not can_transition(prev, new_status, user["role"]):
        return False, (
            f"A {user['role']} cannot change status "
            f"from '{prev}' to '{new_status}'"
        )

    now = utcnow()

    update = {
        "status": new_status,
        "updated_at": now
    }

    if new_status == "Resolved":
        update["resolved_at"] = now

    if extra_set:
        update.update(extra_set)

    res = db.complaints.update_one(
        {
            "_id": complaint["_id"],
            "status": prev
        },
        {"$set": update}
    )

    if res.matched_count == 0:
        return False, (
            "Complaint was modified by someone else. "
            "Please refresh and retry"
        )

    log_status(
        db,
        complaint["_id"],
        user["_id"],
        prev,
        new_status,
        remarks,
        image_url
    )

    return True, "Status updated"


def _coord(value, low, high, label):
    if value in (None, ""):
        return None

    try:
        f = float(value)
    except (TypeError, ValueError):
        raise ValueError(f"{label} must be a number")

    if not low <= f <= high:
        raise ValueError(f"{label} is out of range")

    return f


def _remove_files(urls):
    """Remove uploaded files using only their stored filenames."""

    upload_folder = current_app.config["UPLOAD_FOLDER"]

    for url in urls:
        try:
            filename = os.path.basename(
                str(url).split("?")[0]
            )

            if not filename:
                continue

            file_path = os.path.join(upload_folder, filename)

            if os.path.isfile(file_path):
                os.remove(file_path)

        except OSError:
            pass


def _get_request_data():
    if request.form:
        return request.form

    return request.get_json(silent=True) or {}


def _parse_remove_images(value):
    """Accept a list or a JSON-encoded list of image URLs."""

    if value in (None, ""):
        return []

    if isinstance(value, str):
        try:
            value = json.loads(value)
        except (ValueError, TypeError):
            raise ValueError("Invalid image removal data")

    if not isinstance(value, list):
        raise ValueError("Image removal data must be a list")

    if not all(isinstance(url, str) for url in value):
        raise ValueError("Invalid image URL")

    return value


# ================= Citizen routes =================

@complaints_bp.post("")
@complaints_bp.post("/")
@roles_required("citizen")
def create_complaint():
    """Accept JSON or multipart/form-data with optional images."""

    db = get_db()
    data = _get_request_data()

    title = clean_str(data.get("title"), 150)
    description = clean_str(data.get("description"), 2000)
    category = clean_str(data.get("category"), 60)
    subcategory = clean_str(data.get("subcategory"), 80)
    address = clean_str(data.get("address"), 300)

    errors = {}

    if len(title) < 5:
        errors["title"] = "Title must be at least 5 characters"

    if len(description) < 10:
        errors["description"] = (
            "Description must be at least 10 characters"
        )

    if category not in CATEGORIES:
        errors["category"] = "Choose a valid category"

    allowed_subcategories = CATEGORY_SUBCATEGORIES.get(category, [])

    if allowed_subcategories:
        if subcategory not in allowed_subcategories:
            errors["subcategory"] = (
                "Choose a valid subcategory for this category"
            )
    elif subcategory:
        errors["subcategory"] = (
            "This category does not support subcategories"
        )

    try:
        lat = _coord(
            data.get("latitude"), -90, 90, "Latitude"
        )
    except ValueError as e:
        errors["latitude"] = str(e)
        lat = None

    try:
        lng = _coord(
            data.get("longitude"), -180, 180, "Longitude"
        )
    except ValueError as e:
        errors["longitude"] = str(e)
        lng = None

    if (lat is None) != (lng is None):
        errors["location"] = (
            "Provide both latitude and longitude"
        )

    if not address and lat is not None and lng is not None:
        address = f"{lat}, {lng}"

    if len(address) < 3:
        errors["address"] = "Location address is required"

    files = [
        f for f in request.files.getlist("images")
        if f and f.filename
    ]

    if len(files) > MAX_IMAGES:
        errors["images"] = (
            f"You can upload at most {MAX_IMAGES} images"
        )

    if errors:
        return error("Validation failed", 400, errors)

    image_urls = []

    try:
        for f in files:
            image_urls.append(save_image(f))
    except ValueError as e:
        _remove_files(image_urls)
        return error(
            "Image upload failed",
            400,
            {"images": str(e)}
        )

    now = utcnow()

    complaint = {
        "complaint_id": next_complaint_id(db),
        "user_id": g.current_user["_id"],
        "title": title,
        "description": description,
        "category": category,
        "subcategory": subcategory or None,
        "location": {
            "address": address,
            "latitude": lat,
            "longitude": lng
        },
        "image_urls": image_urls,
        "completion_image_urls": [],
        "department_id": None,
        "assigned_worker_id": None,
        "priority": "Medium",
        "status": "Pending",
        "created_at": now,
        "updated_at": now,
        "resolved_at": None
    }

    res = db.complaints.insert_one(complaint)
    complaint["_id"] = res.inserted_id

    log_status(
        db,
        complaint["_id"],
        g.current_user["_id"],
        None,
        "Pending",
        "Complaint submitted"
    )

    return success(
        "Complaint submitted successfully",
        enrich_complaints(db, [complaint])[0],
        201
    )


# ================= Edit complaint =================

@complaints_bp.patch("/<ref>")
@roles_required("citizen")
def edit_complaint(ref):
    """Edit own Pending complaint and manage its images."""

    db = get_db()

    complaint = find_complaint(db, ref)

    if not complaint:
        return error("Complaint not found", 404)

    if complaint["user_id"] != g.current_user["_id"]:
        return error(
            "You cannot edit another citizen's complaint",
            403
        )

    if complaint["status"] != "Pending":
        return error(
            "Only Pending complaints can be edited",
            409
        )

    data = _get_request_data()

    title = clean_str(
        data.get("title", complaint["title"]), 150
    )

    description = clean_str(
        data.get("description", complaint["description"]), 2000
    )

    category = clean_str(
        data.get("category", complaint["category"]), 60
    )

    subcategory = clean_str(
        data.get(
            "subcategory",
            complaint.get("subcategory") or ""
        ),
        80
    )

    old_location = complaint.get("location", {})

    address = clean_str(
        data.get("address", old_location.get("address", "")),
        300
    )

    errors = {}

    if len(title) < 5:
        errors["title"] = "Title must be at least 5 characters"

    if len(description) < 10:
        errors["description"] = (
            "Description must be at least 10 characters"
        )

    if category not in CATEGORIES:
        errors["category"] = "Choose a valid category"

    allowed_subcategories = CATEGORY_SUBCATEGORIES.get(category, [])

    if allowed_subcategories:
        if subcategory not in allowed_subcategories:
            errors["subcategory"] = (
                "Choose a valid subcategory for this category"
            )
    elif subcategory:
        errors["subcategory"] = (
            "This category does not support subcategories"
        )

    # Preserve coordinates if the frontend does not send them.
    if "latitude" in data or "longitude" in data:
        try:
            lat = _coord(
                data.get("latitude"), -90, 90, "Latitude"
            )
        except ValueError as e:
            errors["latitude"] = str(e)
            lat = None

        try:
            lng = _coord(
                data.get("longitude"), -180, 180, "Longitude"
            )
        except ValueError as e:
            errors["longitude"] = str(e)
            lng = None

        if (lat is None) != (lng is None):
            errors["location"] = (
                "Provide both latitude and longitude"
            )
    else:
        lat = old_location.get("latitude")
        lng = old_location.get("longitude")

    if len(address) < 3:
        errors["address"] = "Location address is required"

    try:
        remove_images = _parse_remove_images(
            data.get("remove_images")
        )
    except ValueError as e:
        errors["images"] = str(e)
        remove_images = []

    existing_images = complaint.get("image_urls", [])

    # A citizen can remove only images belonging to this complaint.
    if any(url not in existing_images for url in remove_images):
        errors["images"] = (
            "One or more selected images do not belong to this complaint"
        )

    remaining_images = [
        url for url in existing_images
        if url not in remove_images
    ]

    new_files = [
        f for f in request.files.getlist("images")
        if f and f.filename
    ]

    if len(remaining_images) + len(new_files) > MAX_IMAGES:
        errors["images"] = (
            f"You can have at most {MAX_IMAGES} images per complaint"
        )

    if errors:
        return error("Validation failed", 400, errors)

    new_image_urls = []

    try:
        for f in new_files:
            new_image_urls.append(save_image(f))

    except ValueError as e:
        _remove_files(new_image_urls)

        return error(
            "Image upload failed",
            400,
            {"images": str(e)}
        )

    updated_images = remaining_images + new_image_urls

    update_data = {
        "title": title,
        "description": description,
        "category": category,
        "subcategory": subcategory or None,
        "location": {
            "address": address,
            "latitude": lat,
            "longitude": lng
        },
        "image_urls": updated_images,
        "updated_at": utcnow()
    }

    result = db.complaints.update_one(
        {
            "_id": complaint["_id"],
            "user_id": g.current_user["_id"],
            "status": "Pending"
        },
        {"$set": update_data}
    )

    if result.matched_count == 0:
        _remove_files(new_image_urls)

        return error(
            "Complaint can no longer be edited. Please refresh",
            409
        )

    # Remove old image files only after the database update succeeds.
    _remove_files(remove_images)

    updated_complaint = db.complaints.find_one(
        {"_id": complaint["_id"]}
    )

    return success(
        "Complaint updated successfully",
        enrich_complaints(db, [updated_complaint])[0]
    )


# ================= Delete complaint =================

@complaints_bp.delete("/<ref>")
@roles_required("citizen")
def delete_complaint(ref):
    """Delete own Pending complaint and its associated records."""

    db = get_db()

    complaint = find_complaint(db, ref)

    if not complaint:
        return error("Complaint not found", 404)

    if complaint["user_id"] != g.current_user["_id"]:
        return error(
            "You cannot delete another citizen's complaint",
            403
        )

    if complaint["status"] != "Pending":
        return error(
            "Only Pending complaints can be deleted",
            409
        )

    # Include both citizen and completion images in cleanup.
    image_urls = (
        complaint.get("image_urls", [])
        + complaint.get("completion_image_urls", [])
    )

    # Check status again in the delete operation to avoid deleting
    # a complaint that was verified at the same time.
    result = db.complaints.delete_one({
        "_id": complaint["_id"],
        "user_id": g.current_user["_id"],
        "status": "Pending"
    })

    if result.deleted_count == 0:
        return error(
            "Complaint can no longer be deleted. Please refresh",
            409
        )

    db.status_history.delete_many({
        "complaint_id": complaint["_id"]
    })

    db.feedback.delete_many({
        "complaint_id": complaint["_id"]
    })

    _remove_files(image_urls)

    return success(
        "Complaint deleted successfully",
        {"complaint_id": complaint["complaint_id"]}
    )


# ================= Citizen listing and detail routes =================

@complaints_bp.get("/my")
@roles_required("citizen")
def my_complaints():
    db = get_db()

    query = {"user_id": g.current_user["_id"]}

    status = clean_str(request.args.get("status"), 30)

    if status:
        query["status"] = status

    page, limit = get_page_args()

    total = db.complaints.count_documents(query)

    docs = list(
        db.complaints.find(query)
        .sort("created_at", -1)
        .skip((page - 1) * limit)
        .limit(limit)
    )

    return success("Your complaints", {
        "items": enrich_complaints(db, docs),
        "total": total,
        "page": page,
        "limit": limit,
        "pages": (total + limit - 1) // limit
    })


@complaints_bp.get("/<ref>")
@roles_required()
def complaint_detail(ref):
    db = get_db()

    c = find_complaint(db, ref)

    if not c:
        return error("Complaint not found", 404)

    if not can_view(g.current_user, c):
        return error("You do not have access to this complaint", 403)

    include_citizen = g.current_user["role"] != "citizen"

    return success(
        "Complaint details",
        enrich_complaints(db, [c], include_citizen)[0]
    )


@complaints_bp.get("/<ref>/history")
@roles_required()
def complaint_history(ref):
    db = get_db()

    c = find_complaint(db, ref)

    if not c:
        return error("Complaint not found", 404)

    if not can_view(g.current_user, c):
        return error("You do not have access to this complaint", 403)

    return success("Status history", {
        "complaint_id": c["complaint_id"],
        "current_status": c["status"],
        "history": get_history(db, c["_id"])
    })
