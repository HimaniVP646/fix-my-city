"""Run once from the backend folder:  python init_db.py"""
from app.database import get_client, get_db, init_indexes, seed_departments

try:
    get_client().admin.command("ping")
except Exception as exc:
    raise SystemExit(f"Cannot connect to MongoDB: {exc}\nIs the MongoDB service running?")

db = get_db()
for name in ["users", "complaints", "departments", "status_history", "feedback", "counters"]:
    if name not in db.list_collection_names():
        db.create_collection(name)
init_indexes(db)
added = seed_departments(db)
print(f"Database '{db.name}' ready. Indexes created. Departments added: {added}")
