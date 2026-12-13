-- 009_security_and_atomic_orders.sql:
-- 1. Tighten RLS policies on profiles, chefs, orders
-- 2. Set role_set = true on email signup in handle_new_user
-- 3. Allow 1 rating per (order_id, dish_id) instead of 1 per order_id
-- 4. Atomic place_order_atomic RPC

-- 1a. profiles_update_own_or_admin: prevent users from flipping is_disabled or role
drop policy if exists "profiles_update_own_or_admin" on public.profiles;
create policy "profiles_update_own_or_admin"
  on public.profiles for update
  using (id = auth.uid() or public.is_admin())
  with check (
    public.is_admin()
    or (
      id = auth.uid()
      and role = (select p.role from public.profiles p where p.id = auth.uid())
      and is_disabled = (select p.is_disabled from public.profiles p where p.id = auth.uid())
      and role_set = (select p.role_set from public.profiles p where p.id = auth.uid())
    )
  );

-- 1b. chefs_update_own_or_admin: prevent chefs from self-approving
drop policy if exists "chefs_update_own_or_admin" on public.chefs;
create policy "chefs_update_own_or_admin"
  on public.chefs for update
  using (profile_id = auth.uid() or public.is_admin())
  with check (
    public.is_admin()
    or (
      profile_id = auth.uid()
      and status in ('pending', 'rejected')
    )
  );

-- 1c. orders_update_chef_customer_admin: customers cannot change status (except cancel) or total_amount
drop policy if exists "orders_update_chef_customer_admin" on public.orders;
create policy "orders_update_chef_customer_admin"
  on public.orders for update
  using (
    customer_id = auth.uid()
    or chef_id = public.current_chef_id()
    or public.is_admin()
  )
  with check (
    public.is_admin()
    or chef_id = public.current_chef_id()
    or (
      customer_id = auth.uid()
      and status = 'cancelled'
      and total_amount = (select o.total_amount from public.orders o where o.id = orders.id)
    )
  );

-- 2. handle_new_user: set role_set = true when role is explicitly provided (email signup)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  raw_role text;
  requested_role text;
  is_role_set boolean;
begin
  raw_role := new.raw_user_meta_data->>'role';
  if raw_role in ('customer', 'chef') then
    requested_role := raw_role;
    is_role_set := true;
  else
    requested_role := 'customer';
    is_role_set := false;
  end if;

  insert into public.profiles (
    id, role, role_set, full_name, email, phone, email_verified, phone_verified, area, pincode
  )
  values (
    new.id,
    requested_role,
    is_role_set,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''),
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'phone', ''),
    (new.email_confirmed_at is not null),
    false,
    coalesce(new.raw_user_meta_data->>'area', ''),
    coalesce(new.raw_user_meta_data->>'pincode', '')
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

-- 3. Allow rating each dish in an order (1 per order_id + dish_id)
alter table public.ratings drop constraint if exists ratings_order_id_key;
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'ratings_order_dish_unique'
  ) then
    alter table public.ratings add constraint ratings_order_dish_unique unique (order_id, dish_id);
  end if;
end $$;

-- 4. Atomic order placement RPC
create or replace function public.place_order_atomic(
  p_customer_id uuid,
  p_chef_id uuid,
  p_items jsonb,
  p_address_line text,
  p_address_area text,
  p_address_pincode text,
  p_payment_method text
)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_chef record;
  v_item record;
  v_dish record;
  v_subtotal numeric(10, 2) := 0;
  v_delivery_fee numeric(10, 2);
  v_tax_amount numeric(10, 2);
  v_grand_total numeric(10, 2);
  v_payment_status text;
  v_eta_minutes integer;
  v_order_id uuid;
  v_order_row jsonb;
begin
  select id, status, is_open, delivery_fee, min_order, prep_time_minutes
  into v_chef
  from public.chefs
  where id = p_chef_id and status = 'approved'
  limit 1;

  if not found then
    raise exception 'This kitchen is not currently accepting orders.';
  end if;

  if coalesce(v_chef.is_open, true) = false then
    raise exception 'This kitchen is currently closed.';
  end if;

  -- Merge duplicate dish_ids and lock dish rows
  for v_item in
    select (elem->>'dish_id')::uuid as dish_id, sum((elem->>'qty')::integer) as qty
    from jsonb_array_elements(p_items) as elem
    group by (elem->>'dish_id')::uuid
  loop
    if v_item.qty <= 0 then
      raise exception 'Invalid item quantity.';
    end if;

    select id, name, price, stock_count, sold_out, is_available, chef_id
    into v_dish
    from public.dishes
    where id = v_item.dish_id and chef_id = p_chef_id
    for update;

    if not found or not v_dish.is_available or v_dish.sold_out then
      raise exception 'One or more dishes are sold out or unavailable.';
    end if;

    if v_dish.stock_count < v_item.qty then
      raise exception 'Only % left for %.', v_dish.stock_count, v_dish.name;
    end if;

    v_subtotal := v_subtotal + (v_dish.price * v_item.qty);
  end loop;

  if v_subtotal < coalesce(v_chef.min_order, 0) then
    raise exception 'Minimum order amount is ₹%.', v_chef.min_order;
  end if;

  v_delivery_fee := coalesce(v_chef.delivery_fee, 30);
  v_tax_amount := round(v_subtotal * 0.05, 2);
  v_grand_total := round(v_subtotal + v_delivery_fee + v_tax_amount, 2);
  v_payment_status := case when p_payment_method in ('demo_upi', 'demo_card') then 'paid' else 'pending' end;
  v_eta_minutes := coalesce(v_chef.prep_time_minutes, 20) + 10;

  insert into public.orders (
    customer_id, chef_id, status, total_amount,
    delivery_address, delivery_area, pincode,
    address_line, address_area, address_pincode,
    delivery_fee, tax_amount, payment_method, payment_status, eta_minutes
  ) values (
    p_customer_id, p_chef_id, 'placed', v_grand_total,
    p_address_line, p_address_area, p_address_pincode,
    p_address_line, p_address_area, p_address_pincode,
    v_delivery_fee, v_tax_amount, p_payment_method, v_payment_status, v_eta_minutes
  )
  returning id into v_order_id;

  insert into public.order_status_history (order_id, status, note)
  values (v_order_id, 'placed', 'Order placed by customer');

  for v_item in
    select (elem->>'dish_id')::uuid as dish_id, sum((elem->>'qty')::integer) as qty
    from jsonb_array_elements(p_items) as elem
    group by (elem->>'dish_id')::uuid
  loop
    select id, name, price, stock_count
    into v_dish
    from public.dishes
    where id = v_item.dish_id;

    insert into public.order_items (order_id, dish_id, dish_name_snapshot, price_snapshot, qty)
    values (v_order_id, v_dish.id, v_dish.name, v_dish.price, v_item.qty);

    update public.dishes
    set
      stock_count = greatest(0, stock_count - v_item.qty),
      quantity_available = greatest(0, stock_count - v_item.qty),
      sold_out = (stock_count - v_item.qty <= 0)
    where id = v_dish.id;

    insert into public.inventory_log (dish_id, chef_id, delta, reason)
    values (v_dish.id, p_chef_id, -v_item.qty, 'Order #' || left(v_order_id::text, 8));
  end loop;

  select to_jsonb(o.*) into v_order_row from public.orders o where o.id = v_order_id;
  return v_order_row;
end;
$$;
