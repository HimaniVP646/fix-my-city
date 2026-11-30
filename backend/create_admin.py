"""Create an administrator. Run from the backend folder:  python create_admin.py
Public registration can never create admins, so this is the only way."""
import getpass
from pymongo.errors import DuplicateKeyError
from werkzeug.security import generate_password_hash

from app.database import get_db
from app.utils import utcnow, EMAIL_RE

name = input("Admin name: ").strip()
email = input("Admin email: ").strip().lower()
password = getpass.getpass("Password (min 8 chars): ")
confirm = getpass.getpass("Confirm password: ")

if len(name) < 2 or not EMAIL_RE.match(email):
    raise SystemExit("Invalid name or email.")
if len(password) < 8 or password != confirm:
    raise SystemExit("Passwords must match and be at least 8 characters.")

try:
    get_db().users.insert_one({
        "name": name, "email": email,
        "password_hash": generate_password_hash(password),
        "phone": "", "role": "admin", "department_id": None,
        "is_active": True, "created_at": utcnow(),
    })
    print(f"Administrator '{email}' created.")
except DuplicateKeyError:
    print("A user with this email already exists.")
