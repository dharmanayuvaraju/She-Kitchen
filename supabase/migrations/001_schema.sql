-- 001_schema.sql: Core tables and indexes for SheKitchen

create extension if not exists "uuid-ossp";

-- 1. profiles (1:1 with auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('customer', 'chef', 'admin')) default 'customer',
  full_name text not null default '',
  phone text default '',
  area text default '',
  pincode text default '',
  is_disabled boolean not null default false,
  created_at timestamptz not null default now()
);

-- 2. chefs
create table if not exists public.chefs (
  id uuid primary key default uuid_generate_v4(),
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  kitchen_name text not null,
  bio text default '',
  fssai_number text not null,
  status text not null check (status in ('pending', 'approved', 'rejected')) default 'pending',
  rejection_reason text default '',
  area text not null,
  pincode text not null,
  rating_avg numeric(3, 2) not null default 0.00,
  rating_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. dishes
create table if not exists public.dishes (
  id uuid primary key default uuid_generate_v4(),
  chef_id uuid not null references public.chefs(id) on delete cascade,
  name text not null,
  description text default '',
  category text not null,
  is_veg boolean not null default true,
  price numeric(10, 2) not null check (price > 0),
  quantity_available integer not null default 0 check (quantity_available >= 0),
  is_available boolean not null default true,
  photo_url text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. orders
create table if not exists public.orders (
  id uuid primary key default uuid_generate_v4(),
  customer_id uuid not null references public.profiles(id) on delete restrict,
  chef_id uuid not null references public.chefs(id) on delete restrict,
  status text not null check (status in ('placed', 'accepted', 'preparing', 'ready', 'delivered', 'cancelled', 'rejected')) default 'placed',
  rejection_reason text default '',
  total_amount numeric(10, 2) not null check (total_amount >= 0),
  delivery_address text not null default '',
  delivery_area text not null,
  pincode text not null,
  placed_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. order_items
create table if not exists public.order_items (
  id uuid primary key default uuid_generate_v4(),
  order_id uuid not null references public.orders(id) on delete cascade,
  dish_id uuid not null references public.dishes(id) on delete restrict,
  dish_name_snapshot text not null,
  price_snapshot numeric(10, 2) not null,
  qty integer not null check (qty > 0)
);

-- 6. ratings
create table if not exists public.ratings (
  id uuid primary key default uuid_generate_v4(),
  order_id uuid not null unique references public.orders(id) on delete cascade,
  customer_id uuid not null references public.profiles(id) on delete cascade,
  chef_id uuid not null references public.chefs(id) on delete cascade,
  dish_id uuid not null references public.dishes(id) on delete cascade,
  stars integer not null check (stars between 1 and 5),
  review text default '',
  is_hidden boolean not null default false,
  created_at timestamptz not null default now()
);

-- 7. verification_docs
create table if not exists public.verification_docs (
  id uuid primary key default uuid_generate_v4(),
  chef_id uuid not null references public.chefs(id) on delete cascade,
  doc_type text not null check (doc_type in ('fssai', 'id_proof')),
  storage_path text not null,
  uploaded_at timestamptz not null default now()
);

-- Required indexes
create index if not exists idx_orders_chef_status on public.orders(chef_id, status);
create index if not exists idx_orders_customer_id on public.orders(customer_id);
create index if not exists idx_dishes_chef_id on public.dishes(chef_id);
create index if not exists idx_ratings_dish_id on public.ratings(dish_id);
create index if not exists idx_ratings_customer_id on public.ratings(customer_id);

-- Enable Realtime on orders
alter publication supabase_realtime add table public.orders;
