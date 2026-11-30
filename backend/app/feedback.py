from flask import Blueprint, request, g
from pymongo.errors import DuplicateKeyError

from .database import get_db
from .complaints import find_complaint, can_view
from .utils import success, error, serialize, utcnow, clean_str, roles_required

feedback_bp = Blueprint("feedback", __name__, url_prefix="/api")


@feedback_bp.post("/complaints/<ref>/feedback")
@roles_required("citizen")
def submit_feedback(ref):
    """Body: {"rating": 1-5, "comment": "..."} - only for your own Resolved complaints, once."""
    db = get_db()
    c = find_complaint(db, ref)
    if not c or c["user_id"] != g.current_user["_id"]:
        return error("Complaint not found", 404)
    if c["status"] != "Resolved":
        return error("Feedback can only be given after the complaint is resolved", 409)
    data = request.get_json(silent=True) or {}
    try:
        rating = int(data.get("rating"))
    except (TypeError, ValueError):
        rating = 0
    if not 1 <= rating <= 5:
        return error("Rating must be a whole number from 1 to 5", 400)
    doc = {"complaint_id": c["_id"], "citizen_id": g.current_user["_id"], "rating": rating,
           "comment": clean_str(data.get("comment"), 500), "created_at": utcnow()}
    try:
        res = db.feedback.insert_one(doc)
    except DuplicateKeyError:
        return error("Feedback has already been submitted for this complaint", 409)
    doc["_id"] = res.inserted_id
    return success("Thank you for your feedback", serialize(doc), 201)


@feedback_bp.get("/complaints/<ref>/feedback")
@roles_required("citizen", "admin")
def get_feedback(ref):
    db = get_db()
    c = find_complaint(db, ref)
    if not c:
        return error("Complaint not found", 404)
    if not can_view(g.current_user, c):
        return error("You do not have access to this complaint", 403)
    fb = db.feedback.find_one({"complaint_id": c["_id"]})
    return success("Feedback", serialize(fb) if fb else None)


@feedback_bp.get("/admin/feedback")
@roles_required("admin")
def list_feedback():
    db = get_db()
    rows = list(db.feedback.find().sort("created_at", -1).limit(200))
    codes = {c["_id"]: c["complaint_id"] for c in db.complaints.find(
        {"_id": {"$in": [r["complaint_id"] for r in rows]}})}
    items = []
    for r in rows:
        item = serialize(r)
        item["complaint_code"] = codes.get(r["complaint_id"])
        items.append(item)
    avg = round(sum(r["rating"] for r in rows) / len(rows), 2) if rows else None
    return success("Feedback", {"items": items, "average_rating": avg, "count": len(rows)})
