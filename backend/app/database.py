from pymongo import MongoClient, ASCENDING, DESCENDING
from .config import Config

_client = None


def get_client():
    global _client
    if _client is None:
        _client = MongoClient(Config.MONGO_URI, serverSelectionTimeoutMS=5000)
    return _client


def get_db():
    return get_client()[Config.DB_NAME]


DEFAULT_DEPARTMENTS = [
    ("Road Maintenance", "Potholes, damaged roads and footpaths"),
    ("Sanitation", "Garbage collection and cleanliness"),
    ("Water Supply", "Water leakage and supply issues"),
    ("Electrical Maintenance", "Streetlights and public electrical fixtures"),
    ("Drainage", "Blocked or overflowing drains"),
    ("Public Infrastructure", "Bridges, benches, public buildings and other assets"),
]


def init_indexes(db):
    db.users.create_index([("email", ASCENDING)], unique=True)
    db.users.create_index([("role", ASCENDING), ("is_active", ASCENDING)])
    db.departments.create_index([("department_name", ASCENDING)], unique=True)
    db.complaints.create_index([("complaint_id", ASCENDING)], unique=True)
    db.complaints.create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])
    db.complaints.create_index([("assigned_worker_id", ASCENDING), ("status", ASCENDING)])
    db.complaints.create_index([("department_id", ASCENDING), ("status", ASCENDING)])
    db.complaints.create_index([("status", ASCENDING), ("priority", ASCENDING), ("category", ASCENDING)])
    db.status_history.create_index([("complaint_id", ASCENDING), ("updated_at", ASCENDING)])
    db.feedback.create_index([("complaint_id", ASCENDING)], unique=True)


def seed_departments(db):
    created = 0
    for name, desc in DEFAULT_DEPARTMENTS:
        res = db.departments.update_one(
            {"department_name": name},
            {"$setOnInsert": {"department_name": name, "description": desc, "is_active": True}},
            upsert=True)
        if res.upserted_id:
            created += 1
    return created
