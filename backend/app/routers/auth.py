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
        .select("id, role, role_set")
        .eq("id", user.id)
        .limit(1)
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=404, detail="Profile not found.")
    profile = res.data[0]
    if profile.get("role_set"):
        return {"role": profile["role"], "role_set": True}

    has_orders = sb.table("orders").select("id").eq("customer_id", user.id).limit(1).execute().data
    has_chef = sb.table("chefs").select("id").eq("profile_id", user.id).limit(1).execute().data
    if has_orders or has_chef:
        sb.table("profiles").update({"role_set": True}).eq("id", user.id).execute()
        return {"role": profile["role"], "role_set": True}

    sb.table("profiles").update({"role": body.portal, "role_set": True}).eq("id", user.id).execute()
    return {"role": body.portal, "role_set": True}
