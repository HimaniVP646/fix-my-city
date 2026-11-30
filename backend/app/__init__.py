
import importlib
import os

from flask import Flask, send_from_directory
from flask_cors import CORS
from flask_jwt_extended import JWTManager

from .config import Config
from .database import get_db
from .utils import (
    success, error, serialize,
    CATEGORIES, CATEGORY_SUBCATEGORIES,
    PRIORITIES, STATUSES
)

# Blueprints
BLUEPRINTS = [
    ("app.auth", "auth_bp"),
    ("app.complaints", "complaints_bp"),
    ("app.admin", "admin_bp"),
    ("app.worker", "worker_bp"),
    ("app.feedback", "feedback_bp"),
    ("app.progress_reports", "progress_reports_bp"),
]


def create_app():
    Config.validate()

    app = Flask(__name__)
    app.config.from_object(Config)

    os.makedirs(app.config["UPLOAD_FOLDER"], exist_ok=True)

    CORS(
        app,
        resources={
            r"/api/*": {"origins": Config.CORS_ORIGINS},
            r"/uploads/*": {"origins": Config.CORS_ORIGINS},
        }
    )

    jwt = JWTManager(app)

    # JSON errors for JWT problems
    @jwt.unauthorized_loader
    def _missing(reason):
        return error("Authorization token is missing", 401)

    @jwt.invalid_token_loader
    def _invalid(reason):
        return error("Invalid token", 401)

    @jwt.expired_token_loader
    def _expired(header, payload):
        return error("Token has expired, please log in again", 401)

    # JSON errors for common HTTP problems
    @app.errorhandler(404)
    def _404(e):
        return error("Resource not found", 404)

    @app.errorhandler(405)
    def _405(e):
        return error("Method not allowed", 405)

    @app.errorhandler(413)
    def _413(e):
        return error("Upload too large", 413)

    @app.errorhandler(500)
    def _500(e):
        return error("Internal server error", 500)

    # Register feature blueprints
    for module_name, attr in BLUEPRINTS:
        try:
            module = importlib.import_module(module_name)
        except ModuleNotFoundError as e:
            if e.name == module_name:
                print(f"[info] {module_name} not found yet - skipping")
                continue
            raise

        app.register_blueprint(getattr(module, attr))

    # General routes
    @app.get("/api/health")
    def health():
        try:
            get_db().command("ping")
            db_status = "connected"
        except Exception:
            db_status = "unavailable"

        return success(
            "FixMyCity API is running",
            {"database": db_status}
        )

    @app.get("/api/departments")
    def departments():
        docs = get_db().departments.find(
            {"is_active": True}
        ).sort("department_name", 1)

        return success("Departments", serialize(list(docs)))

    @app.get("/api/categories")
    def categories():
        return success("Categories", {
            "categories": CATEGORIES,
            "subcategories": CATEGORY_SUBCATEGORIES,
            "priorities": PRIORITIES,
            "statuses": STATUSES
        })

    @app.get("/uploads/<path:filename>")
    def uploaded_file(filename):
        return send_from_directory(
            app.config["UPLOAD_FOLDER"],
            filename
        )

    return app
