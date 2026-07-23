from pydantic_settings import BaseSettings
from typing import List
import os


class Settings(BaseSettings):
    APP_NAME: str = "Governanta"
    APP_VERSION: str = "1.0.0"
    DEBUG: bool = True

    # Versão publicada da app mobile
    APP_LATEST_VERSION: str = "1.0.0"
    APP_MIN_VERSION: str = "1.0.0"       # versão mínima suportada (abaixo = força update)
    APP_DOWNLOAD_URL: str = ""           # URL do APK; se vazio usa FRONTEND_URL/downloads/governanta.apk
    APP_RELEASE_NOTES: str = ""
    APP_FORCE_UPDATE: bool = False

    SECRET_KEY: str
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    DATABASE_URL: str
    REDIS_URL: str = "redis://localhost:6379/0"
    CELERY_BROKER_URL: str = "redis://localhost:6379/1"
    CELERY_RESULT_BACKEND: str = "redis://localhost:6379/2"

    RESEND_API_KEY: str = ""
    EMAIL_FROM: str = "noreply@governanta.app"
    EMAIL_FROM_NAME: str = "Governanta"

    EXPO_ACCESS_TOKEN: str = ""

    UPLOAD_DIR: str = "./uploads"
    MAX_UPLOAD_SIZE_MB: int = 20

    FRONTEND_URL: str = "http://localhost:5173"
    ALLOWED_ORIGINS: List[str] = ["http://localhost:5173", "http://localhost:3000"]

    POSTGRES_DB: str
    POSTGRES_USER: str
    POSTGRES_PASSWORD: str

    class Config:
        env_file = ".env"
        case_sensitive = True


settings = Settings()

# Garantir que o diretório de uploads existe
os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
