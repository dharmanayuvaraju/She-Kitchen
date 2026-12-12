from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from app.auth import CurrentUser, require_roles
from app.db import get_supabase_admin
from app.recommender import recommend_for_user

router = APIRouter(prefix="/api/customer", tags=["customer"])


class OrderItemIn(BaseModel):
    dish_id: str
    qty: int = Field(..., gt=0, le=20)


class AddressIn(BaseModel):
    label: str = Field(default="Home", min_length=1, max_length=40)
    line1: str = Field(..., min_length=3, max_length=300)
    area: str = Field(..., min_length=2, max_length=80)
    pincode: str = Field(..., min_length=4, max_length=12)
    lat: float = 12.9716
    lng: float = 77.5946
    is_default: bool = False


class PlaceOrderIn(BaseModel):
    chef_id: str
    items: list[OrderItemIn] = Field(..., min_length=1)
    address_id: str | None = None
    delivery_address: str = ""
    delivery_area: str = ""
    pincode: str = ""
    payment_method: str = Field(default="cod", pattern="^(cod|demo_upi|demo_card)$")


class RatingIn(BaseModel):
    order_id: str
    dish_id: str
    stars: int = Field(..., ge=1, le=5)
    review: str = Field(default="", max_length=500)


@router.get("/restaurants")
def list_restaurants(
    pincode: str = Query(default=""),
    area: str = Query(default=""),
    search: str = Query(default=""),
    cuisine: str = Query(default=""),
    user: CurrentUser = Depends(require_roles("customer", "chef", "admin")),
):
    sb = get_supabase_admin()
    chefs = sb.table("chefs").select("*").eq("status", "approved").execute().data or []

    q_search = search.strip().lower()
    q_cuisine = cuisine.strip().lower()
    filtered = []
    for c in chefs:
        if q_search and q_search not in c["kitchen_name"].lower() and q_search not in (c.get("area") or "").lower():
            continue
        cuisines = [x.lower() for x in (c.get("cuisines") or [])]
        if q_cuisine and q_cuisine not in cuisines:
            continue
        filtered.append(c)

    target_pin = pincode or user.pincode
    target_area = (area or user.area).lower()

    def sort_key(c: dict):
        is_closed = 0 if c.get("is_open", True) else 1
        same_pin = 0 if target_pin and c.get("pincode") == target_pin else 1
        same_area = 0 if target_area and (c.get("area") or "").lower() == target_area else 1
        return (is_closed, same_pin, same_area, -float(c.get("rating_avg") or 0))

    filtered.sort(key=sort_key)
    return {"restaurants": filtered}


@router.get("/restaurants/{chef_id}")
def get_restaurant_menu(
    chef_id: str,
    user: CurrentUser = Depends(require_roles("customer", "chef", "admin")),
):
    sb = get_supabase_admin()
    chef_res = sb.table("chefs").select("*").eq("id", chef_id).eq("status", "approved").limit(1).execute()
    if not chef_res.data:
        raise HTTPException(status_code=404, detail="Restaurant not found.")
    chef = chef_res.data[0]

    categories = (
        sb.table("menu_categories")
        .select("*")
        .eq("chef_id", chef_id)
        .order("sort_order")
        .execute()
        .data
        or []
    )
    dishes = (
        sb.table("dishes")
        .select("*")
        .eq("chef_id", chef_id)
        .eq("is_available", True)
        .execute()
        .data
        or []
    )

    cat_map = {c["id"]: {**c, "dishes": []} for c in categories}
    uncategorized = []
    for d in dishes:
        cid = d.get("category_id")
        if cid and cid in cat_map:
            cat_map[cid]["dishes"].append(d)
        else:
            uncategorized.append(d)

    grouped = [c for c in cat_map.values() if c["dishes"]]
    if uncategorized:
        grouped.append({"id": "other", "name": "Specials", "sort_order": 999, "dishes": uncategorized})

    return {"restaurant": chef, "categories": grouped}


@router.get("/addresses")
def list_addresses(user: CurrentUser = Depends(require_roles("customer"))):
    sb = get_supabase_admin()
    rows = (
        sb.table("addresses")
        .select("*")
        .eq("customer_id", user.id)
        .order("is_default", desc=True)
        .order("created_at", desc=True)
        .execute()
        .data
        or []
    )
    return {"addresses": rows}


@router.post("/addresses", status_code=status.HTTP_201_CREATED)
def create_address(body: AddressIn, user: CurrentUser = Depends(require_roles("customer"))):
    sb = get_supabase_admin()
    if body.is_default:
        sb.table("addresses").update({"is_default": False}).eq("customer_id", user.id).execute()
    res = sb.table("addresses").insert({"customer_id": user.id, **body.model_dump()}).execute()
    return {"address": res.data[0]}


@router.patch("/addresses/{address_id}")
def update_address(address_id: str, body: AddressIn, user: CurrentUser = Depends(require_roles("customer"))):
    sb = get_supabase_admin()
    if body.is_default:
        sb.table("addresses").update({"is_default": False}).eq("customer_id", user.id).execute()
    res = (
        sb.table("addresses")
        .update(body.model_dump())
        .eq("id", address_id)
        .eq("customer_id", user.id)
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=404, detail="Address not found.")
    return {"address": res.data[0]}


@router.delete("/addresses/{address_id}")
def delete_address(address_id: str, user: CurrentUser = Depends(require_roles("customer"))):
    sb = get_supabase_admin()
    sb.table("addresses").delete().eq("id", address_id).eq("customer_id", user.id).execute()
    return {"deleted": True}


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
        .eq("sold_out", False)
        .eq("chefs.status", "approved")
    )
    if category:
        query = query.eq("category", category)
    if is_veg is not None:
        query = query.eq("is_veg", is_veg)

    dishes = query.execute().data or []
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
def get_dish_detail(dish_id: str, user: CurrentUser = Depends(require_roles("customer", "chef", "admin"))):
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
    return {"dishes": dishes, "strategy": rec["strategy"], "metrics": rec["metrics"]}


@router.post("/orders", status_code=status.HTTP_201_CREATED)
def place_order(body: PlaceOrderIn, user: CurrentUser = Depends(require_roles("customer"))):
    sb = get_supabase_admin()
    chef_res = (
        sb.table("chefs")
        .select("id, status, is_open, delivery_fee, prep_time_minutes")
        .eq("id", body.chef_id)
        .eq("status", "approved")
        .limit(1)
        .execute()
    )
    if not chef_res.data:
        raise HTTPException(status_code=400, detail="This kitchen is not currently accepting orders.")
    chef = chef_res.data[0]
    if not chef.get("is_open", True):
        raise HTTPException(status_code=400, detail="This kitchen is currently closed.")

    addr_line = body.delivery_address
    addr_area = body.delivery_area
    addr_pin = body.pincode
    if body.address_id:
        addr_res = (
            sb.table("addresses")
            .select("*")
            .eq("id", body.address_id)
            .eq("customer_id", user.id)
            .limit(1)
            .execute()
        )
        if not addr_res.data:
            raise HTTPException(status_code=404, detail="Selected address not found.")
        a = addr_res.data[0]
        addr_line, addr_area, addr_pin = a["line1"], a["area"], a["pincode"]

    if not addr_line or not addr_area or not addr_pin:
        raise HTTPException(status_code=400, detail="Please provide a complete delivery address.")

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

    subtotal = 0.0
    order_items_payload = []
    for item in body.items:
        d = dishes_map.get(item.dish_id)
        if not d or d.get("sold_out"):
            raise HTTPException(status_code=400, detail="One or more dishes are sold out or unavailable.")
        stock = d.get("stock_count", d.get("quantity_available", 0))
        if stock < item.qty:
            raise HTTPException(status_code=400, detail=f"Only {stock} left for {d['name']}.")
        subtotal += float(d["price"]) * item.qty
        order_items_payload.append({
            "dish_id": d["id"],
            "dish_name_snapshot": d["name"],
            "price_snapshot": d["price"],
            "qty": item.qty,
        })

    delivery_fee = float(chef.get("delivery_fee") or 30)
    tax_amount = round(subtotal * 0.05, 2)
    grand_total = round(subtotal + delivery_fee + tax_amount, 2)
    payment_status = "paid" if body.payment_method in ("demo_upi", "demo_card") else "pending"
    eta_minutes = int(chef.get("prep_time_minutes") or 20) + 10

    order_res = (
        sb.table("orders")
        .insert({
            "customer_id": user.id,
            "chef_id": body.chef_id,
            "status": "placed",
            "total_amount": grand_total,
            "delivery_address": addr_line,
            "delivery_area": addr_area,
            "pincode": addr_pin,
            "address_line": addr_line,
            "address_area": addr_area,
            "address_pincode": addr_pin,
            "delivery_fee": delivery_fee,
            "tax_amount": tax_amount,
            "payment_method": body.payment_method,
            "payment_status": payment_status,
            "eta_minutes": eta_minutes,
        })
        .execute()
    )
    order = order_res.data[0]

    for oi in order_items_payload:
        oi["order_id"] = order["id"]
    sb.table("order_items").insert(order_items_payload).execute()
    sb.table("order_status_history").insert({
        "order_id": order["id"],
        "status": "placed",
        "note": "Order placed by customer",
    }).execute()

    for item in body.items:
        d = dishes_map[item.dish_id]
        old_stock = d.get("stock_count", d.get("quantity_available", 0))
        new_stock = max(0, old_stock - item.qty)
        sb.table("dishes").update({
            "stock_count": new_stock,
            "quantity_available": new_stock,
            "sold_out": new_stock <= 0,
        }).eq("id", d["id"]).execute()
        sb.table("inventory_log").insert({
            "dish_id": d["id"],
            "chef_id": body.chef_id,
            "delta": -item.qty,
            "reason": f"Order #{order['id'][:8]}",
        }).execute()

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
        .select("*, order_items(*), chefs(kitchen_name, area, pincode, profiles!chefs_profile_id_fkey(phone))")
        .eq("id", order_id)
        .eq("customer_id", user.id)
        .limit(1)
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=404, detail="Order not found.")
    history = (
        sb.table("order_status_history")
        .select("*")
        .eq("order_id", order_id)
        .order("created_at")
        .execute()
        .data
        or []
    )
    rating = sb.table("ratings").select("*").eq("order_id", order_id).limit(1).execute().data
    return {"order": res.data[0], "history": history, "rating": rating[0] if rating else None}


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
