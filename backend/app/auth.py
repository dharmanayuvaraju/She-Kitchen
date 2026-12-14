from dataclasses import dataclass
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
import jwt
from jwt import PyJWKClient
from app.config import settings
from app.db import get_supabase_admin

security = HTTPBearer(auto_error=True)
_jwks_client = PyJWKClient(f"{settings.supabase_url}/auth/v1/.well-known/jwks.json")


@dataclass
class CurrentUser:
    id: str
    role: str
    area: str
    pincode: str
    full_name: str
    is_super_admin: bool = False


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> CurrentUser:
    token = credentials.credentials
    try:
        try:
            signing_key = _jwks_client.get_signing_key_from_jwt(token)
            payload = jwt.decode(
                token,
                signing_key.key,
                algorithms=["ES256", "RS256"],
                audience="authenticated",
            )
        except Exception:
            payload = jwt.decode(
                token,
                settings.supabase_jwt_secret,
                algorithms=["HS256"],
                audience="authenticated",
            )
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Your session has expired. Please sign in again.",
        )
    except jwt.InvalidTokenError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
        )

    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
        )

    sb = get_supabase_admin()
    res = (
        sb.table("profiles")
        .select("id, role, area, pincode, full_name, is_disabled, is_super_admin, email")
        .eq("id", user_id)
        .limit(1)
        .execute()
    )
    if not res.data:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User profile not found.",
        )

    profile = res.data[0]
    if profile.get("is_disabled"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account has been suspended. Contact support.",
        )

    is_super_admin = bool(profile.get("is_super_admin"))
    role = profile["role"]
    if (
        settings.super_admin_email
        and (profile.get("email") or "").strip().lower() == settings.super_admin_email.strip().lower()
        and (not is_super_admin or role != "admin")
    ):
        sb.table("profiles").update({
            "is_super_admin": True,
            "role": "admin",
            "role_set": True,
        }).eq("id", user_id).execute()
        is_super_admin = True
        role = "admin"

    return CurrentUser(
        id=profile["id"],
        role=role,
        area=profile.get("area") or "",
        pincode=profile.get("pincode") or "",
        full_name=profile.get("full_name") or "",
        is_super_admin=is_super_admin,
    )


def require_roles(*allowed_roles: str):
    def _checker(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to perform this action.",
            )
        return user

    return _checker
