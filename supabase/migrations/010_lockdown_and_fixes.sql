-- 010_lockdown_and_fixes.sql:
-- 1. Lock down place_order_atomic to service_role and add customer/items/cap checks
-- 2. Allow approved chefs to update their own kitchen fields while preventing status self-approval via trigger
-- 3. Backfill role_set = true on existing profiles
-- 4. Ensure handle_user_updated clears verification flags when confirmed_at is null

-- 1. Updated place_order_atomic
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
  v_customer record;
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
  select id, role, is_disabled into v_customer
  from public.profiles
  where id = p_customer_id
  limit 1;

  if not found or v_customer.role <> 'customer' or v_customer.is_disabled then
    raise exception 'Customer account is not eligible to place orders.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Order must contain at least one item.';
  end if;

  if p_payment_method not in ('cod', 'demo_upi', 'demo_card') then
    raise exception 'Invalid payment method.';
  end if;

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

  for v_item in
    select (elem->>'dish_id')::uuid as dish_id, sum((elem->>'qty')::integer) as qty
    from jsonb_array_elements(p_items) as elem
    group by (elem->>'dish_id')::uuid
  loop
    if v_item.qty <= 0 or v_item.qty > 20 then
      raise exception 'Each dish quantity must be between 1 and 20.';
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

revoke execute on function public.place_order_atomic(uuid, uuid, jsonb, text, text, text, text) from public, anon, authenticated;
grant execute on function public.place_order_atomic(uuid, uuid, jsonb, text, text, text, text) to service_role;

-- 2. Allow approved chefs to update own kitchen fields; block non-admin status/rejection_reason changes via trigger
drop policy if exists "chefs_update_own_or_admin" on public.chefs;
create policy "chefs_update_own_or_admin"
  on public.chefs for update
  using (profile_id = auth.uid() or public.is_admin())
  with check (profile_id = auth.uid() or public.is_admin());

create or replace function public.prevent_chef_status_self_change()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.status is distinct from old.status or new.rejection_reason is distinct from old.rejection_reason then
      raise exception 'Only admins can change kitchen verification status.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_chef_status_self_change on public.chefs;
create trigger trg_prevent_chef_status_self_change
  before update on public.chefs
  for each row execute procedure public.prevent_chef_status_self_change();

-- 3. Backfill role_set = true on existing profiles
update public.profiles set role_set = true where role_set = false;

-- 4. Ensure handle_user_updated clears verification flags when confirmed_at is null
create or replace function public.handle_user_updated()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  update public.profiles
  set
    email = coalesce(new.email, email),
    phone = coalesce(nullif(new.phone, ''), phone),
    email_verified = (new.email_confirmed_at is not null),
    phone_verified = (new.phone_confirmed_at is not null)
  where id = new.id;

  return new;
end;
$$;
