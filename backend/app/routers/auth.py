from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from app.auth import CurrentUser, get_current_user
from app.db import get_supabase_admin

router = APIRouter(prefix="/api/auth", tags=["auth"])


class InitRoleIn(BaseModel):
    portal: str = Field(..., pattern="^(customer|chef)$")


@router.post("/init-role")
def init_role(body: InitRoleIn, user: CurrentUser = Depends(get_current_user)):
    sb = get_supabase_admin()
    res = (
        sb.table("profiles")
        .select("id, role, role_set, created_at")
        .eq("id", user.id)
        .limit(1)
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=404, detail="Profile not found.")
    profile = res.data[0]
    if profile.get("role_set"):
        return {"role": profile["role"], "role_set": True}

    created_at = datetime.fromisoformat(profile["created_at"].replace("Z", "+00:00"))
    if datetime.now(timezone.utc) - created_at > timedelta(minutes=10):
        raise HTTPException(status_code=403, detail="Initial role window has expired.")

    sb.table("profiles").update({"role": body.portal, "role_set": True}).eq("id", user.id).execute()
    return {"role": body.portal, "role_set": True}
