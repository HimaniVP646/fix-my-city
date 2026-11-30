from flask import Blueprint, request, g

from .database import get_db
from .complaints import (find_complaint, enrich_complaints, get_history, get_page_args,
                         apply_transition, _remove_files, MAX_IMAGES)
from .utils import (success, error, utcnow, clean_str, roles_required, save_image,
                    log_status, can_transition, STATUSES)

worker_bp = Blueprint("worker", __name__, url_prefix="/api/worker")


def _my_task(db, ref):
    """Return (complaint, None) if assigned to the logged-in worker, else (None, error_response)."""
    c = find_complaint(db, ref)
    if not c:
        return None, error("Task not found", 404)
    if c.get("assigned_worker_id") != g.current_user["_id"]:
        return None, error("This task is not assigned to you", 403)
    return c, None


def _form_data():
    return request.form if request.form else (request.get_json(silent=True) or {})


def _save_uploaded_images():
    """Save 'images' files from the request. Raises ValueError with a friendly message."""
    files = [f for f in request.files.getlist("images") if f and f.filename]
    if len(files) > MAX_IMAGES:
        raise ValueError(f"You can upload at most {MAX_IMAGES} images at a time")
    saved = []
    try:
        for f in files:
            saved.append(save_image(f))
    except ValueError:
        _remove_files(saved)
        raise
    return saved


@worker_bp.get("/tasks")
@roles_required("worker")
def my_tasks():
    """Optional query params: status, page, limit"""
    db = get_db()
    q = {"assigned_worker_id": g.current_user["_id"]}
    status = clean_str(request.args.get("status"), 30)
    if status:
        if status not in STATUSES:
            return error("Invalid status filter", 400)
        q["status"] = status
    page, limit = get_page_args()
    total = db.complaints.count_documents(q)
    docs = list(db.complaints.find(q).sort("updated_at", -1).skip((page - 1) * limit).limit(limit))
    return success("Your tasks", {
        "items": enrich_complaints(db, docs, include_citizen=True), "total": total,
        "page": page, "limit": limit, "pages": (total + limit - 1) // limit})


@worker_bp.get("/tasks/<ref>")
@roles_required("worker")
def task_detail(ref):
    db = get_db()
    c, err = _my_task(db, ref)
    if err:
        return err
    data = enrich_complaints(db, [c], include_citizen=True)[0]
    data["history"] = get_history(db, c["_id"])
    return success("Task details", data)


@worker_bp.patch("/tasks/<ref>/status")
@roles_required("worker")
def update_status(ref):
    """Body (JSON or multipart/form-data):
       status: "In Progress" (start work)  or  "Resolution Pending" (submit for admin verification)
       remarks: text (required for Resolution Pending)
       images: optional files (completion photos). At least one completion image is required
               to submit for verification (either in this request or uploaded earlier)."""
    db = get_db()
    c, err = _my_task(db, ref)
    if err:
        return err
    data = _form_data()
    new_status = clean_str(data.get("status"), 30)
    remarks = clean_str(data.get("remarks"), 500)

    if new_status not in ("In Progress", "Resolution Pending"):
        if new_status in STATUSES:
            return error("Workers can only set 'In Progress' or 'Resolution Pending'. "
                         "Only an administrator can mark a complaint Resolved", 403)
        return error("Invalid status", 400)
    if not can_transition(c["status"], new_status, "worker"):
        return error(f"Cannot change status from '{c['status']}' to '{new_status}'", 409)
    if new_status == "Resolution Pending" and len(remarks) < 3:
        return error("Remarks are required when submitting completed work", 400)

    try:
        images = _save_uploaded_images()
    except ValueError as e:
        return error("Image upload failed", 400, {"images": str(e)})
    if new_status == "Resolution Pending" and not images and not c.get("completion_image_urls"):
        return error("Please upload at least one completion image", 400,
                     {"images": "At least one completion image is required"})

    ok, msg = apply_transition(db, c, new_status, g.current_user,
                               remarks or "Work started", image_url=images[0] if images else None)
    if not ok:
        _remove_files(images)
        return error(msg, 409)
    if images:
        db.complaints.update_one({"_id": c["_id"]},
                                 {"$push": {"completion_image_urls": {"$each": images}}})
    message = ("Work started" if new_status == "In Progress"
               else "Work submitted for administrator verification")
    return success(message, enrich_complaints(db, [find_complaint(db, ref)], True)[0])


@worker_bp.post("/tasks/<ref>/progress")
@roles_required("worker")
def add_progress(ref):
    """Add a progress remark (and optional images) while status is 'In Progress'.
       Body (JSON or multipart/form-data): remarks (required), images (optional files)."""
    db = get_db()
    c, err = _my_task(db, ref)
    if err:
        return err
    if c["status"] != "In Progress":
        return error("Progress can only be added while the task is 'In Progress'. "
                     "Start the work first", 409)
    data = _form_data()
    remarks = clean_str(data.get("remarks"), 500)
    if len(remarks) < 3:
        return error("Remarks are required", 400, {"remarks": "Enter at least 3 characters"})
    try:
        images = _save_uploaded_images()
    except ValueError as e:
        return error("Image upload failed", 400, {"images": str(e)})

    update = {"$set": {"updated_at": utcnow()}}
    if images:
        update["$push"] = {"completion_image_urls": {"$each": images}}
    db.complaints.update_one({"_id": c["_id"]}, update)
    log_status(db, c["_id"], g.current_user["_id"], "In Progress", "In Progress",
               remarks, images[0] if images else None)
    return success("Progress added", {"history": get_history(db, c["_id"])}, 201)
