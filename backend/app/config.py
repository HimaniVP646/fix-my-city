import os
from datetime import timedelta
from dotenv import load_dotenv

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
load_dotenv(os.path.join(BASE_DIR, ".env"))


class Config:
    MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017/")
    DB_NAME = os.getenv("DB_NAME", "fixmycity")
    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY")
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(hours=int(os.getenv("JWT_EXPIRE_HOURS", "12")))
    CORS_ORIGINS = [o.strip() for o in os.getenv(
        "CORS_ORIGINS", "http://localhost:3000,http://localhost:5173").split(",") if o.strip()]
    UPLOAD_FOLDER = os.path.join(BASE_DIR, "uploads")
    MAX_UPLOAD_MB = int(os.getenv("MAX_UPLOAD_MB", "5"))
    # Request-size cap: room for up to 3 images per request
    MAX_CONTENT_LENGTH = MAX_UPLOAD_MB * 3 * 1024 * 1024
    PORT = int(os.getenv("PORT", "5000"))

    @staticmethod
    def validate():
        if not Config.JWT_SECRET_KEY or Config.JWT_SECRET_KEY.startswith("replace-with"):
            raise RuntimeError(
                "JWT_SECRET_KEY is missing in .env. Generate one with:\n"
                'python -c "import secrets; print(secrets.token_hex(32))"')
