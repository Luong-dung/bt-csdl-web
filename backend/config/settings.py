from urllib.parse import quote
from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent

class Settings(BaseSettings):
    PROJECT_NAME: str = "Esports Tournament Management Platform"
    VERSION: str = "2.0.0"
    API_V1_STR: str = "/api/v1"
    JWT_SECRET: str = "change-me-in-env"
    PRODUCTION: bool = False
    ACCESS_TOKEN_EXPIRE_MINUTES: int = Field(default=60, ge=1)
    LOGIN_RATE_LIMIT_PER_MINUTE: int = Field(default=10, ge=1)
    REGISTER_RATE_LIMIT_PER_MINUTE: int = Field(default=20, ge=1)
    CORS_ORIGINS: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]
    DB_HOST: str = "127.0.0.1"
    DB_PORT: int = 5432
    DB_NAME: str = "esports_tournament"
    DB_USER: str = "postgres"
    DB_PASSWORD: str = ""
    # W49-01 chatbot (ADR-002): provider from modules.chatbot.providers, Groq free tier by default.
    # A provider that needs a key and has none turns the chatbot off (503); the rest is unaffected.
    LIQUIPEDIA_API_KEY: str = Field(default="", repr=False)
    CHAT_PROVIDER: str = "groq"
    CHAT_API_KEY: str = ""
    GROQ_API_KEY: str = ""  # accepted for the groq provider when CHAT_API_KEY is empty
    CHAT_BASE_URL: str = ""  # empty = the provider's default URL
    CHAT_MODEL: str = ""  # empty = the provider's default model
    CHAT_MAX_TOKENS: int = 800
    CHAT_MAX_TOOL_ROUNDS: int = 4
    CHAT_MAX_TOOL_RESULT_CHARS: int = 4000
    CHAT_RATE_LIMIT_PER_MINUTE: int = 10
    CHAT_TIMEOUT_SECONDS: float = 30.0

    @property
    def DATABASE_URL(self) -> str:
        # Percent-encode every reserved character (not only "@"): "#", "%", ":", "/"… in a password
        # would otherwise break the URL. make_url() decodes them back.
        user, password = quote(self.DB_USER, safe=""), quote(self.DB_PASSWORD, safe="")
        return f"postgresql+psycopg2://{user}:{password}@{self.DB_HOST}:{self.DB_PORT}/{self.DB_NAME}"

    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env", env_file_encoding="utf-8", extra="ignore"
    )

@lru_cache()
def get_settings():
    return Settings()
