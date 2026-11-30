# FixMyCity – Backend

Smart Civic Complaint Management System. Flask + MongoDB + JWT. REST API for a separate ReactJS frontend.

API base URL: `http://localhost:5000/api` — full endpoint reference in `backend/API_DOCS.md`.

## Folder structure

```
FixMyCity/
├── README.md
├── backend/
│   ├── app/
│   │   ├── __init__.py     # app factory, CORS, JWT, error handlers, general routes
│   │   ├── config.py       # settings from .env
│   │   ├── database.py     # MongoDB connection, indexes, default departments
│   │   ├── utils.py        # responses, validation, uploads, role decorator, status rules
│   │   ├── auth.py         # register / login / me
│   │   ├── complaints.py   # citizen APIs + shared helpers
│   │   ├── admin.py        # administrator APIs
│   │   ├── worker.py       # field worker APIs
│   │   └── feedback.py     # optional ratings
│   ├── uploads/            # saved images
│   ├── API_DOCS.md
│   ├── create_admin.py
│   ├── init_db.py
│   ├── run.py
│   ├── requirements.txt
│   ├── .env.example
│   └── .gitignore
└── frontend/               # ReactJS (separate)
```

## Setup (Windows PowerShell, run from `FixMyCity\backend`)

```powershell
python --version
python -m venv venv
.\venv\Scripts\Activate.ps1          # if blocked, use .\venv\Scripts\python.exe instead of python below
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
Get-Service MongoDB                  # must be Running (net start MongoDB in an Administrator PowerShell)
Copy-Item .env.example .env
python -c "import secrets; print(secrets.token_hex(32))"   # paste result as JWT_SECRET_KEY in .env
python init_db.py                    # collections, indexes, default departments
python create_admin.py               # first administrator
python run.py                        # http://localhost:5000/api/health
```

## Roles and workflow

```
Pending -> Verified -> Assigned -> In Progress -> Resolution Pending -> Resolved
   \-> Rejected (admin)    Resolution Pending -> In Progress (admin sends back for rework)
```

| Transition | Who |
|---|---|
| Pending -> Verified / Rejected, Verified -> Assigned / Rejected | Administrator |
| Assigned -> In Progress, In Progress -> Resolution Pending | Assigned worker |
| Resolution Pending -> Resolved, or back to In Progress | Administrator |

Every transition is stored in `status_history`. Workers can never mark a complaint Resolved.

## MongoDB collections (database `fixmycity`)

| Collection | Purpose / key fields |
|---|---|
| `users` | name, email (unique), password_hash, phone, role (citizen/admin/worker), department_id, is_active, created_at |
| `complaints` | complaint_id (unique, FMC-1001...), user_id, title, description, category, location{address, latitude, longitude}, image_urls, completion_image_urls, department_id, assigned_worker_id, priority, status, created_at, updated_at, resolved_at |
| `departments` | department_name (unique), description, is_active |
| `status_history` | complaint_id (the complaint's ObjectId), updated_by, previous_status, new_status, remarks, image_url, updated_at |
| `feedback` | complaint_id (unique), citizen_id, rating (1-5), comment, created_at |
| `counters` | auto-increment sequence for complaint IDs |

Indexes: unique email, unique complaint_id, (user_id, created_at), (assigned_worker_id, status), (department_id, status), (status, priority, category), (complaint_id, updated_at) on history.

## Security summary

Werkzeug password hashing, JWT with role check on every request (user reloaded from DB, so deactivation is immediate), public registration creates citizens only, admins only via `create_admin.py`, ownership checks for citizens and workers, ObjectId validation, image extension + magic-byte + size checks with random filenames, secrets in `.env` (git-ignored), password hashes never returned.

## Not completed / out of scope

- Password reset, email verification, refresh tokens (JWT lasts 12 hours, then log in again)
- Editing or deactivating workers and departments through the API (can be done directly in MongoDB)
- Deleting or editing a complaint after submission
- Notifications (email/SMS/push)
- Image deletion and cleanup, image resizing
- Rate limiting on login
- Production deployment (this runs Flask's development server)
- Automated tests (excluded by your scope)
