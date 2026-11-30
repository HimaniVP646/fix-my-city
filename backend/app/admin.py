import re

from flask import Blueprint, request, g
from pymongo.errors import DuplicateKeyError
from werkzeug.security import generate_password_hash

from .database import get_db
from .complaints import (find_complaint, enrich_complaints, get_history, get_page_args,
                         apply_transition)
from .utils import (success, error, serialize, utcnow, clean_str, to_object_id, roles_required,
                    log_status, EMAIL_RE, PHONE_RE, CATEGORIES, PRIORITIES, STATUSES)

admin_bp = Blueprint("admin", __name__, url_prefix="/api/admin")
ACTIVE_WORK = ["Assigned", "In Progress", "Resolution Pending"]


def _load(ref):
    c = find_complaint(get_db(), ref)
    return c


# ---------- Complaints ----------
@admin_bp.get("/complaints")
@roles_required("admin")
def list_complaints():
    """Filters (query params): status, category, priority, department (id), worker (id), search, page, limit"""
    db = get_db()
    q = {}
    status = clean_str(request.args.get("status"), 30)
    category = clean_str(request.args.get("category"), 60)
    priority = clean_str(request.args.get("priority"), 20)
    if status:
        if status not in STATUSES:
            return error("Invalid status filter", 400)
        q["status"] = status
    if category:
        if category not in CATEGORIES:
            return error("Invalid category filter", 400)
        q["category"] = category
    if priority:
        if priority not in PRIORITIES:
            return error("Invalid priority filter", 400)
        q["priority"] = priority
    for param, field in (("department", "department_id"), ("worker", "assigned_worker_id")):
        val = request.args.get(param)
        if val:
            oid = to_object_id(val)
            if not oid:
                return error(f"Invalid {param} id", 400)
            q[field] = oid
    search = clean_str(request.args.get("search"), 80)
    if search:
        rx = {"$regex": re.escape(search), "$options": "i"}
        q["$or"] = [{"complaint_id": rx}, {"title": rx}, {"location.address": rx}]

    page, limit = get_page_args()
    total = db.complaints.count_documents(q)
    docs = list(db.complaints.find(q).sort("created_at", -1)
                .skip((page - 1) * limit).limit(limit))
    return success("Complaints", {
        "items": enrich_complaints(db, docs, include_citizen=True), "total": total,
        "page": page, "limit": limit, "pages": (total + limit - 1) // limit})


@admin_bp.get("/complaints/<ref>")
@roles_required("admin")
def complaint_detail(ref):
    db = get_db()
    c = _load(ref)
    if not c:
        return error("Complaint not found", 404)
    data = enrich_complaints(db, [c], include_citizen=True)[0]
    data["history"] = get_history(db, c["_id"])
    return success("Complaint details", data)


@admin_bp.patch("/complaints/<ref>/verify")
@roles_required("admin")
def verify_complaint(ref):
    """Body: {"action": "verify" | "reject", "remarks": "..."}  (remarks required for reject)"""
    db = get_db()
    c = _load(ref)
    if not c:
        return error("Complaint not found", 404)
    data = request.get_json(silent=True) or {}
    action = clean_str(data.get("action") or "verify", 10).lower()
    remarks = clean_str(data.get("remarks"), 500)
    if action not in ("verify", "reject"):
        return error("action must be 'verify' or 'reject'", 400)
    if action == "reject" and len(remarks) < 3:
        return error("Remarks are required when rejecting a complaint", 400)
    new_status = "Verified" if action == "verify" else "Rejected"
    ok, msg = apply_transition(db, c, new_status, g.current_user,
                               remarks or "Complaint verified by administrator")
    if not ok:
        return error(msg, 409)
    return success(f"Complaint {new_status.lower()}",
                   enrich_complaints(db, [_load(ref)], True)[0])


@admin_bp.patch("/complaints/<ref>/assign")
@roles_required("admin")
def assign_complaint(ref):
    """Body: {"department_id": "...", "worker_id": "...", "priority": "High" (optional), "remarks": "..."}
    Works for 'Verified' complaints (first assignment) and 'Assigned' complaints (reassignment)."""
    db = get_db()
    c = _load(ref)
    if not c:
        return error("Complaint not found", 404)
    data = request.get_json(silent=True) or {}
    dept_id = to_object_id(data.get("department_id"))
    worker_id = to_object_id(data.get("worker_id"))
    remarks = clean_str(data.get("remarks"), 500)
    if not dept_id or not worker_id:
        return error("Valid department_id and worker_id are required", 400)
    dept = db.departments.find_one({"_id": dept_id, "is_active": True})
    if not dept:
        return error("Department not found", 404)
    worker = db.users.find_one({"_id": worker_id, "role": "worker", "is_active": True})
    if not worker:
        return error("Worker not found or inactive", 404)
    if worker.get("department_id") != dept_id:
        return error("This worker does not belong to the selected department", 400)

    extra = {"department_id": dept_id, "assigned_worker_id": worker_id}
    priority = clean_str(data.get("priority"), 20)
    if priority:
        if priority not in PRIORITIES:
            return error("Invalid priority", 400)
        extra["priority"] = priority
    note = remarks or f"Assigned to {dept['department_name']} - {worker['name']}"

    if c["status"] == "Verified":
        ok, msg = apply_transition(db, c, "Assigned", g.current_user, note, extra_set=extra)
        if not ok:
            return error(msg, 409)
    elif c["status"] == "Assigned":   # reassignment before work has started
        extra["updated_at"] = utcnow()
        db.complaints.update_one({"_id": c["_id"], "status": "Assigned"}, {"$set": extra})
        log_status(db, c["_id"], g.current_user["_id"], "Assigned", "Assigned",
                   remarks or f"Reassigned to {dept['department_name']} - {worker['name']}")
    else:
        return error(f"Cannot assign a complaint that is '{c['status']}'. "
                     "It must be Verified (or Assigned for reassignment)", 409)
    return success("Complaint assigned", enrich_complaints(db, [_load(ref)], True)[0])


@admin_bp.patch("/complaints/<ref>/priority")
@roles_required("admin")
def set_priority(ref):
    """Body: {"priority": "Low" | "Medium" | "High" | "Critical"}"""
    db = get_db()
    c = _load(ref)
    if not c:
        return error("Complaint not found", 404)
    priority = clean_str((request.get_json(silent=True) or {}).get("priority"), 20)
    if priority not in PRIORITIES:
        return error(f"priority must be one of {PRIORITIES}", 400)
    if c["status"] in ("Resolved", "Rejected"):
        return error("Priority cannot be changed on a closed complaint", 409)
    db.complaints.update_one({"_id": c["_id"]},
                             {"$set": {"priority": priority, "updated_at": utcnow()}})
    log_status(db, c["_id"], g.current_user["_id"], c["status"], c["status"],
               f"Priority changed from {c['priority']} to {priority}")
    return success("Priority updated", enrich_complaints(db, [_load(ref)], True)[0])


@admin_bp.patch("/complaints/<ref>/resolve")
@roles_required("admin")
def resolve_complaint(ref):
    """Final verification of completed work (status must be 'Resolution Pending').
    Body: {"action": "approve" | "rework", "remarks": "..."}  (remarks required for rework)"""
    db = get_db()
    c = _load(ref)
    if not c:
        return error("Complaint not found", 404)
    data = request.get_json(silent=True) or {}
    action = clean_str(data.get("action") or "approve", 10).lower()
    remarks = clean_str(data.get("remarks"), 500)
    if action not in ("approve", "rework"):
        return error("action must be 'approve' or 'rework'", 400)
    if action == "rework" and len(remarks) < 3:
        return error("Remarks are required when sending work back for rework", 400)
    new_status = "Resolved" if action == "approve" else "In Progress"
    ok, msg = apply_transition(db, c, new_status, g.current_user,
                               remarks or "Completed work verified by administrator")
    if not ok:
        return error(msg, 409)
    return success("Complaint resolved" if action == "approve" else "Sent back for rework",
                   enrich_complaints(db, [_load(ref)], True)[0])


# ---------- Workers & departments ----------
@admin_bp.get("/workers")
@roles_required("admin")
def list_workers():
    """Optional query param: department (id)"""
    db = get_db()
    q = {"role": "worker"}
    dept = request.args.get("department")
    if dept:
        oid = to_object_id(dept)
        if not oid:
            return error("Invalid department id", 400)
        q["department_id"] = oid
    workers = list(db.users.find(q).sort("name", 1))
    depts = {d["_id"]: d["department_name"] for d in db.departments.find()}
    load = {r["_id"]: r["n"] for r in db.complaints.aggregate([
        {"$match": {"status": {"$in": ACTIVE_WORK}, "assigned_worker_id": {"$ne": None}}},
        {"$group": {"_id": "$assigned_worker_id", "n": {"$sum": 1}}}])}
    out = []
    for w in workers:
        item = serialize(w)
        item["department_name"] = depts.get(w.get("department_id"))
        item["open_tasks"] = load.get(w["_id"], 0)
        out.append(item)
    return success("Workers", out)


@admin_bp.post("/workers")
@roles_required("admin")
def create_worker():
    """Body: {"name","email","password","phone","department_id"}"""
    db = get_db()
    data = request.get_json(silent=True) or {}
    name = clean_str(data.get("name"), 100)
    email = clean_str(data.get("email"), 120).lower()
    password = str(data.get("password") or "")
    phone = clean_str(data.get("phone"), 15)
    dept_id = to_object_id(data.get("department_id"))
    errors = {}
    if len(name) < 2:
        errors["name"] = "Name must be at least 2 characters"
    if not EMAIL_RE.match(email):
        errors["email"] = "Enter a valid email address"
    if len(password) < 6 or len(password) > 128:
        errors["password"] = "Password must be 6-128 characters"
    if phone and not PHONE_RE.match(phone):
        errors["phone"] = "Enter a valid phone number"
    if not dept_id or not db.departments.find_one({"_id": dept_id, "is_active": True}):
        errors["department_id"] = "Choose a valid department"
    if errors:
        return error("Validation failed", 400, errors)
    worker = {"name": name, "email": email, "password_hash": generate_password_hash(password),
              "phone": phone, "role": "worker", "department_id": dept_id,
              "is_active": True, "created_at": utcnow()}
    try:
        res = db.users.insert_one(worker)
    except DuplicateKeyError:
        return error("An account with this email already exists", 409)
    worker["_id"] = res.inserted_id
    return success("Worker account created", serialize(worker), 201)


@admin_bp.get("/departments")
@roles_required("admin")
def list_departments():
    db = get_db()
    counts = {r["_id"]: r["n"] for r in db.complaints.aggregate(
        [{"$match": {"department_id": {"$ne": None}}},
         {"$group": {"_id": "$department_id", "n": {"$sum": 1}}}])}
    out = []
    for d in db.departments.find().sort("department_name", 1):
        item = serialize(d)
        item["complaint_count"] = counts.get(d["_id"], 0)
        out.append(item)
    return success("Departments", out)


# ---------- Dashboard ----------
@admin_bp.get("/dashboard")
@roles_required("admin")
def dashboard():
    db = get_db()
    by_status = {s: 0 for s in STATUSES}
    for r in db.complaints.aggregate([{"$group": {"_id": "$status", "n": {"$sum": 1}}}]):
        by_status[r["_id"]] = r["n"]
    by_category = {r["_id"]: r["n"] for r in db.complaints.aggregate(
        [{"$group": {"_id": "$category", "n": {"$sum": 1}}}])}
    by_priority = {p: 0 for p in PRIORITIES}
    for r in db.complaints.aggregate([{"$group": {"_id": "$priority", "n": {"$sum": 1}}}]):
        by_priority[r["_id"]] = r["n"]
    depts = {d["_id"]: d["department_name"] for d in db.departments.find()}
    by_department = {depts.get(r["_id"], "Unassigned"): r["n"] for r in db.complaints.aggregate(
        [{"$match": {"department_id": {"$ne": None}}},
         {"$group": {"_id": "$department_id", "n": {"$sum": 1}}}])}
    return success("Dashboard statistics", {
        "total_complaints": sum(by_status.values()),
        "pending_complaints": by_status["Pending"],
        "in_progress_complaints": by_status["In Progress"],
        "resolved_complaints": by_status["Resolved"],
        "rejected_complaints": by_status["Rejected"],
        "awaiting_final_verification": by_status["Resolution Pending"],
        "by_status": by_status, "by_category": by_category,
        "by_priority": by_priority, "by_department": by_department,
        "total_workers": db.users.count_documents({"role": "worker"}),
        "total_citizens": db.users.count_documents({"role": "citizen"}),
    })
