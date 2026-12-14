from collections import Counter
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from app.auth import CurrentUser, require_roles
from app.db import get_supabase_admin
from app.recommender import get_recommender_cache, recompute_recommender

router = APIRouter(prefix="/api/admin", tags=["admin"])


class ChefDecisionIn(BaseModel):
    status: str = Field(..., pattern="^(approved|rejected)$")
    rejection_reason: str = ""


class UserDisableIn(BaseModel):
    is_disabled: bool


class ReviewModerateIn(BaseModel):
    is_hidden: bool


@router.get("/verifications")
def list_verification_queue(user: CurrentUser = Depends(require_roles("admin"))):
    sb = get_supabase_admin()
    chefs = (
        sb.table("chefs")
        .select("*, profiles!chefs_profile_id_fkey(full_name, phone)")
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


@router.patch("/verifications/{chef_id}")
def decide_chef_verification(
    chef_id: str,
    body: ChefDecisionIn,
    user: CurrentUser = Depends(require_roles("admin")),
):
    if body.status == "rejected" and not body.rejection_reason.strip():
        raise HTTPException(status_code=400, detail="Please provide a rejection reason.")
    sb = get_supabase_admin()
    if body.status == "approved":
        chef_row = sb.table("chefs").select("id, cover_url").eq("id", chef_id).limit(1).execute()
        if not chef_row.data:
            raise HTTPException(status_code=404, detail="Chef not found.")
        if not (chef_row.data[0].get("cover_url") or "").strip():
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
    if not res.data:
        raise HTTPException(status_code=404, detail="Chef not found.")
    return {"chef": res.data[0]}


@router.get("/users")
def list_users(user: CurrentUser = Depends(require_roles("admin"))):
    sb = get_supabase_admin()
    users = sb.table("profiles").select("*").order("created_at", desc=True).execute().data or []
    return {"users": users}


@router.patch("/users/{user_id}/disable")
def toggle_user_disabled(
    user_id: str,
    body: UserDisableIn,
    user: CurrentUser = Depends(require_roles("admin")),
):
    if user_id == user.id:
        raise HTTPException(status_code=400, detail="You cannot disable your own admin account.")
    sb = get_supabase_admin()
    res = sb.table("profiles").update({"is_disabled": body.is_disabled}).eq("id", user_id).execute()
    if not res.data:
        raise HTTPException(status_code=404, detail="User not found.")
    return {"user": res.data[0]}


@router.post("/users/{user_id}/force-reverify")
def force_user_reverify(
    user_id: str,
    user: CurrentUser = Depends(require_roles("admin")),
):
    sb = get_supabase_admin()
    try:
        sb.auth.admin.update_user_by_id(
            user_id,
            {"email_confirm": False, "phone_confirm": False},
        )
    except Exception:
        pass
    res = (
        sb.table("profiles")
        .update({"email_verified": False, "phone_verified": False})
        .eq("id", user_id)
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=404, detail="User not found.")
    return {"user": res.data[0]}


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
    return {"review": res.data[0]}


@router.get("/dashboard")
def admin_dashboard(user: CurrentUser = Depends(require_roles("admin"))):
    sb = get_supabase_admin()
    orders = sb.table("orders").select("id, chef_id, status, total_amount, placed_at").execute().data or []
    order_items = sb.table("order_items").select("dish_id, dish_name_snapshot, qty").execute().data or []
    chefs = sb.table("chefs").select("id, kitchen_name, status, rating_avg").execute().data or []

    pending_verifications = sum(1 for c in chefs if c["status"] == "pending")
    valid_orders = [o for o in orders if o["status"] not in ("cancelled", "rejected")]
    total_revenue = round(sum(float(o["total_amount"]) for o in valid_orders), 2)

    # Orders per day (last 14 days)
    day_counts: Counter = Counter()
    for o in orders:
        day = o["placed_at"][:10]
        day_counts[day] += 1
    orders_per_day = [{"date": d, "count": c} for d, c in sorted(day_counts.items())[-14:]]

    # Top 5 chefs by order count
    chef_map = {c["id"]: c["kitchen_name"] for c in chefs}
    chef_counts: Counter = Counter(o["chef_id"] for o in valid_orders)
    top_chefs = [
        {"chef_id": cid, "kitchen_name": chef_map.get(cid, "Unknown"), "orders": cnt}
        for cid, cnt in chef_counts.most_common(5)
    ]

    # Top 5 dishes by qty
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
    return {
        "cf_precision_at_5": rec_cache.cf_precision_at_5,
        "baseline_precision_at_5": rec_cache.baseline_precision_at_5,
        "beats_baseline": rec_cache.beats_baseline,
        "eval_summary": rec_cache.eval_summary,
    }
