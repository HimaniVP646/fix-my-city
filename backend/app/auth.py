
import os

from flask import Blueprint, request, g
from flask_jwt_extended import create_access_token
from pymongo.errors import DuplicateKeyError
from werkzeug.security import generate_password_hash, check_password_hash

from google.auth.transport import requests as google_requests
from google.oauth2 import id_token

from .database import get_db
from .utils import (
    success,
    error,
    serialize,
    utcnow,
    clean_str,
    roles_required,
    EMAIL_RE,
    PHONE_RE,
)

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")


def make_token(user):
    return create_access_token(
        identity=str(user["_id"]),
        additional_claims={"role": user["role"]}
    )


@auth_bp.post("/register")
def register():
    data = request.get_json(silent=True) or {}

    name = clean_str(data.get("name"), 100)
    email = clean_str(data.get("email"), 120).lower()
    password = str(data.get("password") or "")
    phone = clean_str(data.get("phone"), 15)

    errors = {}

    if len(name) < 2:
        errors["name"] = "Name must be at least 2 characters"

    if not EMAIL_RE.match(email):
        errors["email"] = "Enter a valid email address"

    if len(password) < 6 or len(password) > 128:
        errors["password"] = "Password must be 6-128 characters"

    if phone and not PHONE_RE.match(phone):
        errors["phone"] = "Enter a valid phone number"

    if errors:
        return error("Validation failed", 400, errors)

    user = {
        "name": name,
        "email": email,
        "password_hash": generate_password_hash(password),
        "phone": phone,
        "role": "citizen",
        "department_id": None,
        "is_active": True,
        "created_at": utcnow(),
    }

    try:
        res = get_db().users.insert_one(user)
    except DuplicateKeyError:
        return error("An account with this email already exists", 409)

    user["_id"] = res.inserted_id

    return success(
        "Registration successful",
        {"token": make_token(user), "user": serialize(user)},
        201
    )


@auth_bp.post("/login")
def login():
    data = request.get_json(silent=True) or {}

    email = clean_str(data.get("email"), 120).lower()
    password = str(data.get("password") or "")

    if not email or not password:
        return error("Email and password are required", 400)

    user = get_db().users.find_one({"email": email})

    if not user or not user.get("password_hash") or not check_password_hash(
        user["password_hash"], password
    ):
        return error("Invalid email or password", 401)

    if not user.get("is_active", True):
        return error("This account is deactivated", 403)

    return success(
        "Login successful",
        {"token": make_token(user), "user": serialize(user)}
    )


@auth_bp.post("/google")
def google_login():
    data = request.get_json(silent=True) or {}

    credential = data.get("credential") or data.get("id_token")

    if not credential:
        return error("Google credential is required", 400)

    client_id = os.getenv("GOOGLE_CLIENT_ID")

    if not client_id:
        return error("Google authentication is not configured", 500)

    try:
        google_user = id_token.verify_oauth2_token(
            credential,
            google_requests.Request(),
            client_id
        )

    except ValueError:
        return error("Invalid or expired Google credential", 401)

    email = clean_str(google_user.get("email"), 120).lower()
    google_sub = google_user.get("sub")
    name = clean_str(google_user.get("name"), 100)

    if (
        not email
        or not EMAIL_RE.match(email)
        or not google_sub
        or google_user.get("email_verified") is not True
    ):
        return error("Google account email is not verified", 401)

    db = get_db()

    user = db.users.find_one({"email": email})

    if user:
        # Google login is for citizen accounts only.
        if user.get("role") != "citizen":
            return error(
                "Google login is only available for citizen accounts",
                403
            )

        if not user.get("is_active", True):
            return error("This account is deactivated", 403)

        # Do not silently link a different Google identity.
        if user.get("google_sub") and user["google_sub"] != google_sub:
            return error("This Google account is not linked to this user", 403)

        if not user.get("google_sub"):
            db.users.update_one(
                {"_id": user["_id"]},
                {"$set": {"google_sub": google_sub}}
            )
            user["google_sub"] = google_sub

    else:
        user = {
            "name": name or email.split("@")[0],
            "email": email,
            "password_hash": generate_password_hash(os.urandom(32).hex()),
            "phone": "",
            "role": "citizen",
            "department_id": None,
            "google_sub": google_sub,
            "is_active": True,
            "created_at": utcnow(),
        }

        try:
            result = db.users.insert_one(user)
            user["_id"] = result.inserted_id

        except DuplicateKeyError:
            user = db.users.find_one({"email": email})

            if (
                not user
                or user.get("role") != "citizen"
                or user.get("google_sub") not in (None, google_sub)
            ):
                return error("Unable to create Google account", 409)

            if not user.get("google_sub"):
                db.users.update_one(
                    {"_id": user["_id"]},
                    {"$set": {"google_sub": google_sub}}
                )
                user["google_sub"] = google_sub

    return success(
        "Google login successful",
        {
            "token": make_token(user),
            "user": serialize(user)
        }
    )


@auth_bp.get("/me")
@roles_required()
def me():
    user = dict(g.current_user)

    if user.get("department_id"):
        dept = get_db().departments.find_one(
            {"_id": user["department_id"]}
        )
        user["department"] = (
            dept["department_name"] if dept else None
        )

    return success("Current user", serialize(user))
