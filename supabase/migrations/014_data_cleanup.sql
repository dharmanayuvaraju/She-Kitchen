-- 014_data_cleanup.sql: Data cleanup for dishes and reviews (no table drops or deletes)

-- 1. Archive leftover round-robin dishes whose names aren't in that kitchen's seed menu (skip A3y)
update public.dishes d
set is_archived = true,
    is_available = false
from public.chefs c
where c.id = d.chef_id
  and lower(c.kitchen_name) <> 'a3y'
  and (
    (c.kitchen_name = 'Ananya''s Homely Tiffins' and d.name not in (
      'Mini South Indian Thali', 'Ragi Mudde & Bassaru', 'Bisibele Bath',
      'Curd Rice & Pickle', 'Pesarattu Upma', 'Filter Coffee & Kesari'
    ))
    or (c.kitchen_name = 'Meera''s Malabar Pot' and d.name not in (
      'Neer Dosa & Veg Stew', 'Appam & Egg Roast', 'Malabar Parotta & Chicken Curry',
      'Fish Moilee', 'Avial & Red Rice', 'Nadan Chicken Fry'
    ))
    or (c.kitchen_name = 'Priya''s Ghar Ka Khana' and d.name not in (
      'Paneer Butter Masala & 3 Phulkas', 'Dal Tadka & Jeera Rice', 'Aloo Paratha (2 pcs)',
      'Rajma Chawal Bowl', 'Chole Bhature', 'Palak Paneer & Roti', 'Gajar Ka Halwa'
    ))
    or (c.kitchen_name = 'Fatima''s Dastarkhwan' and d.name not in (
      'Hyderabadi Chicken Dum Biryani', 'Veg Subz Dum Biryani', 'Egg Biryani',
      'Mutton Haleem Bowl', 'Chicken Seekh Kebab (4 pcs)', 'Shahi Tukda'
    ))
    or (c.kitchen_name = 'Lakshmi''s Sattvic Kitchen' and d.name not in (
      'Festive Banana Leaf Thali', 'Millet Pongal & Vada', 'Lemon Rice & Fryums',
      'Puliogare', 'Rava Idli & Chutney', 'Mysore Pak (200g)'
    ))
    or (c.kitchen_name = 'Kavita''s Gujarati Rasoi' and d.name not in (
      'Methi Thepla (4 pcs)', 'Khandvi & Dhokla Platter', 'Sabudana Khichdi',
      'Masala Chaas & Khakhra', 'Undhiyu & Puri', 'Dal Dhokli',
      'Moong Dal Khichdi', 'Mohanthal (200g)', 'Puran Poli (2 pcs)'
    ))
  );

-- 2. Reassign reviews whose dish belongs to a different kitchen so every review matches its dish's kitchen
update public.ratings r
set chef_id = d.chef_id
from public.dishes d
where r.dish_id = d.id
  and r.chef_id <> d.chef_id;
