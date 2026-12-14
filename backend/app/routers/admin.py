import base64
import time
from collections import Counter
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from app.auth import CurrentUser, require_roles
from app.config import settings
from app.db import get_supabase_admin
from app.recommender import get_recommender_cache, recompute_recommender

router = APIRouter(prefix="/api/admin", tags=["admin"])

ALLOWED_IMAGE_TYPES = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
}
MAX_IMAGE_BYTES = 5 * 1024 * 1024
BAN_FOREVER = "876000h"


class ChefDecisionIn(BaseModel):
    status: str = Field(..., pattern="^(approved|rejected)$")
    rejection_reason: str = ""


class ReasonIn(BaseModel):
    reason: str = Field(..., min_length=1)


class ReactivateIn(BaseModel):
    reason: str = "Reactivated by admin"


class UserDisableIn(BaseModel):
    is_disabled: bool
    reason: str = Field(..., min_length=1)


class ForceReverifyIn(BaseModel):
    reason: str = Field(..., min_length=1)


class ReviewModerateIn(BaseModel):
    is_hidden: bool


class AdminCreateChefIn(BaseModel):
    full_name: str = Field(..., min_length=2)
    email: str = Field(..., min_length=5)
    phone: str = Field(..., pattern="^[6-9][0-9]{9}$")
    kitchen_name: str = Field(..., min_length=2)
    area: str = Field(..., min_length=2)
    pincode: str = Field(..., pattern="^[1-9][0-9]{5}$")
    cuisines: list[str] = Field(default_factory=list)
    status: str = Field(default="approved", pattern="^(approved|pending)$")
    bio: str = ""
    fssai_number: str = "PENDING-ADMIN-ADDED"
    cover_base64: str = ""
    cover_content_type: str = ""


class AdminCreateDishIn(BaseModel):
    name: str = Field(..., min_length=2)
    description: str = ""
    price: float = Field(..., gt=0)
    is_veg: bool = True
    category: str = Field(..., min_length=1)
    stock_count: int = Field(default=10, ge=0)
    photo_base64: str = ""
    photo_content_type: str = ""


class PromoteAdminIn(BaseModel):
    email: str = Field(..., min_length=5)
    reason: str = "Promoted to admin by super-admin"


class UserRoleUpdateIn(BaseModel):
    role: str = Field(..., pattern="^(admin|customer)$")
    reason: str = Field(..., min_length=1)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _log_audit(
    sb,
    admin_id: str,
    action: str,
    target_type: str,
    target_id: str,
    reason: str = "",
) -> None:
    try:
        sb.table("admin_audit_log").insert({
            "admin_id": admin_id,
            "action": action,
            "target_type": target_type,
            "target_id": target_id,
            "reason": reason.strip(),
        }).execute()
    except Exception:
        pass


def _guard_target_user(sb, actor: CurrentUser, target_user_id: str) -> dict:
    if target_user_id == actor.id:
        raise HTTPException(
            status_code=400,
            detail="You cannot perform this action on your own account.",
        )
    res = (
        sb.table("profiles")
        .select("id, role, is_super_admin, email, full_name, is_disabled")
        .eq("id", target_user_id)
        .limit(1)
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=404, detail="User not found.")
    target = res.data[0]
    if target.get("is_super_admin"):
        raise HTTPException(status_code=403, detail="Cannot modify a super-admin account.")
    if target.get("role") == "admin" and not actor.is_super_admin:
        raise HTTPException(
            status_code=403,
            detail="Only a super-admin can perform this action on another admin.",
        )
    return target


def _upload_base64_image(sb, folder: str, prefix: str, b64_data: str, content_type: str) -> str:
    ext = ALLOWED_IMAGE_TYPES.get(content_type.lower().strip())
    if not ext:
        raise HTTPException(status_code=400, detail="Only JPEG, PNG, or WebP images are allowed.")
    raw = b64_data.split(",", 1)[-1]
    try:
        data = base64.b64decode(raw, validate=True)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid image encoding.")
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=400, detail="Image must be 5 MB or smaller.")
    path = f"{folder}/{prefix}_{int(time.time() * 1000)}.{ext}"
    try:
        sb.storage.from_("dish-photos").upload(
            path,
            data,
            {"content-type": content_type.lower().strip(), "upsert": "true"},
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Storage upload failed: {exc}")
    return f"{settings.supabase_url}/storage/v1/object/public/dish-photos/{path}"


@router.get("/me")
def admin_me(user: CurrentUser = Depends(require_roles("admin"))):
    return {
        "id": user.id,
        "role": user.role,
        "is_super_admin": user.is_super_admin,
        "full_name": user.full_name,
    }


@router.get("/verifications")
def list_verification_queue(user: CurrentUser = Depends(require_roles("admin"))):
    sb = get_supabase_admin()
    chefs = (
        sb.table("chefs")
        .select("*, profiles!chefs_profile_id_fkey(full_name, phone, email, is_disabled)")
        .order("created_at", desc=True)
        .execute()
        .data
        or []
    )
    docs = sb.table("verification_docs").select("*").execute().data or []
    docs_by_chef: dict[str, list[dict]] = {}
    for doc in docs:
        signed_url = ""
        try:
            signed = sb.storage.from_("verification-docs").create_signed_url(doc["storage_path"], 300)
            signed_url = signed.get("signedURL") or signed.get("signedUrl") or ""
        except Exception:
            signed_url = ""
        docs_by_chef.setdefault(doc["chef_id"], []).append({
            **doc,
            "signed_url": signed_url,
        })

    for c in chefs:
        c["docs"] = docs_by_chef.get(c["id"], [])
    return {"chefs": chefs}


@router.get("/kitchens/{chef_id}")
def get_kitchen_detail(chef_id: str, user: CurrentUser = Depends(require_roles("admin"))):
    sb = get_supabase_admin()
    chef_res = (
        sb.table("chefs")
        .select("*, profiles!chefs_profile_id_fkey(full_name, phone, email, is_disabled)")
        .eq("id", chef_id)
        .limit(1)
        .execute()
    )
    if not chef_res.data:
        raise HTTPException(status_code=404, detail="Kitchen not found.")
    chef = chef_res.data[0]

    docs = sb.table("verification_docs").select("*").eq("chef_id", chef_id).execute().data or []
    signed_docs = []
    for doc in docs:
        signed_url = ""
        try:
            signed = sb.storage.from_("verification-docs").create_signed_url(doc["storage_path"], 300)
            signed_url = signed.get("signedURL") or signed.get("signedUrl") or ""
        except Exception:
            signed_url = ""
        signed_docs.append({**doc, "signed_url": signed_url})

    dishes = (
        sb.table("dishes")
        .select("id, name, category, is_veg, price, stock_count, is_available, sold_out")
        .eq("chef_id", chef_id)
        .eq("is_archived", False)
        .order("name")
        .execute()
        .data
        or []
    )
    orders_res = sb.table("orders").select("id", count="exact").eq("chef_id", chef_id).execute()
    audit = (
        sb.table("admin_audit_log")
        .select("*, profiles!admin_audit_log_admin_id_fkey(full_name, email)")
        .eq("target_id", chef_id)
        .order("created_at", desc=True)
        .limit(25)
        .execute()
        .data
        or []
    )
    return {
        "chef": {**chef, "docs": signed_docs},
        "dishes": dishes,
        "orders_count": orders_res.count or 0,
        "audit_history": audit,
    }


@router.patch("/verifications/{chef_id}")
def decide_chef_verification(
    chef_id: str,
    body: ChefDecisionIn,
    user: CurrentUser = Depends(require_roles("admin")),
):
    if body.status == "rejected" and not body.rejection_reason.strip():
        raise HTTPException(status_code=400, detail="Please provide a rejection reason.")
    sb = get_supabase_admin()
    chef_row = sb.table("chefs").select("id, cover_url, profile_id").eq("id", chef_id).limit(1).execute()
    if not chef_row.data:
        raise HTTPException(status_code=404, detail="Chef not found.")
    if body.status == "approved" and not (chef_row.data[0].get("cover_url") or "").strip():
        raise HTTPException(status_code=400, detail="Chef must upload a kitchen cover photo before approval.")

    res = (
        sb.table("chefs")
        .update({
            "status": body.status,
            "rejection_reason": body.rejection_reason.strip() if body.status == "rejected" else "",
        })
        .eq("id", chef_id)
        .execute()
    )
    _log_audit(
        sb,
        user.id,
        f"chef_{body.status}",
        "chef",
        chef_id,
        body.rejection_reason.strip() if body.status == "rejected" else "Approved by admin",
    )
    return {"chef": res.data[0]}


@router.post("/chefs/{chef_id}/suspend")
def suspend_chef(
    chef_id: str,
    body: ReasonIn,
    user: CurrentUser = Depends(require_roles("admin")),
):
    reason = body.reason.strip()
    if not reason:
        raise HTTPException(status_code=400, detail="Suspension reason is required.")
    sb = get_supabase_admin()
    chef_res = sb.table("chefs").select("id, profile_id, kitchen_name").eq("id", chef_id).limit(1).execute()
    if not chef_res.data:
        raise HTTPException(status_code=404, detail="Kitchen not found.")
    chef = chef_res.data[0]
    _guard_target_user(sb, user, chef["profile_id"])

    now = _now_iso()
    try:
        sb.auth.admin.update_user_by_id(chef["profile_id"], {"ban_duration": BAN_FOREVER})
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to revoke auth access: {exc}")

    sb.table("profiles").update({
        "is_disabled": True,
        "disabled_reason": reason,
        "disabled_at": now,
    }).eq("id", chef["profile_id"]).execute()

    updated = (
        sb.table("chefs")
        .update({
            "status": "suspended",
            "is_open": False,
            "suspended_reason": reason,
            "suspended_at": now,
            "suspended_by": user.id,
        })
        .eq("id", chef_id)
        .execute()
    )
    _log_audit(sb, user.id, "chef_suspended", "chef", chef_id, reason)
    return {"chef": updated.data[0]}


@router.post("/chefs/{chef_id}/reactivate")
def reactivate_chef(
    chef_id: str,
    body: ReactivateIn,
    user: CurrentUser = Depends(require_roles("admin")),
):
    sb = get_supabase_admin()
    chef_res = sb.table("chefs").select("id, profile_id").eq("id", chef_id).limit(1).execute()
    if not chef_res.data:
        raise HTTPException(status_code=404, detail="Kitchen not found.")
    chef = chef_res.data[0]

    try:
        sb.auth.admin.update_user_by_id(chef["profile_id"], {"ban_duration": "none"})
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to restore auth access: {exc}")

    sb.table("profiles").update({
        "is_disabled": False,
        "disabled_reason": "",
        "disabled_at": None,
    }).eq("id", chef["profile_id"]).execute()

    updated = (
        sb.table("chefs")
        .update({
            "status": "approved",
            "suspended_reason": "",
            "suspended_at": None,
            "suspended_by": None,
        })
        .eq("id", chef_id)
        .execute()
    )
    _log_audit(sb, user.id, "chef_reactivated", "chef", chef_id, body.reason)
    return {"chef": updated.data[0]}


@router.post("/chefs")
def admin_create_chef(
    body: AdminCreateChefIn,
    user: CurrentUser = Depends(require_roles("admin")),
):
    if not body.cover_base64.strip():
        raise HTTPException(status_code=400, detail="Kitchen cover photo is required.")
    sb = get_supabase_admin()
    email = body.email.strip().lower()

    existing_prof = sb.table("profiles").select("id").ilike("email", email).limit(1).execute()
    if existing_prof.data:
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    try:
        auth_res = sb.auth.admin.invite_user_by_email(
            email,
            {
                "data": {
                    "role": "chef",
                    "full_name": body.full_name.strip(),
                    "phone": body.phone.strip(),
                    "area": body.area.strip(),
                    "pincode": body.pincode.strip(),
                }
            },
        )
        new_uid = auth_res.user.id
    except Exception as exc:
        msg = str(exc)
        if "already" in msg.lower() or "registered" in msg.lower():
            raise HTTPException(status_code=409, detail="An account with this email already exists.")
        raise HTTPException(status_code=400, detail=f"Could not create user account: {msg}")

    sb.table("profiles").upsert({
        "id": new_uid,
        "email": email,
        "role": "chef",
        "role_set": True,
        "full_name": body.full_name.strip(),
        "phone": body.phone.strip(),
        "area": body.area.strip(),
        "pincode": body.pincode.strip(),
    }).execute()

    chef_insert = (
        sb.table("chefs")
        .insert({
            "profile_id": new_uid,
            "kitchen_name": body.kitchen_name.strip(),
            "bio": body.bio.strip(),
            "fssai_number": body.fssai_number.strip() or "PENDING-ADMIN-ADDED",
            "status": body.status,
            "area": body.area.strip(),
            "pincode": body.pincode.strip(),
            "cuisines": body.cuisines,
            "is_open": True,
        })
        .execute()
    )
    chef = chef_insert.data[0]

    cover_url = _upload_base64_image(sb, chef["id"], "cover", body.cover_base64, body.cover_content_type)
    updated_chef = sb.table("chefs").update({"cover_url": cover_url}).eq("id", chef["id"]).execute().data[0]

    _log_audit(
        sb,
        user.id,
        "chef_created",
        "chef",
        chef["id"],
        f"Created kitchen {body.kitchen_name.strip()} ({body.status})",
    )
    return {"chef": updated_chef}


@router.post("/chefs/{chef_id}/dishes")
def admin_create_dish(
    chef_id: str,
    body: AdminCreateDishIn,
    user: CurrentUser = Depends(require_roles("admin")),
):
    sb = get_supabase_admin()
    chef_res = sb.table("chefs").select("id").eq("id", chef_id).limit(1).execute()
    if not chef_res.data:
        raise HTTPException(status_code=404, detail="Kitchen not found.")

    cat_name = body.category.strip()
    existing_cat = (
        sb.table("menu_categories")
        .select("id")
        .eq("chef_id", chef_id)
        .ilike("name", cat_name)
        .limit(1)
        .execute()
    )
    if existing_cat.data:
        category_id = existing_cat.data[0]["id"]
    else:
        cat_ins = (
            sb.table("menu_categories")
            .insert({"chef_id": chef_id, "name": cat_name, "sort_order": 0})
            .execute()
        )
        category_id = cat_ins.data[0]["id"]

    photo_url = ""
    if body.photo_base64.strip():
        photo_url = _upload_base64_image(sb, chef_id, "dish", body.photo_base64, body.photo_content_type)

    res = (
        sb.table("dishes")
        .insert({
            "chef_id": chef_id,
            "name": body.name.strip(),
            "description": body.description.strip(),
            "price": body.price,
            "is_veg": body.is_veg,
            "category": cat_name,
            "category_id": category_id,
            "quantity_available": body.stock_count,
            "stock_count": body.stock_count,
            "sold_out": body.stock_count <= 0,
            "is_available": True,
            "is_archived": False,
            "photo_url": photo_url,
        })
        .execute()
    )
    dish = res.data[0]
    _log_audit(sb, user.id, "dish_created", "dish", dish["id"], f"Added {dish['name']} to kitchen {chef_id}")
    return {"dish": dish}


@router.get("/users")
def list_users(user: CurrentUser = Depends(require_roles("admin"))):
    sb = get_supabase_admin()
    users = sb.table("profiles").select("*").order("created_at", desc=True).execute().data or []
    return {"users": users}


@router.post("/admins")
def promote_to_admin(
    body: PromoteAdminIn,
    user: CurrentUser = Depends(require_roles("admin")),
):
    if not user.is_super_admin:
        raise HTTPException(status_code=403, detail="Only the super-admin can add new admins.")
    sb = get_supabase_admin()
    email = body.email.strip().lower()
    res = sb.table("profiles").select("id, role, is_super_admin").ilike("email", email).limit(1).execute()
    if not res.data:
        raise HTTPException(status_code=404, detail="No user found with that email.")
    target = res.data[0]
    if target["id"] == user.id:
        raise HTTPException(status_code=400, detail="You are already an admin.")
    updated = (
        sb.table("profiles")
        .update({"role": "admin", "role_set": True})
        .eq("id", target["id"])
        .execute()
    )
    _log_audit(sb, user.id, "admin_granted", "user", target["id"], body.reason)
    return {"user": updated.data[0]}


@router.patch("/users/{user_id}/role")
def update_user_role(
    user_id: str,
    body: UserRoleUpdateIn,
    user: CurrentUser = Depends(require_roles("admin")),
):
    if not user.is_super_admin:
        raise HTTPException(status_code=403, detail="Only the super-admin can change admin roles.")
    sb = get_supabase_admin()
    _guard_target_user(sb, user, user_id)
    updated = (
        sb.table("profiles")
        .update({"role": body.role, "role_set": True})
        .eq("id", user_id)
        .execute()
    )
    action = "admin_granted" if body.role == "admin" else "admin_revoked"
    _log_audit(sb, user.id, action, "user", user_id, body.reason)
    return {"user": updated.data[0]}


@router.patch("/users/{user_id}/disable")
def toggle_user_disabled(
    user_id: str,
    body: UserDisableIn,
    user: CurrentUser = Depends(require_roles("admin")),
):
    reason = body.reason.strip()
    if not reason:
        raise HTTPException(status_code=400, detail="A reason is required.")
    sb = get_supabase_admin()
    _guard_target_user(sb, user, user_id)

    try:
        sb.auth.admin.update_user_by_id(
            user_id,
            {"ban_duration": BAN_FOREVER if body.is_disabled else "none"},
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Auth update failed: {exc}")

    res = (
        sb.table("profiles")
        .update({
            "is_disabled": body.is_disabled,
            "disabled_reason": reason if body.is_disabled else "",
            "disabled_at": _now_iso() if body.is_disabled else None,
        })
        .eq("id", user_id)
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=404, detail="User not found.")
    _log_audit(
        sb,
        user.id,
        "user_disabled" if body.is_disabled else "user_enabled",
        "user",
        user_id,
        reason,
    )
    return {"user": res.data[0]}


@router.post("/users/{user_id}/force-reverify")
def force_user_reverify(
    user_id: str,
    body: ForceReverifyIn,
    user: CurrentUser = Depends(require_roles("admin")),
):
    sb = get_supabase_admin()
    _guard_target_user(sb, user, user_id)
    try:
        sb.auth.admin.update_user_by_id(
            user_id,
            {"email_confirm": False, "phone_confirm": False},
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to force re-verification: {exc}")

    res = (
        sb.table("profiles")
        .update({"email_verified": False, "phone_verified": False})
        .eq("id", user_id)
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=404, detail="User not found.")
    _log_audit(sb, user.id, "user_force_reverify", "user", user_id, body.reason)
    return {"user": res.data[0]}


@router.delete("/users/{user_id}")
def delete_user(
    user_id: str,
    user: CurrentUser = Depends(require_roles("admin")),
):
    if not user.is_super_admin:
        raise HTTPException(status_code=403, detail="Only the super-admin can delete users.")
    sb = get_supabase_admin()
    target = _guard_target_user(sb, user, user_id)
    try:
        sb.auth.admin.delete_user(user_id)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to delete user: {exc}")
    _log_audit(sb, user.id, "user_deleted", "user", user_id, f"Deleted {target.get('email') or user_id}")
    return {"deleted": True}


@router.get("/orders")
def list_all_orders(
    status: str = Query(default=""),
    area: str = Query(default=""),
    user: CurrentUser = Depends(require_roles("admin")),
):
    sb = get_supabase_admin()
    q = sb.table("orders").select("*, chefs(kitchen_name), profiles!orders_customer_id_fkey(full_name)")
    if status:
        q = q.eq("status", status)
    if area:
        q = q.ilike("delivery_area", f"%{area}%")
    orders = q.order("placed_at", desc=True).limit(200).execute().data or []
    return {"orders": orders}


@router.get("/reviews")
def list_all_reviews(user: CurrentUser = Depends(require_roles("admin"))):
    sb = get_supabase_admin()
    reviews = (
        sb.table("ratings")
        .select("*, dishes(name), chefs(kitchen_name), profiles!ratings_customer_id_fkey(full_name)")
        .order("created_at", desc=True)
        .limit(200)
        .execute()
        .data
        or []
    )
    return {"reviews": reviews}


@router.patch("/reviews/{rating_id}")
def moderate_review(
    rating_id: str,
    body: ReviewModerateIn,
    user: CurrentUser = Depends(require_roles("admin")),
):
    sb = get_supabase_admin()
    res = sb.table("ratings").update({"is_hidden": body.is_hidden}).eq("id", rating_id).execute()
    if not res.data:
        raise HTTPException(status_code=404, detail="Review not found.")
    _log_audit(
        sb,
        user.id,
        "review_hidden" if body.is_hidden else "review_restored",
        "review",
        rating_id,
        "Moderated by admin",
    )
    return {"review": res.data[0]}


@router.get("/activity")
def list_admin_activity(
    action: str = Query(default=""),
    admin_id: str = Query(default=""),
    user: CurrentUser = Depends(require_roles("admin")),
):
    sb = get_supabase_admin()
    q = sb.table("admin_audit_log").select("*, profiles!admin_audit_log_admin_id_fkey(full_name, email)")
    if action:
        q = q.eq("action", action)
    if admin_id:
        q = q.eq("admin_id", admin_id)
    logs = q.order("created_at", desc=True).limit(200).execute().data or []
    return {"logs": logs}


@router.get("/dashboard")
def admin_dashboard(user: CurrentUser = Depends(require_roles("admin"))):
    sb = get_supabase_admin()
    orders = sb.table("orders").select("id, chef_id, status, total_amount, placed_at").execute().data or []
    order_items = sb.table("order_items").select("dish_id, dish_name_snapshot, qty").execute().data or []
    chefs = sb.table("chefs").select("id, kitchen_name, status, rating_avg").execute().data or []

    pending_verifications = sum(1 for c in chefs if c["status"] == "pending")
    valid_orders = [o for o in orders if o["status"] not in ("cancelled", "rejected")]
    total_revenue = round(sum(float(o["total_amount"]) for o in valid_orders), 2)

    day_counts: Counter = Counter()
    for o in orders:
        day = o["placed_at"][:10]
        day_counts[day] += 1
    orders_per_day = [{"date": d, "count": c} for d, c in sorted(day_counts.items())[-14:]]

    chef_map = {c["id"]: c["kitchen_name"] for c in chefs}
    chef_counts: Counter = Counter(o["chef_id"] for o in valid_orders)
    top_chefs = [
        {"chef_id": cid, "kitchen_name": chef_map.get(cid, "Unknown"), "orders": cnt}
        for cid, cnt in chef_counts.most_common(5)
    ]

    dish_counts: Counter = Counter()
    dish_names: dict[str, str] = {}
    for oi in order_items:
        dish_counts[oi["dish_id"]] += oi["qty"]
        dish_names[oi["dish_id"]] = oi["dish_name_snapshot"]
    top_dishes = [
        {"dish_id": did, "name": dish_names.get(did, "Unknown"), "qty": cnt}
        for did, cnt in dish_counts.most_common(5)
    ]

    rec_cache = get_recommender_cache()
    return {
        "total_orders": len(orders),
        "total_revenue": total_revenue,
        "pending_verifications": pending_verifications,
        "orders_per_day": orders_per_day,
        "top_chefs": top_chefs,
        "top_dishes": top_dishes,
        "recommender_eval": {
            "cf_precision_at_5": rec_cache.cf_precision_at_5,
            "baseline_precision_at_5": rec_cache.baseline_precision_at_5,
            "beats_baseline": rec_cache.beats_baseline,
            "eval_summary": rec_cache.eval_summary,
            "last_computed_at": rec_cache.last_computed_at,
        },
    }


@router.post("/recommender/recompute")
def trigger_recommender_recompute(user: CurrentUser = Depends(require_roles("admin"))):
    recompute_recommender()
    rec_cache = get_recommender_cache()
    _log_audit(sb=get_supabase_admin(), admin_id=user.id, action="recommender_recomputed", target_type="system", target_id="recommender", reason="Manual recompute")
    return {
        "cf_precision_at_5": rec_cache.cf_precision_at_5,
        "baseline_precision_at_5": rec_cache.baseline_precision_at_5,
        "beats_baseline": rec_cache.beats_baseline,
        "eval_summary": rec_cache.eval_summary,
    }
