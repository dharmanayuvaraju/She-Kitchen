"""
RLS Verification Script for SheKitchen.
Tests Row Level Security policies using two distinct customers, two distinct chefs, and an admin.

Usage:
  SUPABASE_URL=... SUPABASE_ANON_KEY=... SUPABASE_SERVICE_ROLE_KEY=... pytest supabase/tests/test_rls.py
"""
import os
import pytest
from supabase import create_client

SUPABASE_URL = os.environ.get("SUPABASE_URL", "")
SUPABASE_ANON_KEY = os.environ.get("SUPABASE_ANON_KEY", "")
SUPABASE_SERVICE_ROLE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")

pytestmark = pytest.mark.skipif(
    not (SUPABASE_URL and SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY),
    reason="Supabase credentials not set in environment",
)


def sign_in(email: str, password: str):
    client = create_client(SUPABASE_URL, SUPABASE_ANON_KEY)
    client.auth.sign_in_with_password({"email": email, "password": password})
    return client


def test_customer_cannot_read_other_customer_orders():
    c1 = sign_in("customer1@example.com", "CustPass123!")
    c2 = sign_in("customer2@example.com", "CustPass123!")

    c1_uid = c1.auth.get_user().user.id
    c2_orders = c2.table("orders").select("id, customer_id").execute().data

    for order in c2_orders:
        assert order["customer_id"] != c1_uid
        # Attempt to read c2's order as c1
        res = c1.table("orders").select("*").eq("id", order["id"]).execute()
        assert res.data == [], "Customer 1 must not see Customer 2's order"


def test_chef_sees_only_own_orders_and_dishes():
    chef1 = sign_in("ananya.kitchen@example.com", "ChefPass123!")
    chef2 = sign_in("meera.spice@example.com", "ChefPass123!")

    c1_uid = chef1.auth.get_user().user.id
    c1_chef = chef1.table("chefs").select("id").eq("profile_id", c1_uid).single().execute().data
    c2_uid = chef2.auth.get_user().user.id
    c2_chef = chef2.table("chefs").select("id").eq("profile_id", c2_uid).single().execute().data

    # Chef 1 should not see Chef 2's orders
    c1_orders = chef1.table("orders").select("chef_id").execute().data
    assert all(o["chef_id"] == c1_chef["id"] for o in c1_orders)

    # Chef 1 should not be able to update Chef 2's dish
    c2_dishes = chef2.table("dishes").select("id").limit(1).execute().data
    if c2_dishes:
        res = chef1.table("dishes").update({"price": 1}).eq("id", c2_dishes[0]["id"]).execute()
        assert res.data == [], "Chef 1 must not update Chef 2's dish"


def test_customer_cannot_see_unapproved_chefs():
    admin = create_client(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
    c1 = sign_in("customer1@example.com", "CustPass123!")

    # Create a pending chef via admin
    pending_chefs = admin.table("chefs").select("id").eq("status", "pending").execute().data
    visible_to_c1 = c1.table("chefs").select("id, status").execute().data
    assert all(ch["status"] == "approved" for ch in visible_to_c1)
    for pc in pending_chefs:
        assert all(ch["id"] != pc["id"] for ch in visible_to_c1)
