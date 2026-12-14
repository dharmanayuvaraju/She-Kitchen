from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from app.auth import CurrentUser, require_roles
from app.config import settings
from app.db import get_supabase_admin

router = APIRouter(prefix="/api/chef", tags=["chef"])


class ChefSignupIn(BaseModel):
    kitchen_name: str = Field(..., min_length=2, max_length=100)
    bio: str = Field(default="", max_length=500)
    fssai_number: str = Field(..., min_length=8, max_length=30)
    area: str = Field(..., min_length=2, max_length=80)
    pincode: str = Field(..., min_length=4, max_length=12)
    cover_url: str = ""


class CoverUpdateIn(BaseModel):
    cover_url: str = Field(..., min_length=10)


class AvatarUpdateIn(BaseModel):
    avatar_url: str = Field(..., min_length=10)


class VerificationDocIn(BaseModel):
    doc_type: str = Field(..., pattern="^(fssai|id_proof)$")
    storage_path: str = Field(..., min_length=3)


class DishIn(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    description: str = Field(default="", max_length=400)
    category: str = Field(..., min_length=2, max_length=50)
    category_id: str | None = None
    is_veg: bool = True
    price: float = Field(..., gt=0)
    quantity_available: int = Field(..., ge=0)
    is_available: bool = True
    photo_url: str = ""


class DishUpdateIn(BaseModel):
    name: str | None = None
    description: str | None = None
    category: str | None = None
    category_id: str | None = None
    is_veg: bool | None = None
    price: float | None = Field(default=None, gt=0)
    quantity_available: int | None = Field(default=None, ge=0)
    is_available: bool | None = None
    photo_url: str | None = None


class OrderStatusUpdateIn(BaseModel):
    status: str = Field(..., pattern="^(accepted|rejected|preparing|ready|out_for_delivery|delivered)$")
    rejection_reason: str = ""


class CategoryIn(BaseModel):
    name: str = Field(..., min_length=1, max_length=60)
    sort_order: int = 0


class RestockItemIn(BaseModel):
    dish_id: str
    new_stock: int = Field(..., ge=0)


class BulkRestockIn(BaseModel):
    items: list[RestockItemIn] = Field(..., min_length=1)
    reason: str = "Manual restock"


def _get_chef_for_user(user_id: str) -> dict | None:
    sb = get_supabase_admin()
    res = sb.table("chefs").select("*").eq("profile_id", user_id).limit(1).execute()
    return res.data[0] if res.data else None


@router.get("/me")
def get_my_kitchen(user: CurrentUser = Depends(require_roles("chef"))):
    chef = _get_chef_for_user(user.id)
    if not chef:
        return {"chef": None, "docs": []}
    sb = get_supabase_admin()
    docs = sb.table("verification_docs").select("*").eq("chef_id", chef["id"]).execute().data or []
    return {"chef": chef, "docs": docs}


def _validate_storage_url(url: str, chef_id: str) -> None:
    if not url:
        return
    expected_prefix = f"{settings.supabase_url}/storage/v1/object/public/dish-photos/{chef_id}/"
    if not url.startswith(expected_prefix):
        raise HTTPException(status_code=400, detail="Photo must be stored inside your own kitchen folder.")


@router.post("/register")
def register_or_resubmit_kitchen(
    body: ChefSignupIn,
    user: CurrentUser = Depends(require_roles("chef")),
):
    sb = get_supabase_admin()
    existing = _get_chef_for_user(user.id)
    if existing:
        if existing["status"] == "approved":
            raise HTTPException(status_code=400, detail="Your kitchen is already approved.")
        if body.cover_url:
            _validate_storage_url(body.cover_url, existing["id"])
        update_payload = {
            "kitchen_name": body.kitchen_name,
            "bio": body.bio,
            "fssai_number": body.fssai_number,
            "area": body.area,
            "pincode": body.pincode,
            "status": "pending",
            "rejection_reason": "",
        }
        if body.cover_url:
            update_payload["cover_url"] = body.cover_url
        updated = (
            sb.table("chefs")
            .update(update_payload)
            .eq("id", existing["id"])
            .execute()
        )
        return {"chef": updated.data[0]}

    created = (
        sb.table("chefs")
        .insert({
            "profile_id": user.id,
            "kitchen_name": body.kitchen_name,
            "bio": body.bio,
            "fssai_number": body.fssai_number,
            "area": body.area,
            "pincode": body.pincode,
            "cover_url": "",
            "status": "pending",
        })
        .execute()
    )
    return {"chef": created.data[0]}


@router.patch("/kitchen/cover")
def update_kitchen_cover(
    body: CoverUpdateIn,
    user: CurrentUser = Depends(require_roles("chef")),
):
    chef = _get_chef_for_user(user.id)
    if not chef:
        raise HTTPException(status_code=404, detail="Kitchen profile not found.")
    _validate_storage_url(body.cover_url, chef["id"])
    sb = get_supabase_admin()
    res = sb.table("chefs").update({"cover_url": body.cover_url}).eq("id", chef["id"]).execute()
    return {"chef": res.data[0]}


@router.patch("/kitchen/avatar")
def update_kitchen_avatar(
    body: AvatarUpdateIn,
    user: CurrentUser = Depends(require_roles("chef")),
):
    chef = _get_chef_for_user(user.id)
    if not chef:
        raise HTTPException(status_code=404, detail="Kitchen profile not found.")
    _validate_storage_url(body.avatar_url, chef["id"])
    sb = get_supabase_admin()
    sb.table("profiles").update({"avatar_url": body.avatar_url}).eq("id", user.id).execute()
    res = sb.table("chefs").update({"avatar_url": body.avatar_url}).eq("id", chef["id"]).execute()
    return {"chef": res.data[0]}


@router.post("/docs")
def save_verification_doc(
    body: VerificationDocIn,
    user: CurrentUser = Depends(require_roles("chef")),
):
    chef = _get_chef_for_user(user.id)
    if not chef:
        raise HTTPException(status_code=404, detail="Please register your kitchen first.")
    sb = get_supabase_admin()
    # Replace previous doc of same type if exists
    sb.table("verification_docs").delete().eq("chef_id", chef["id"]).eq("doc_type", body.doc_type).execute()
    inserted = (
        sb.table("verification_docs")
        .insert({
            "chef_id": chef["id"],
            "doc_type": body.doc_type,
            "storage_path": body.storage_path,
        })
        .execute()
    )
    return {"doc": inserted.data[0]}


@router.get("/dashboard")
def get_chef_dashboard(user: CurrentUser = Depends(require_roles("chef"))):
    chef = _get_chef_for_user(user.id)
    if not chef:
        raise HTTPException(status_code=404, detail="Kitchen profile not found.")
    sb = get_supabase_admin()

    now = datetime.now(timezone.utc)
    start_of_day = now.replace(hour=0, minute=0, second=0, microsecond=0).isoformat()
    start_of_week = (now - timedelta(days=now.weekday())).replace(hour=0, minute=0, second=0, microsecond=0).isoformat()

    orders = (
        sb.table("orders")
        .select("id, status, total_amount, delivery_fee, tax_amount, placed_at")
        .eq("chef_id", chef["id"])
        .gte("placed_at", start_of_week)
        .execute()
        .data
        or []
    )

    def net_earning(o: dict) -> float:
        return max(
            0.0,
            float(o["total_amount"]) - float(o.get("delivery_fee") or 0) - float(o.get("tax_amount") or 0),
        )

    today_orders = [o for o in orders if o["placed_at"] >= start_of_day]
    earnings_today = sum(net_earning(o) for o in today_orders if o["status"] == "delivered")
    earnings_week = sum(net_earning(o) for o in orders if o["status"] == "delivered")

    return {
        "today_orders_count": len(today_orders),
        "earnings_today": round(earnings_today, 2),
        "earnings_week": round(earnings_week, 2),
        "rating_avg": float(chef["rating_avg"]),
        "rating_count": chef["rating_count"],
    }


@router.get("/dishes")
def list_my_dishes(user: CurrentUser = Depends(require_roles("chef"))):
    chef = _get_chef_for_user(user.id)
    if not chef:
        return {"dishes": []}
    sb = get_supabase_admin()
    dishes = (
        sb.table("dishes")
        .select("*")
        .eq("chef_id", chef["id"])
        .eq("is_archived", False)
        .order("created_at", desc=True)
        .execute()
        .data
        or []
    )
    return {"dishes": dishes}


def _verify_category_ownership(sb, category_id: str | None, chef_id: str) -> None:
    if not category_id:
        return
    cat = (
        sb.table("menu_categories")
        .select("id")
        .eq("id", category_id)
        .eq("chef_id", chef_id)
        .limit(1)
        .execute()
    )
    if not cat.data:
        raise HTTPException(status_code=400, detail="Invalid category for this kitchen.")


@router.post("/dishes", status_code=status.HTTP_201_CREATED)
def create_dish(body: DishIn, user: CurrentUser = Depends(require_roles("chef"))):
    chef = _get_chef_for_user(user.id)
    if not chef:
        raise HTTPException(status_code=404, detail="Kitchen profile not found.")
    if chef["status"] != "approved":
        raise HTTPException(
            status_code=403,
            detail="Your kitchen must be approved by an admin before publishing dishes.",
        )
    sb = get_supabase_admin()
    _verify_category_ownership(sb, body.category_id, chef["id"])
    payload = body.model_dump()
    payload["stock_count"] = body.quantity_available
    payload["sold_out"] = body.quantity_available <= 0
    res = (
        sb.table("dishes")
        .insert({
            "chef_id": chef["id"],
            **payload,
        })
        .execute()
    )
    return {"dish": res.data[0]}


@router.patch("/dishes/{dish_id}")
def update_dish(
    dish_id: str,
    body: DishUpdateIn,
    user: CurrentUser = Depends(require_roles("chef")),
):
    chef = _get_chef_for_user(user.id)
    if not chef:
        raise HTTPException(status_code=404, detail="Kitchen profile not found.")
    sb = get_supabase_admin()
    payload = {k: v for k, v in body.model_dump().items() if v is not None}
    if not payload:
        raise HTTPException(status_code=400, detail="No fields provided to update.")
    if "quantity_available" in payload:
        payload["stock_count"] = payload["quantity_available"]
        payload["sold_out"] = payload["quantity_available"] <= 0
    if "category_id" in payload:
        _verify_category_ownership(sb, payload["category_id"], chef["id"])
    res = (
        sb.table("dishes")
        .update(payload)
        .eq("id", dish_id)
        .eq("chef_id", chef["id"])
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=404, detail="Dish not found.")
    return {"dish": res.data[0]}


@router.delete("/dishes/{dish_id}")
def delete_dish(dish_id: str, user: CurrentUser = Depends(require_roles("chef"))):
    chef = _get_chef_for_user(user.id)
    if not chef:
        raise HTTPException(status_code=404, detail="Kitchen profile not found.")
    sb = get_supabase_admin()
    res = (
        sb.table("dishes")
        .update({"is_archived": True, "is_available": False})
        .eq("id", dish_id)
        .eq("chef_id", chef["id"])
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=404, detail="Dish not found.")
    return {"deleted": True}


@router.patch("/kitchen/open")
def toggle_kitchen_open(is_open: bool, user: CurrentUser = Depends(require_roles("chef"))):
    chef = _get_chef_for_user(user.id)
    if not chef:
        raise HTTPException(status_code=404, detail="Kitchen profile not found.")
    sb = get_supabase_admin()
    res = sb.table("chefs").update({"is_open": is_open}).eq("id", chef["id"]).execute()
    return {"chef": res.data[0]}


@router.get("/orders")
def list_chef_orders(user: CurrentUser = Depends(require_roles("chef"))):
    chef = _get_chef_for_user(user.id)
    if not chef:
        return {"orders": []}
    sb = get_supabase_admin()
    orders = (
        sb.table("orders")
        .select("*, order_items(*), profiles!orders_customer_id_fkey(full_name, phone)")
        .eq("chef_id", chef["id"])
        .order("placed_at", desc=True)
        .execute()
        .data
        or []
    )
    return {"orders": orders}


ALLOWED_TRANSITIONS = {
    "placed": {"accepted", "rejected", "preparing"},
    "accepted": {"preparing"},
    "preparing": {"ready", "out_for_delivery"},
    "ready": {"out_for_delivery", "delivered"},
    "out_for_delivery": {"delivered"},
}


@router.patch("/orders/{order_id}/status")
def update_order_status(
    order_id: str,
    body: OrderStatusUpdateIn,
    user: CurrentUser = Depends(require_roles("chef")),
):
    chef = _get_chef_for_user(user.id)
    if not chef:
        raise HTTPException(status_code=404, detail="Kitchen profile not found.")
    sb = get_supabase_admin()
    existing = (
        sb.table("orders")
        .select("id, status")
        .eq("id", order_id)
        .eq("chef_id", chef["id"])
        .limit(1)
        .execute()
    )
    if not existing.data:
        raise HTTPException(status_code=404, detail="Order not found.")

    current_status = existing.data[0]["status"]
    if body.status not in ALLOWED_TRANSITIONS.get(current_status, set()):
        raise HTTPException(
            status_code=400,
            detail=f"Cannot move order from '{current_status}' to '{body.status}'.",
        )
    if body.status == "rejected" and not body.rejection_reason.strip():
        raise HTTPException(
            status_code=400,
            detail="Please provide a reason when rejecting an order.",
        )

    update_payload: dict = {
        "status": body.status,
        "rejection_reason": body.rejection_reason.strip(),
    }
    if body.status == "delivered":
        update_payload["delivered_at"] = datetime.now(timezone.utc).isoformat()

    updated = (
        sb.table("orders")
        .update(update_payload)
        .eq("id", order_id)
        .eq("chef_id", chef["id"])
        .execute()
    )
    sb.table("order_status_history").insert({
        "order_id": order_id,
        "status": body.status,
        "note": body.rejection_reason.strip() if body.status == "rejected" else f"Updated to {body.status}",
    }).execute()
    return {"order": updated.data[0]}


@router.get("/categories")
def list_categories(user: CurrentUser = Depends(require_roles("chef"))):
    chef = _get_chef_for_user(user.id)
    if not chef:
        return {"categories": []}
    sb = get_supabase_admin()
    cats = (
        sb.table("menu_categories")
        .select("*")
        .eq("chef_id", chef["id"])
        .order("sort_order")
        .execute()
        .data
        or []
    )
    return {"categories": cats}


@router.post("/categories", status_code=status.HTTP_201_CREATED)
def create_category(body: CategoryIn, user: CurrentUser = Depends(require_roles("chef"))):
    chef = _get_chef_for_user(user.id)
    if not chef:
        raise HTTPException(status_code=404, detail="Kitchen profile not found.")
    sb = get_supabase_admin()
    res = sb.table("menu_categories").insert({"chef_id": chef["id"], **body.model_dump()}).execute()
    return {"category": res.data[0]}


@router.delete("/categories/{category_id}")
def delete_category(category_id: str, user: CurrentUser = Depends(require_roles("chef"))):
    chef = _get_chef_for_user(user.id)
    if not chef:
        raise HTTPException(status_code=404, detail="Kitchen profile not found.")
    sb = get_supabase_admin()
    sb.table("menu_categories").delete().eq("id", category_id).eq("chef_id", chef["id"]).execute()
    return {"deleted": True}


@router.get("/inventory/restock")
def get_inventory_overview(user: CurrentUser = Depends(require_roles("chef"))):
    chef = _get_chef_for_user(user.id)
    if not chef:
        return {"dishes": [], "low_stock": []}
    sb = get_supabase_admin()
    dishes = sb.table("dishes").select("id, name, stock_count, sold_out, is_available").eq("chef_id", chef["id"]).execute().data or []
    low_stock = [d for d in dishes if (d.get("stock_count") or 0) <= 5]
    return {"dishes": dishes, "low_stock": low_stock}


@router.post("/inventory/restock")
def bulk_restock(body: BulkRestockIn, user: CurrentUser = Depends(require_roles("chef"))):
    chef = _get_chef_for_user(user.id)
    if not chef:
        raise HTTPException(status_code=404, detail="Kitchen profile not found.")
    sb = get_supabase_admin()
    for item in body.items:
        existing = (
            sb.table("dishes")
            .select("id, stock_count")
            .eq("id", item.dish_id)
            .eq("chef_id", chef["id"])
            .limit(1)
            .execute()
        )
        if not existing.data:
            continue
        old_stock = existing.data[0].get("stock_count") or 0
        delta = item.new_stock - old_stock
        sb.table("dishes").update({
            "stock_count": item.new_stock,
            "quantity_available": item.new_stock,
            "sold_out": item.new_stock <= 0,
        }).eq("id", item.dish_id).eq("chef_id", chef["id"]).execute()
        sb.table("inventory_log").insert({
            "dish_id": item.dish_id,
            "chef_id": chef["id"],
            "delta": delta,
            "reason": body.reason,
        }).execute()
    return {"updated": True}


@router.get("/reviews")
def list_chef_reviews(user: CurrentUser = Depends(require_roles("chef"))):
    chef = _get_chef_for_user(user.id)
    if not chef:
        return {"reviews": []}
    sb = get_supabase_admin()
    reviews = (
        sb.table("ratings")
        .select("*, dishes(name), profiles!ratings_customer_id_fkey(full_name)")
        .eq("chef_id", chef["id"])
        .eq("is_hidden", False)
        .order("created_at", desc=True)
        .execute()
        .data
        or []
    )
    return {"reviews": reviews}
