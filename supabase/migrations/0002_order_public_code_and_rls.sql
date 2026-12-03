-- Align orders table with Sprint 2 scheduled delivery mode, auto public_code trigger, and public catalog tracking RLS
alter table public.orders
  add column if not exists scheduled_delivery_mode text check (scheduled_delivery_mode in ('pickup', 'delivery'));

-- Continue realistic order numbering sequence from Consumer (#17620)
select setval(pg_get_serial_sequence('public.orders', 'order_number'), 17619, true);

create or replace function public.set_order_public_code()
returns trigger
language plpgsql
as $$
begin
  if new.public_code is null or new.public_code = '' then
    new.public_code := 'FDP-' || new.order_number::text;
  end if;
  return new;
end;
$$;

create or replace trigger trg_orders_public_code
  before insert on public.orders
  for each row execute function public.set_order_public_code();

-- Allow public catalog customers to read their catalog order confirmation/tracking
create policy "Public read catalog orders"
  on public.orders for select
  using (origin = 'catalog');

create policy "Public read catalog order_items"
  on public.order_items for select
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_items.order_id and o.origin = 'catalog'
    )
  );
