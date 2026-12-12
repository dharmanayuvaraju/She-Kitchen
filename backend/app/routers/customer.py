from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from app.auth import CurrentUser, require_roles
from app.db import get_supabase_admin
from app.recommender import recommend_for_user

router = APIRouter(prefix="/api/customer", tags=["customer"])


class OrderItemIn(BaseModel):
    dish_id: str
    qty: int = Field(..., gt=0, le=20)


class PlaceOrderIn(BaseModel):
    chef_id: str
    items: list[OrderItemIn] = Field(..., min_length=1)
    delivery_address: str = Field(..., min_length=5, max_length=300)
    delivery_area: str = Field(..., min_length=2, max_length=80)
    pincode: str = Field(..., min_length=4, max_length=12)


class RatingIn(BaseModel):
    order_id: str
    dish_id: str
    stars: int = Field(..., ge=1, le=5)
    review: str = Field(default="", max_length=500)


@router.get("/browse")
def browse_dishes(
    area: str = Query(default=""),
    pincode: str = Query(default=""),
    category: str = Query(default=""),
    is_veg: bool | None = Query(default=None),
    user: CurrentUser = Depends(require_roles("customer", "chef", "admin")),
):
    sb = get_supabase_admin()
    query = (
        sb.table("dishes")
        .select("*, chefs!inner(id, kitchen_name, area, pincode, rating_avg, rating_count, status)")
        .eq("is_available", True)
        .eq("chefs.status", "approved")
    )
    if category:
        query = query.eq("category", category)
    if is_veg is not None:
        query = query.eq("is_veg", is_veg)

    dishes = query.execute().data or []

    # Sort nearest pincode and area first, then everything else
    target_pincode = pincode or user.pincode
    target_area = (area or user.area).lower()

    def sort_key(d: dict):
        chef = d.get("chefs") or {}
        same_pin = 0 if target_pincode and chef.get("pincode") == target_pincode else 1
        same_area = 0 if target_area and (chef.get("area") or "").lower() == target_area else 1
        return (same_pin, same_area, -float(chef.get("rating_avg") or 0))

    dishes.sort(key=sort_key)
    return {"dishes": dishes}


@router.get("/dishes/{dish_id}")
def get_dish_detail(
    dish_id: str,
    user: CurrentUser = Depends(require_roles("customer", "chef", "admin")),
):
    sb = get_supabase_admin()
    res = (
        sb.table("dishes")
        .select("*, chefs!inner(id, kitchen_name, bio, area, pincode, rating_avg, rating_count, status)")
        .eq("id", dish_id)
        .eq("chefs.status", "approved")
        .limit(1)
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=404, detail="Dish not found.")
    dish = res.data[0]
    other_dishes = (
        sb.table("dishes")
        .select("*")
        .eq("chef_id", dish["chef_id"])
        .eq("is_available", True)
        .neq("id", dish_id)
        .execute()
        .data
        or []
    )
    reviews = (
        sb.table("ratings")
        .select("id, stars, review, created_at, profiles!ratings_customer_id_fkey(full_name)")
        .eq("dish_id", dish_id)
        .eq("is_hidden", False)
        .order("created_at", desc=True)
        .limit(20)
        .execute()
        .data
        or []
    )
    return {"dish": dish, "other_dishes": other_dishes, "reviews": reviews}


@router.get("/recommendations")
def get_recommendations(user: CurrentUser = Depends(require_roles("customer", "chef", "admin"))):
    rec = recommend_for_user(user.id, area=user.area, limit=8)
    sb = get_supabase_admin()
    dishes = []
    if rec["dish_ids"]:
        rows = (
            sb.table("dishes")
            .select("*, chefs!inner(id, kitchen_name, area, pincode, rating_avg, status)")
            .in_("id", rec["dish_ids"])
            .eq("is_available", True)
            .eq("chefs.status", "approved")
            .execute()
            .data
            or []
        )
        by_id = {r["id"]: r for r in rows}
        dishes = [by_id[did] for did in rec["dish_ids"] if did in by_id]
    return {
        "dishes": dishes,
        "strategy": rec["strategy"],
        "metrics": rec["metrics"],
    }


@router.post("/orders", status_code=status.HTTP_201_CREATED)
def place_order(
    body: PlaceOrderIn,
    user: CurrentUser = Depends(require_roles("customer")),
):
    sb = get_supabase_admin()
    chef_res = (
        sb.table("chefs")
        .select("id, status")
        .eq("id", body.chef_id)
        .eq("status", "approved")
        .limit(1)
        .execute()
    )
    if not chef_res.data:
        raise HTTPException(status_code=400, detail="This kitchen is not currently accepting orders.")

    dish_ids = [item.dish_id for item in body.items]
    dishes_res = (
        sb.table("dishes")
        .select("*")
        .in_("id", dish_ids)
        .eq("chef_id", body.chef_id)
        .eq("is_available", True)
        .execute()
    )
    dishes_map = {d["id"]: d for d in (dishes_res.data or [])}

    total = 0.0
    order_items_payload = []
    for item in body.items:
        d = dishes_map.get(item.dish_id)
        if not d:
            raise HTTPException(
                status_code=400,
                detail="One or more dishes are unavailable or belong to a different kitchen.",
            )
        if d["quantity_available"] < item.qty:
            raise HTTPException(
                status_code=400,
                detail=f"Only {d['quantity_available']} left for {d['name']}.",
            )
        total += float(d["price"]) * item.qty
        order_items_payload.append({
            "dish_id": d["id"],
            "dish_name_snapshot": d["name"],
            "price_snapshot": d["price"],
            "qty": item.qty,
        })

    order_res = (
        sb.table("orders")
        .insert({
            "customer_id": user.id,
            "chef_id": body.chef_id,
            "status": "placed",
            "total_amount": round(total, 2),
            "delivery_address": body.delivery_address,
            "delivery_area": body.delivery_area,
            "pincode": body.pincode,
        })
        .execute()
    )
    order = order_res.data[0]

    for oi in order_items_payload:
        oi["order_id"] = order["id"]
    sb.table("order_items").insert(order_items_payload).execute()

    # Decrement quantity_available
    for item in body.items:
        d = dishes_map[item.dish_id]
        new_qty = max(0, d["quantity_available"] - item.qty)
        sb.table("dishes").update({"quantity_available": new_qty}).eq("id", d["id"]).execute()

    return {"order": order}


@router.get("/orders")
def list_my_orders(user: CurrentUser = Depends(require_roles("customer"))):
    sb = get_supabase_admin()
    orders = (
        sb.table("orders")
        .select("*, order_items(*), chefs(kitchen_name, area)")
        .eq("customer_id", user.id)
        .order("placed_at", desc=True)
        .execute()
        .data
        or []
    )
    return {"orders": orders}


@router.get("/orders/{order_id}")
def get_my_order(order_id: str, user: CurrentUser = Depends(require_roles("customer"))):
    sb = get_supabase_admin()
    res = (
        sb.table("orders")
        .select("*, order_items(*), chefs(kitchen_name, area, pincode)")
        .eq("id", order_id)
        .eq("customer_id", user.id)
        .limit(1)
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=404, detail="Order not found.")
    rating = sb.table("ratings").select("*").eq("order_id", order_id).limit(1).execute().data
    return {"order": res.data[0], "rating": rating[0] if rating else None}


@router.post("/ratings", status_code=status.HTTP_201_CREATED)
def submit_rating(body: RatingIn, user: CurrentUser = Depends(require_roles("customer"))):
    sb = get_supabase_admin()
    order_res = (
        sb.table("orders")
        .select("id, customer_id, chef_id, status")
        .eq("id", body.order_id)
        .eq("customer_id", user.id)
        .limit(1)
        .execute()
    )
    if not order_res.data:
        raise HTTPException(status_code=404, detail="Order not found.")
    order = order_res.data[0]
    if order["status"] != "delivered":
        raise HTTPException(status_code=400, detail="You can only rate delivered orders.")

    existing = sb.table("ratings").select("id").eq("order_id", body.order_id).limit(1).execute()
    if existing.data:
        raise HTTPException(status_code=400, detail="You have already rated this order.")

    inserted = (
        sb.table("ratings")
        .insert({
            "order_id": body.order_id,
            "customer_id": user.id,
            "chef_id": order["chef_id"],
            "dish_id": body.dish_id,
            "stars": body.stars,
            "review": body.review,
        })
        .execute()
    )
    return {"rating": inserted.data[0]}
