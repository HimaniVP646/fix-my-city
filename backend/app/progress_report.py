
from flask import Blueprint, request, g

from .database import get_db
from .utils import (
    success,
    error,
    serialize,
    utcnow,
    clean_str,
    to_object_id,
    roles_required
)


progress_reports_bp = Blueprint(
    "progress_reports",
    __name__,
    url_prefix="/api"
)


# --------------------------------------------------
# Helper: Find complaint
# --------------------------------------------------

def find_complaint(ref):
    db = get_db()

    object_id = to_object_id(ref)

    if object_id:
        complaint = db.complaints.find_one({"_id": object_id})
        if complaint:
            return complaint

    return db.complaints.find_one({"complaint_id": ref})


# --------------------------------------------------
# 1. Citizen: Submit no-progress report
# POST /api/complaints/<ref>/no-progress
# --------------------------------------------------

@progress_reports_bp.post("/complaints/<ref>/no-progress")
@roles_required("citizen")
def create_progress_report(ref):
    db = get_db()

    complaint = find_complaint(ref)

    if not complaint:
        return error("Complaint not found", 404)

    # Citizens can report only their own complaints
    if str(complaint.get("user_id")) != str(g.current_user["_id"]):
        return error("You cannot report on another citizen's complaint", 403)

    # Reports are allowed only while work is in progress
    if complaint.get("status") != "In Progress":
        return error(
            "You can report no progress only when the complaint is In Progress",
            400
        )

    if not complaint.get("assigned_worker_id"):
        return error("No worker is assigned to this complaint", 400)

    data = request.get_json(silent=True) or {}

    description = clean_str(data.get("description"), 1000)

    if len(description) < 10:
        return error(
            "Please explain the lack of progress in at least 10 characters",
            400
        )

    # Prevent duplicate unresolved reports
    existing = db.progress_reports.find_one({
        "complaint_id": complaint["_id"],
        "status": {"$in": ["Open", "Under Review"]}
    })

    if existing:
        return error(
            "An active no-progress report already exists for this complaint",
            409
        )

    now = utcnow()

    report = {
        "complaint_id": complaint["_id"],
        "complaint_code": complaint.get("complaint_id"),
        "citizen_id": g.current_user["_id"],
        "worker_id": complaint.get("assigned_worker_id"),
        "description": description,
        "status": "Open",
        "created_at": now,
        "updated_at": now,
        "reviewed_by": None,
        "reviewed_at": None,
        "admin_remarks": "",
        "action_taken": "",
        "review_history": []
    }

    result = db.progress_reports.insert_one(report)
    report["_id"] = result.inserted_id

    return success(
        "No-progress report submitted successfully. The administration will review it.",
        serialize(report),
        201
    )


# --------------------------------------------------
# 2. Admin: View all progress reports
# GET /api/admin/progress-reports
# --------------------------------------------------

@progress_reports_bp.get("/admin/progress-reports")
@roles_required("admin")
def get_progress_reports():
    db = get_db()

    status = clean_str(request.args.get("status"), 30)

    query = {}

    allowed_statuses = [
        "Open",
        "Under Review",
        "Action Taken",
        "Closed"
    ]

    if status:
        if status not in allowed_statuses:
            return error("Invalid report status", 400)

        query["status"] = status

    reports = list(
        db.progress_reports.find(query)
        .sort("created_at", -1)
        .limit(100)
    )

    enriched_reports = []

    for report in reports:
        complaint = db.complaints.find_one({
            "_id": report["complaint_id"]
        })

        citizen = db.users.find_one({
            "_id": report["citizen_id"]
        })

        worker = db.users.find_one({
            "_id": report["worker_id"]
        }) if report.get("worker_id") else None

        item = serialize(report)

        item["complaint"] = serialize({
            "_id": complaint.get("_id"),
            "complaint_id": complaint.get("complaint_id"),
            "title": complaint.get("title"),
            "category": complaint.get("category"),
            "status": complaint.get("status"),
            "priority": complaint.get("priority"),
            "location": complaint.get("location")
        }) if complaint else None

        item["citizen"] = serialize({
            "name": citizen.get("name"),
            "email": citizen.get("email")
        }) if citizen else None

        item["worker"] = serialize({
            "name": worker.get("name"),
            "email": worker.get("email")
        }) if worker else None

        enriched_reports.append(item)

    return success(
        "Progress reports retrieved successfully",
        {
            "items": enriched_reports,
            "total": len(enriched_reports)
        }
    )


# --------------------------------------------------
# 3. Admin: Review a progress report
# PATCH /api/admin/progress-reports/<report_id>/review
# --------------------------------------------------

@progress_reports_bp.patch(
    "/admin/progress-reports/<report_id>/review"
)
@roles_required("admin")
def review_progress_report(report_id):
    db = get_db()

    object_id = to_object_id(report_id)

    if not object_id:
        return error("Invalid progress report ID", 400)

    report = db.progress_reports.find_one({
        "_id": object_id
    })

    if not report:
        return error("Progress report not found", 404)

    data = request.get_json(silent=True) or {}

    new_status = clean_str(data.get("status"), 30)
    admin_remarks = clean_str(data.get("admin_remarks"), 1000)
    action_taken = clean_str(data.get("action_taken"), 1000)

    allowed_statuses = [
        "Under Review",
        "Action Taken",
        "Closed"
    ]

    if new_status not in allowed_statuses:
        return error("Invalid review status", 400)

    if len(admin_remarks) < 3:
        return error(
            "Admin remarks must contain at least 3 characters",
            400
        )

    if new_status == "Action Taken" and len(action_taken) < 3:
        return error(
            "Please describe the action taken",
            400
        )

    now = utcnow()

    review_entry = {
        "status": new_status,
        "admin_remarks": admin_remarks,
        "action_taken": action_taken,
        "reviewed_by": g.current_user["_id"],
        "reviewed_at": now
    }

    db.progress_reports.update_one(
        {"_id": object_id},
        {
            "$set": {
                "status": new_status,
                "admin_remarks": admin_remarks,
                "action_taken": action_taken,
                "reviewed_by": g.current_user["_id"],
                "reviewed_at": now,
                "updated_at": now
            },
            "$push": {
                "review_history": review_entry
            }
        }
    )

    updated_report = db.progress_reports.find_one({
        "_id": object_id
    })

    return success(
        "Progress report reviewed successfully",
        serialize(updated_report)
    )
