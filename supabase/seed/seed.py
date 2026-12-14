"""
Seed script for SheKitchen:
Creates 6 chefs across 3 areas with 40 dishes, 20 customers,
and 300 synthetic orders with ratings spread over 60 days.

Usage:
  SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... python supabase/seed/seed.py
"""
import os
import random
from datetime import datetime, timedelta, timezone
from supabase import create_client, Client

SUPABASE_URL = os.environ["SUPABASE_URL"]
SUPABASE_SERVICE_ROLE_KEY = os.environ["SUPABASE_SERVICE_ROLE_KEY"]

supabase: Client = create_client(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

AREAS = [
    {"area": "Indiranagar", "pincode": "560038"},
    {"area": "Koramangala", "pincode": "560034"},
    {"area": "Jayanagar", "pincode": "560011"},
]

CHEFS_DATA = [
    {"email": "ananya.kitchen@example.com", "name": "Ananya Rao", "kitchen": "Ananya's Homely Tiffins", "area": "Indiranagar", "pincode": "560038", "fssai": "21224189000101", "bio": "Traditional South Indian home-cooked meals made fresh every morning.", "cuisines": ["South Indian", "Breakfast", "Thali"], "prep_time_minutes": 20, "price_for_two": 220, "delivery_fee": 20, "cover_url": "https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&w=800&q=80"},
    {"email": "meera.spice@example.com", "name": "Meera Nair", "kitchen": "Meera's Malabar Pot", "area": "Indiranagar", "pincode": "560038", "fssai": "21224189000102", "bio": "Authentic Kerala curries, appams, and coastal delicacies.", "cuisines": ["South Indian", "Curry"], "prep_time_minutes": 30, "price_for_two": 340, "delivery_fee": 30, "cover_url": "https://images.unsplash.com/photo-1565557623262-b51c2513a641?auto=format&fit=crop&w=800&q=80"},
    {"email": "priya.rasoi@example.com", "name": "Priya Sharma", "kitchen": "Priya's Ghar Ka Khana", "area": "Koramangala", "pincode": "560034", "fssai": "21224189000103", "bio": "North Indian comfort food, phulkas, and slow-cooked dals.", "cuisines": ["North Indian", "Thali", "Curry"], "prep_time_minutes": 25, "price_for_two": 280, "delivery_fee": 25, "cover_url": "https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=800&q=80"},
    {"email": "fatima.dastarkhwan@example.com", "name": "Fatima Begum", "kitchen": "Fatima's Dastarkhwan", "area": "Koramangala", "pincode": "560034", "fssai": "21224189000104", "bio": "Aromatic biryanis, kebabs, and Mughlai family recipes.", "cuisines": ["Biryani", "North Indian", "Snacks"], "prep_time_minutes": 35, "price_for_two": 420, "delivery_fee": 35, "cover_url": "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=800&q=80"},
    {"email": "lakshmi.bhojanam@example.com", "name": "Lakshmi Iyer", "kitchen": "Lakshmi's Sattvic Kitchen", "area": "Jayanagar", "pincode": "560011", "fssai": "21224189000105", "bio": "Pure vegetarian festival thalis, podis, and millet specials.", "cuisines": ["South Indian", "Thali", "Sweets"], "prep_time_minutes": 25, "price_for_two": 240, "delivery_fee": 0, "cover_url": "https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=800&q=80"},
    {"email": "kavita.sweet@example.com", "name": "Kavita Desai", "kitchen": "Kavita's Gujarati Rasoi", "area": "Jayanagar", "pincode": "560011", "fssai": "21224189000106", "bio": "Homestyle Gujarati snacks, theplas, undhiyu, and handmade sweets.", "cuisines": ["Snacks", "Sweets", "Thali"], "prep_time_minutes": 20, "price_for_two": 190, "delivery_fee": 20, "cover_url": "https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=800&q=80"},
]

DISH_TEMPLATES = [
    ("Mini South Indian Thali", "Rice, sambar, rasam, two poriyals, curd, and appalam.", "Thali", True, 160),
    ("Ragi Mudde & Bassaru", "Traditional millet balls served with slow-simmered greens.", "Thali", True, 140),
    ("Bisibele Bath", "Spiced lentil rice with ghee and boondi.", "Rice", True, 130),
    ("Curd Rice & Pickle", "Tempered creamy curd rice with homemade mango pickle.", "Rice", True, 100),
    ("Pesarattu Upma", "Crispy green gram dosa stuffed with ginger upma.", "Breakfast", True, 110),
    ("Filter Coffee & Kesari", "Strong brass-filter coffee paired with saffron rava kesari.", "Breakfast", True, 90),
    ("Neer Dosa & Veg Stew", "Lacy rice crepes with mild coconut vegetable stew.", "Breakfast", True, 135),
    ("Malabar Parotta & Chicken Curry", "Flaky layered parottas with pepper chicken roast.", "Curry", False, 240),
    ("Appam & Egg Roast", "Soft-centered hoppers with caramelized onion egg masala.", "Breakfast", False, 170),
    ("Fish Moilee", "Delicate coconut milk fish curry with curry leaves.", "Curry", False, 260),
    ("Avial & Red Rice", "Mixed vegetables in coconut-yogurt gravy with Matta rice.", "Thali", True, 155),
    ("Nadan Chicken Fry", "Crispy Kerala-style spiced chicken fry.", "Snacks", False, 210),
    ("Paneer Butter Masala & 3 Phulkas", "Rich tomato-cashew paneer gravy with soft whole-wheat rotis.", "Curry", True, 195),
    ("Dal Tadka & Jeera Rice", "Yellow lentils tempered with cumin and garlic, served with basmati.", "Thali", True, 150),
    ("Rajma Chawal Bowl", "Slow-cooked kidney beans in spiced gravy over steamed rice.", "Rice", True, 145),
    ("Aloo Paratha (2 pcs)", "Stuffed potato flatbreads with white butter and curd.", "Breakfast", True, 120),
    ("Palak Paneer & Roti", "Fresh spinach puree with cottage cheese cubes and 2 rotis.", "Curry", True, 185),
    ("Chole Bhature", "Spiced chickpeas with two fluffy fermented bhaturas.", "Breakfast", True, 150),
    ("Gajar Ka Halwa", "Slow-simmered winter carrot pudding with nuts.", "Sweets", True, 110),
    ("Hyderabadi Chicken Dum Biryani", "Saffron-infused basmati layered with marinated chicken.", "Biryani", False, 270),
    ("Mutton Haleem Bowl", "Slow-pounded wheat, lentils, and tender mutton.", "Curry", False, 290),
    ("Veg Subz Dum Biryani", "Fragrant vegetable biryani with mirchi ka salan and raita.", "Biryani", True, 190),
    ("Chicken Seekh Kebab (4 pcs)", "Char-grilled minced chicken skewers with mint chutney.", "Snacks", False, 220),
    ("Shahi Tukda", "Crispy bread pudding soaked in saffron rabri.", "Sweets", True, 125),
    ("Egg Biryani", "Spiced basmati rice with masala boiled eggs.", "Biryani", False, 180),
    ("Festive Banana Leaf Thali", "12-item traditional vegetarian feast.", "Thali", True, 250),
    ("Millet Pongal & Vada", "Foxtail millet pongal with crispy medu vada.", "Breakfast", True, 120),
    ("Lemon Rice & Fryums", "Tangy turmeric rice with roasted peanuts.", "Rice", True, 105),
    ("Puliogare", "Tamarind-spiced temple-style rice.", "Rice", True, 115),
    ("Mysore Pak (200g)", "Melt-in-mouth ghee besan fudge.", "Sweets", True, 160),
    ("Rava Idli & Chutney", "Steamed semolina cakes with coconut chutney.", "Breakfast", True, 95),
    ("Methi Thepla (4 pcs)", "Fenugreek-spiced flatbreads with chundo pickle.", "Breakfast", True, 115),
    ("Khandvi & Dhokla Platter", "Steamed gram flour rolls and spongy khaman.", "Snacks", True, 130),
    ("Undhiyu & Puri", "Classic winter mixed vegetable casserole with 4 puris.", "Thali", True, 210),
    ("Dal Dhokli", "Whole-wheat pasta simmered in sweet-tangy toor dal.", "Thali", True, 140),
    ("Mohanthal (200g)", "Rich saffron-infused besan burfi.", "Sweets", True, 175),
    ("Moong Dal Khichdi", "Comforting spiced lentil-rice porridge with ghee.", "Rice", True, 125),
    ("Sabudana Khichdi", "Sago pearls tossed with roasted peanuts and curry leaves.", "Snacks", True, 110),
    ("Puran Poli (2 pcs)", "Sweet lentil-stuffed flatbreads with ghee.", "Sweets", True, 130),
    ("Masala Chaas & Khakhra", "Spiced buttermilk with crispy roasted wheat crackers.", "Snacks", True, 80),
]


def get_or_create_user(email: str, password: str, metadata: dict) -> str:
    try:
        res = supabase.auth.admin.create_user({
            "email": email,
            "password": password,
            "email_confirm": True,
            "user_metadata": metadata,
        })
        return res.user.id
    except Exception:
        users = supabase.auth.admin.list_users()
        for u in users:
            if u.email == email:
                return u.id
        raise


def main():
    print("Seeding SheKitchen...")
    random.seed(42)

    # 1. Create 6 chefs
    chef_records = []
    for c in CHEFS_DATA:
        uid = get_or_create_user(
            c["email"],
            "ChefPass123!",
            {
                "role": "chef",
                "full_name": c["name"],
                "phone": "9876543210",
                "area": c["area"],
                "pincode": c["pincode"],
            },
        )
        existing = supabase.table("chefs").select("*").eq("profile_id", uid).execute()
        if existing.data:
            chef_records.append(existing.data[0])
        else:
            inserted = supabase.table("chefs").insert({
                "profile_id": uid,
                "kitchen_name": c["kitchen"],
                "bio": c["bio"],
                "fssai_number": c["fssai"],
                "status": "approved",
                "area": c["area"],
                "pincode": c["pincode"],
                "cuisines": c["cuisines"],
                "prep_time_minutes": c["prep_time_minutes"],
                "price_for_two": c["price_for_two"],
                "delivery_fee": c["delivery_fee"],
                "cover_url": c["cover_url"],
            }).execute()
            chef_records.append(inserted.data[0])

    print(f"Created/verified {len(chef_records)} chefs.")

    # 2. Create 40 dishes distributed across the 6 chefs
    dish_records = []
    existing_dishes = supabase.table("dishes").select("*").execute()
    if len(existing_dishes.data) >= 40:
        dish_records = existing_dishes.data
    else:
        for idx, (name, desc, cat, is_veg, price) in enumerate(DISH_TEMPLATES):
            chef = chef_records[idx % len(chef_records)]
            inserted = supabase.table("dishes").insert({
                "chef_id": chef["id"],
                "name": name,
                "description": desc,
                "category": cat,
                "is_veg": is_veg,
                "price": price,
                "quantity_available": random.randint(10, 30),
                "is_available": True,
                "photo_url": "",
            }).execute()
            dish_records.append(inserted.data[0])
    print(f"Created/verified {len(dish_records)} dishes.")

    # 3. Create 20 customers
    customer_ids = []
    for i in range(1, 21):
        area_info = AREAS[i % len(AREAS)]
        uid = get_or_create_user(
            f"customer{i}@example.com",
            "CustPass123!",
            {
                "role": "customer",
                "full_name": f"Customer {i}",
                "phone": f"98000000{i:02d}",
                "area": area_info["area"],
                "pincode": area_info["pincode"],
            },
        )
        customer_ids.append((uid, area_info))
    print(f"Created/verified {len(customer_ids)} customers.")

    # 4. Create 300 synthetic orders with ratings spread over 60 days
    existing_orders = supabase.table("orders").select("id", count="exact").execute()
    if (existing_orders.count or 0) >= 300:
        print("300+ orders already exist. Skipping order seeding.")
        return

    now = datetime.now(timezone.utc)
    dishes_by_chef = {}
    for d in dish_records:
        dishes_by_chef.setdefault(d["chef_id"], []).append(d)

    for i in range(300):
        cust_id, area_info = random.choice(customer_ids)
        chef = random.choice(chef_records)
        chef_dishes = dishes_by_chef[chef["id"]]
        chosen_dishes = random.sample(chef_dishes, k=min(len(chef_dishes), random.randint(1, 3)))

        days_ago = random.randint(0, 59)
        placed_at = (now - timedelta(days=days_ago, hours=random.randint(0, 23))).isoformat()

        total = sum(float(d["price"]) for d in chosen_dishes)
        order_res = supabase.table("orders").insert({
            "customer_id": cust_id,
            "chef_id": chef["id"],
            "status": "delivered",
            "total_amount": total,
            "delivery_address": f"Flat {random.randint(101, 405)}, {area_info['area']}",
            "delivery_area": area_info["area"],
            "pincode": area_info["pincode"],
            "placed_at": placed_at,
            "updated_at": placed_at,
        }).execute()
        order_id = order_res.data[0]["id"]

        for d in chosen_dishes:
            supabase.table("order_items").insert({
                "order_id": order_id,
                "dish_id": d["id"],
                "dish_name_snapshot": d["name"],
                "price_snapshot": d["price"],
                "qty": 1,
            }).execute()

        # Rate the primary dish of the order
        primary_dish = chosen_dishes[0]
        stars = random.choices([3, 4, 5], weights=[15, 35, 50])[0]
        supabase.table("ratings").insert({
            "order_id": order_id,
            "customer_id": cust_id,
            "chef_id": chef["id"],
            "dish_id": primary_dish["id"],
            "stars": stars,
            "review": f"Delicious {primary_dish['name']}! Fresh and homely.",
        }).execute()

    print("Seeded 300 orders and ratings across 60 days.")


if __name__ == "__main__":
    main()
