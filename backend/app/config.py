from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    supabase_url: str
    supabase_anon_key: str
    supabase_service_role_key: str
    supabase_jwt_secret: str
    cors_origins: str = "http://localhost:3000"
    super_admin_email: str = ""

    class Config:
        env_file = ".env"
        extra = "ignore"


settings = Settings()
