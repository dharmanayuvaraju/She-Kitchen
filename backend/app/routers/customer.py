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


PUBLIC_CHEF_COLS = (
    "id, kitchen_name, bio, area, pincode, rating_avg, rating_count, "
    "cover_url, avatar_url, cuisines, is_open, delivery_fee, min_order, prep_time_minutes, price_for_two, status"
)


@router.get("/restaurants")
def list_restaurants(
    pincode: str = Query(default=""),
    area: str = Query(default=""),
    search: str = Query(default=""),
    cuisine: str = Query(default=""),
):
    sb = get_supabase_admin()
    chefs = sb.table("chefs").select(PUBLIC_CHEF_COLS).eq("status", "approved").execute().data or []
    dishes = (
        sb.table("dishes")
        .select("chef_id, name, category")
        .eq("is_available", True)
        .eq("is_archived", False)
        .execute()
        .data
        or []
    )
    dishes_by_chef: dict[str, list[dict]] = {}
    for d in dishes:
        dishes_by_chef.setdefault(d["chef_id"], []).append(d)

    q_search = search.strip().lower()
    q_cuisine = cuisine.strip().lower()
    filtered = []
    for c in chefs:
        chef_dishes = dishes_by_chef.get(c["id"], [])
        if q_search:
            in_kitchen = (
                q_search in c["kitchen_name"].lower()
                or q_search in (c.get("area") or "").lower()
                or any(q_search in x.lower() for x in (c.get("cuisines") or []))
            )
            in_dishes = any(q_search in (d.get("name") or "").lower() for d in chef_dishes)
            if not (in_kitchen or in_dishes):
                continue
        if q_cuisine:
            cuisines = [x.lower() for x in (c.get("cuisines") or [])]
            dish_cats = [(d.get("category") or "").lower() for d in chef_dishes]
            if q_cuisine not in cuisines and q_cuisine not in dish_cats:
                continue
        filtered.append(c)

    target_pin = pincode
    target_area = area.lower()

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
):
    sb = get_supabase_admin()
    chef_res = sb.table("chefs").select(PUBLIC_CHEF_COLS).eq("id", chef_id).eq("status", "approved").limit(1).execute()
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
        .eq("is_archived", False)
        .execute()
        .data
        or []
    )

    # Attach per-dish ratings and reviews + recent kitchen reviews
    ratings_rows = (
        sb.table("ratings")
        .select("id, dish_id, stars, review, created_at, dishes(name), profiles!ratings_customer_id_fkey(full_name)")
        .eq("chef_id", chef_id)
        .eq("is_hidden", False)
        .order("created_at", desc=True)
        .execute()
        .data
        or []
    )
    reviews_by_dish: dict[str, list[dict]] = {}
    kitchen_reviews: list[dict] = []
    for r in ratings_rows:
        rev_item = {
            "id": r["id"],
            "stars": r["stars"],
            "review": r.get("review") or "",
            "created_at": r["created_at"],
            "dish_name": (r.get("dishes") or {}).get("name") or "",
            "customer_name": (r.get("profiles") or {}).get("full_name") or "Customer",
        }
        reviews_by_dish.setdefault(r["dish_id"], []).append(rev_item)
        if len(kitchen_reviews) < 10:
            kitchen_reviews.append(rev_item)

    for d in dishes:
        d_revs = reviews_by_dish.get(d["id"], [])
        d["reviews"] = d_revs
        d["rating_count"] = len(d_revs)
        d["rating_avg"] = round(sum(r["stars"] for r in d_revs) / len(d_revs), 1) if d_revs else 0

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

    return {"restaurant": chef, "categories": grouped, "reviews": kitchen_reviews}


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
    q: str = Query(default=""),
    area: str = Query(default=""),
    pincode: str = Query(default=""),
    category: str = Query(default=""),
    is_veg: bool | None = Query(default=None),
):
    sb = get_supabase_admin()
    query = (
        sb.table("dishes")
        .select("*, chefs!inner(id, kitchen_name, area, pincode, rating_avg, rating_count, status)")
        .eq("is_available", True)
        .eq("is_archived", False)
        .eq("sold_out", False)
        .eq("chefs.status", "approved")
    )
    if category:
        query = query.eq("category", category)
    if is_veg is not None:
        query = query.eq("is_veg", is_veg)

    dishes = query.execute().data or []
    q_lower = q.strip().lower()
    if q_lower:
        dishes = [
            d for d in dishes
            if q_lower in (d.get("name") or "").lower()
            or q_lower in ((d.get("chefs") or {}).get("kitchen_name") or "").lower()
            or q_lower in ((d.get("chefs") or {}).get("area") or "").lower()
        ]
    target_pincode = pincode
    target_area = area.lower()

    def sort_key(d: dict):
        chef = d.get("chefs") or {}
        same_pin = 0 if target_pincode and chef.get("pincode") == target_pincode else 1
        same_area = 0 if target_area and (chef.get("area") or "").lower() == target_area else 1
        return (same_pin, same_area, -float(chef.get("rating_avg") or 0))

    dishes.sort(key=sort_key)
    return {"dishes": dishes}


@router.get("/dishes/{dish_id}")
def get_dish_detail(dish_id: str):
    sb = get_supabase_admin()
    res = (
        sb.table("dishes")
        .select("*, chefs!inner(id, kitchen_name, bio, area, pincode, rating_avg, rating_count, delivery_fee, status)")
        .eq("id", dish_id)
        .eq("is_archived", False)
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
            .eq("is_archived", False)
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

    try:
        rpc_res = sb.rpc(
            "place_order_atomic",
            {
                "p_customer_id": user.id,
                "p_chef_id": body.chef_id,
                "p_items": [{"dish_id": i.dish_id, "qty": i.qty} for i in body.items],
                "p_address_line": addr_line,
                "p_address_area": addr_area,
                "p_address_pincode": addr_pin,
                "p_payment_method": body.payment_method,
            },
        ).execute()
        return {"order": rpc_res.data}
    except Exception as exc:
        raw = str(exc)
        error_map = {
            "not currently accepting orders": "This kitchen is not currently accepting orders.",
            "currently closed": "This kitchen is currently closed.",
            "sold out or unavailable": "One or more dishes in your cart are sold out or unavailable.",
            "Only ": "One or more dishes do not have enough stock left.",
            "Minimum order amount": "Your order does not meet this kitchen's minimum order amount.",
            "quantity must be between": "Each dish quantity must be between 1 and 20.",
            "Invalid payment method": "Please select a valid payment method.",
            "not eligible to place orders": "Your account is not eligible to place orders.",
            "at least one item": "Your cart must contain at least one item.",
        }
        for phrase, clean_msg in error_map.items():
            if phrase in raw:
                raise HTTPException(status_code=400, detail=clean_msg)
        raise HTTPException(status_code=500, detail="Could not place order. Please try again.")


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
    ratings = sb.table("ratings").select("*").eq("order_id", order_id).execute().data or []
    return {"order": res.data[0], "history": history, "ratings": ratings}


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

    oi_check = (
        sb.table("order_items")
        .select("id")
        .eq("order_id", body.order_id)
        .eq("dish_id", body.dish_id)
        .limit(1)
        .execute()
    )
    if not oi_check.data:
        raise HTTPException(status_code=400, detail="This dish is not part of the specified order.")
    existing = (
        sb.table("ratings")
        .select("id")
        .eq("order_id", body.order_id)
        .eq("dish_id", body.dish_id)
        .limit(1)
        .execute()
    )
    if existing.data:
        raise HTTPException(status_code=400, detail="You have already rated this dish.")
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
