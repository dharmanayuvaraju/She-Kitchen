"""
Seed script for SheKitchen:
Upserts 6 chefs across 3 areas with matching cuisines, realistic ETA/fees,
menu categories (3+ per kitchen), 40 cuisine-matched dishes, 20 customers,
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
    {
        "email": "ananya.kitchen@example.com",
        "name": "Ananya Rao",
        "kitchen": "Ananya's Homely Tiffins",
        "area": "Indiranagar",
        "pincode": "560038",
        "fssai": "21224189000101",
        "bio": "Traditional Karnataka & South Indian home-cooked meals made fresh every morning.",
        "cuisines": ["South Indian", "Breakfast", "Thali"],
        "prep_time_minutes": 20,
        "price_for_two": 220,
        "delivery_fee": 20,
        "cover_url": "https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&w=800&q=80",
        "dishes": [
            ("Mini South Indian Thali", "Rice, sambar, rasam, two poriyals, curd, and appalam.", "Meals", True, 160, "https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=800&q=80"),
            ("Ragi Mudde & Bassaru", "Traditional millet balls served with slow-simmered greens.", "Meals", True, 140, "https://images.unsplash.com/photo-1596797038530-2c107229654b?auto=format&fit=crop&w=800&q=80"),
            ("Bisibele Bath", "Spiced lentil rice with ghee and boondi.", "Rice", True, 130, "https://images.unsplash.com/photo-1517244683847-7456b63c5969?auto=format&fit=crop&w=800&q=80"),
            ("Curd Rice & Pickle", "Tempered creamy curd rice with homemade mango pickle.", "Rice", True, 100, "https://images.unsplash.com/photo-1645177628172-a94c1f96e6db?auto=format&fit=crop&w=800&q=80"),
            ("Pesarattu Upma", "Crispy green gram dosa stuffed with ginger upma.", "Breakfast", True, 110, "https://images.unsplash.com/photo-1668236543090-82eba5ee5976?auto=format&fit=crop&w=800&q=80"),
            ("Filter Coffee & Kesari", "Strong brass-filter coffee paired with saffron rava kesari.", "Sweets", True, 90, "https://images.unsplash.com/photo-1610192244261-3f33de3f55e4?auto=format&fit=crop&w=800&q=80"),
        ],
    },
    {
        "email": "meera.spice@example.com",
        "name": "Meera Nair",
        "kitchen": "Meera's Malabar Pot",
        "area": "Indiranagar",
        "pincode": "560038",
        "fssai": "21224189000102",
        "bio": "Authentic Kerala curries, appams, and coastal delicacies.",
        "cuisines": ["Kerala", "South Indian", "Curry"],
        "prep_time_minutes": 30,
        "price_for_two": 340,
        "delivery_fee": 30,
        "cover_url": "https://images.unsplash.com/photo-1565557623262-b51c2513a641?auto=format&fit=crop&w=800&q=80",
        "dishes": [
            ("Neer Dosa & Veg Stew", "Lacy rice crepes with mild coconut vegetable stew.", "Breakfast", True, 135, "https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&w=800&q=80"),
            ("Appam & Egg Roast", "Soft-centered hoppers with caramelized onion egg masala.", "Breakfast", False, 170, "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=800&q=80"),
            ("Malabar Parotta & Chicken Curry", "Flaky layered parottas with pepper chicken roast.", "Curries", False, 240, "https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=800&q=80"),
            ("Fish Moilee", "Delicate coconut milk fish curry with curry leaves.", "Curries", False, 260, "https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?auto=format&fit=crop&w=800&q=80"),
            ("Avial & Red Rice", "Mixed vegetables in coconut-yogurt gravy with Matta rice.", "Meals", True, 155, "https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=800&q=80"),
            ("Nadan Chicken Fry", "Crispy Kerala-style spiced chicken fry.", "Snacks", False, 210, "https://images.unsplash.com/photo-1610057099443-fde8c4d50f91?auto=format&fit=crop&w=800&q=80"),
        ],
    },
    {
        "email": "priya.rasoi@example.com",
        "name": "Priya Sharma",
        "kitchen": "Priya's Ghar Ka Khana",
        "area": "Koramangala",
        "pincode": "560034",
        "fssai": "21224189000103",
        "bio": "North Indian comfort food, phulkas, and slow-cooked dals.",
        "cuisines": ["North Indian", "Thali", "Curry"],
        "prep_time_minutes": 25,
        "price_for_two": 280,
        "delivery_fee": 25,
        "cover_url": "https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=800&q=80",
        "dishes": [
            ("Paneer Butter Masala & 3 Phulkas", "Rich tomato-cashew paneer gravy with soft whole-wheat rotis.", "Curries", True, 195, "https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=800&q=80"),
            ("Dal Tadka & Jeera Rice", "Yellow lentils tempered with cumin and garlic, served with basmati.", "Meals", True, 150, "https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=800&q=80"),
            ("Rajma Chawal Bowl", "Slow-cooked kidney beans in spiced gravy over steamed rice.", "Meals", True, 145, "https://images.unsplash.com/photo-1606491956689-2ea866880c84?auto=format&fit=crop&w=800&q=80"),
            ("Aloo Paratha (2 pcs)", "Stuffed potato flatbreads with white butter and curd.", "Breakfast", True, 120, "https://images.unsplash.com/photo-1626074353765-517a681e40be?auto=format&fit=crop&w=800&q=80"),
            ("Palak Paneer & Roti", "Fresh spinach puree with cottage cheese cubes and 2 rotis.", "Curries", True, 185, "https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=800&q=80"),
            ("Chole Bhature", "Spiced chickpeas with two fluffy fermented bhaturas.", "Breakfast", True, 150, "https://images.unsplash.com/photo-1626132647523-66f5bf380027?auto=format&fit=crop&w=800&q=80"),
            ("Gajar Ka Halwa", "Slow-simmered winter carrot pudding with nuts.", "Sweets", True, 110, "https://images.unsplash.com/photo-1589119908995-c6837fa14848?auto=format&fit=crop&w=800&q=80"),
        ],
    },
    {
        "email": "fatima.dastarkhwan@example.com",
        "name": "Fatima Begum",
        "kitchen": "Fatima's Dastarkhwan",
        "area": "Koramangala",
        "pincode": "560034",
        "fssai": "21224189000104",
        "bio": "Aromatic biryanis, kebabs, and Mughlai family recipes.",
        "cuisines": ["Biryani", "Mughlai", "Snacks"],
        "prep_time_minutes": 40,
        "price_for_two": 440,
        "delivery_fee": 40,
        "cover_url": "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=800&q=80",
        "dishes": [
            ("Hyderabadi Chicken Dum Biryani", "Saffron-infused basmati layered with marinated chicken.", "Biryani", False, 270, "https://images.unsplash.com/photo-1631515243349-e0cb75fb8d3a?auto=format&fit=crop&w=800&q=80"),
            ("Mutton Haleem Bowl", "Slow-pounded wheat, lentils, and tender mutton.", "Curries", False, 290, "https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=800&q=80"),
            ("Veg Subz Dum Biryani", "Fragrant vegetable biryani with mirchi ka salan and raita.", "Biryani", True, 190, "https://images.unsplash.com/photo-1589302168068-964664d93dc0?auto=format&fit=crop&w=800&q=80"),
            ("Egg Biryani", "Spiced basmati rice with masala boiled eggs.", "Biryani", False, 180, "https://images.unsplash.com/photo-1633945274405-b6c8069047b0?auto=format&fit=crop&w=800&q=80"),
            ("Chicken Seekh Kebab (4 pcs)", "Char-grilled minced chicken skewers with mint chutney.", "Snacks", False, 220, "https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?auto=format&fit=crop&w=800&q=80"),
            ("Shahi Tukda", "Crispy bread pudding soaked in saffron rabri.", "Sweets", True, 125, "https://images.unsplash.com/photo-1601050690117-94f5f6fa8bd7?auto=format&fit=crop&w=800&q=80"),
        ],
    },
    {
        "email": "lakshmi.bhojanam@example.com",
        "name": "Lakshmi Iyer",
        "kitchen": "Lakshmi's Sattvic Kitchen",
        "area": "Jayanagar",
        "pincode": "560011",
        "fssai": "21224189000105",
        "bio": "Pure vegetarian festival thalis, podis, and millet specials.",
        "cuisines": ["South Indian", "Thali", "Sweets"],
        "prep_time_minutes": 25,
        "price_for_two": 240,
        "delivery_fee": 0,
        "cover_url": "https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=800&q=80",
        "dishes": [
            ("Festive Banana Leaf Thali", "12-item traditional vegetarian feast.", "Meals", True, 250, "https://images.unsplash.com/photo-1567620905732-2d1ec7ab7445?auto=format&fit=crop&w=800&q=80"),
            ("Millet Pongal & Vada", "Foxtail millet pongal with crispy medu vada.", "Breakfast", True, 120, "https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&w=800&q=80"),
            ("Rava Idli & Chutney", "Steamed semolina cakes with coconut chutney.", "Breakfast", True, 95, "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=800&q=80"),
            ("Lemon Rice & Fryums", "Tangy turmeric rice with roasted peanuts.", "Rice", True, 105, "https://images.unsplash.com/photo-1596797038530-2c107229654b?auto=format&fit=crop&w=800&q=80"),
            ("Puliogare", "Tamarind-spiced temple-style rice.", "Rice", True, 115, "https://images.unsplash.com/photo-1517244683847-7456b63c5969?auto=format&fit=crop&w=800&q=80"),
            ("Mysore Pak (200g)", "Melt-in-mouth ghee besan fudge.", "Sweets", True, 160, "https://images.unsplash.com/photo-1589119908995-c6837fa14848?auto=format&fit=crop&w=800&q=80"),
        ],
    },
    {
        "email": "kavita.sweet@example.com",
        "name": "Kavita Desai",
        "kitchen": "Kavita's Gujarati Rasoi",
        "area": "Jayanagar",
        "pincode": "560011",
        "fssai": "21224189000106",
        "bio": "Homestyle Gujarati snacks, theplas, undhiyu, and handmade sweets.",
        "cuisines": ["Gujarati", "Snacks", "Sweets", "Thali"],
        "prep_time_minutes": 20,
        "price_for_two": 190,
        "delivery_fee": 15,
        "cover_url": "https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=800&q=80",
        "dishes": [
            ("Methi Thepla (4 pcs)", "Fenugreek-spiced flatbreads with chundo pickle.", "Breakfast", True, 115, "https://images.unsplash.com/photo-1626074353765-517a681e40be?auto=format&fit=crop&w=800&q=80"),
            ("Khandvi & Dhokla Platter", "Steamed gram flour rolls and spongy khaman.", "Snacks", True, 130, "https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=800&q=80"),
            ("Sabudana Khichdi", "Sago pearls tossed with roasted peanuts and curry leaves.", "Snacks", True, 110, "https://images.unsplash.com/photo-1606491956689-2ea866880c84?auto=format&fit=crop&w=800&q=80"),
            ("Masala Chaas & Khakhra", "Spiced buttermilk with crispy roasted wheat crackers.", "Snacks", True, 80, "https://images.unsplash.com/photo-1626132647523-66f5bf380027?auto=format&fit=crop&w=800&q=80"),
            ("Undhiyu & Puri", "Classic winter mixed vegetable casserole with 4 puris.", "Meals", True, 210, "https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=800&q=80"),
            ("Dal Dhokli", "Whole-wheat pasta simmered in sweet-tangy toor dal.", "Meals", True, 140, "https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=800&q=80"),
            ("Moong Dal Khichdi", "Comforting spiced lentil-rice porridge with ghee.", "Meals", True, 125, "https://images.unsplash.com/photo-1596797038530-2c107229654b?auto=format&fit=crop&w=800&q=80"),
            ("Mohanthal (200g)", "Rich saffron-infused besan burfi.", "Sweets", True, 175, "https://images.unsplash.com/photo-1589119908995-c6837fa14848?auto=format&fit=crop&w=800&q=80"),
            ("Puran Poli (2 pcs)", "Sweet lentil-stuffed flatbreads with ghee.", "Sweets", True, 130, "https://images.unsplash.com/photo-1601050690117-94f5f6fa8bd7?auto=format&fit=crop&w=800&q=80"),
        ],
    },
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

    # Keep A3y (owner's test kitchen): ensure it is approved and has a cover + 4 sample dishes in 2 categories
    a3y_rows = supabase.table("chefs").select("*").ilike("kitchen_name", "a3y").execute().data or []
    if a3y_rows:
        a3y = a3y_rows[0]
        if not (a3y.get("cover_url") or "").strip():
            supabase.table("chefs").update({
                "cover_url": "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=800&q=80",
            }).eq("id", a3y["id"]).execute()
        a3y_dishes = supabase.table("dishes").select("id, name").eq("chef_id", a3y["id"]).eq("is_archived", False).execute().data or []
        if len(a3y_dishes) < 4:
            a3y_cats = supabase.table("menu_categories").select("*").eq("chef_id", a3y["id"]).execute().data or []
            a3y_cat_map = {cat["name"]: cat["id"] for cat in a3y_cats}
            for idx, cname in enumerate(["Biriyani", "Snacks"]):
                if cname not in a3y_cat_map:
                    c_res = supabase.table("menu_categories").insert({
                        "chef_id": a3y["id"], "name": cname, "sort_order": idx
                    }).execute()
                    a3y_cat_map[cname] = c_res.data[0]["id"]
            existing_names = {d["name"] for d in a3y_dishes}
            sample_a3y = [
                ("Chicken Biriyani", "Aromatic spiced chicken biriyani.", "Biriyani", False, 220, "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=800&q=80"),
                ("Mutton Dum Biriyani", "Slow-cooked mutton dum biriyani.", "Biriyani", False, 280, "https://images.unsplash.com/photo-1589302168068-964664d93dc0?auto=format&fit=crop&w=800&q=80"),
                ("Chicken 65 Starter", "Crispy spiced South Indian chicken starter.", "Snacks", False, 160, "https://images.unsplash.com/photo-1610057099443-fde8c4d50f91?auto=format&fit=crop&w=800&q=80"),
                ("Masala Egg Roast", "Caramelized onion and pepper egg roast.", "Snacks", False, 130, "https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?auto=format&fit=crop&w=800&q=80"),
            ]
            for name, desc, cname, is_veg, price, photo_url in sample_a3y:
                if name not in existing_names:
                    supabase.table("dishes").insert({
                        "chef_id": a3y["id"],
                        "name": name,
                        "description": desc,
                        "category": cname,
                        "category_id": a3y_cat_map[cname],
                        "is_veg": is_veg,
                        "price": price,
                        "quantity_available": 15,
                        "stock_count": 15,
                        "sold_out": False,
                        "is_available": True,
                        "is_archived": False,
                        "photo_url": photo_url,
                    }).execute()

    # 1. Upsert 6 chefs with cuisine-matched dishes and 3+ categories each
    chef_records = []
    all_dish_records = []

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
        chef_payload = {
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
            "is_open": True,
        }
        existing = supabase.table("chefs").select("*").eq("profile_id", uid).execute()
        if existing.data:
            chef_id = existing.data[0]["id"]
            updated = supabase.table("chefs").update(chef_payload).eq("id", chef_id).execute()
            chef_row = updated.data[0]
        else:
            inserted = supabase.table("chefs").insert(chef_payload).execute()
            chef_row = inserted.data[0]
        chef_records.append(chef_row)

        # Upsert menu_categories for this kitchen
        cat_names = sorted({d[2] for d in c["dishes"]})
        existing_cats = supabase.table("menu_categories").select("*").eq("chef_id", chef_row["id"]).execute().data or []
        cat_by_name = {cat["name"]: cat["id"] for cat in existing_cats}
        for idx, cname in enumerate(cat_names):
            if cname not in cat_by_name:
                cat_res = supabase.table("menu_categories").insert({
                    "chef_id": chef_row["id"],
                    "name": cname,
                    "sort_order": idx,
                }).execute()
                cat_by_name[cname] = cat_res.data[0]["id"]

        # Upsert cuisine-matched dishes for this kitchen
        existing_dishes = supabase.table("dishes").select("*").eq("chef_id", chef_row["id"]).execute().data or []
        dish_by_name = {d["name"]: d for d in existing_dishes}
        for name, desc, cat_name, is_veg, price, photo_url in c["dishes"]:
            stock = random.randint(12, 30)
            dish_payload = {
                "chef_id": chef_row["id"],
                "name": name,
                "description": desc,
                "category": cat_name,
                "category_id": cat_by_name[cat_name],
                "is_veg": is_veg,
                "price": price,
                "quantity_available": stock,
                "stock_count": stock,
                "sold_out": False,
                "is_available": True,
                "is_archived": False,
                "photo_url": photo_url,
            }
            if name in dish_by_name:
                update_payload = {
                    "description": desc,
                    "category": cat_name,
                    "category_id": cat_by_name[cat_name],
                    "is_veg": is_veg,
                    "price": price,
                    "photo_url": photo_url,
                }
                d_res = supabase.table("dishes").update(update_payload).eq("id", dish_by_name[name]["id"]).execute()
                all_dish_records.append(d_res.data[0])
            else:
                d_res = supabase.table("dishes").insert(dish_payload).execute()
                all_dish_records.append(d_res.data[0])

    print(f"Upserted {len(chef_records)} chefs and {len(all_dish_records)} cuisine-matched dishes.")

    # 2. Create 20 customers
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

    # 3. Create 300 synthetic orders with ratings spread over 60 days
    existing_orders = supabase.table("orders").select("id", count="exact").execute()
    if (existing_orders.count or 0) >= 300:
        print("300+ orders already exist. Skipping order seeding.")
        return

    now = datetime.now(timezone.utc)
    dishes_by_chef = {}
    for d in all_dish_records:
        dishes_by_chef.setdefault(d["chef_id"], []).append(d)

    for _ in range(300):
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
