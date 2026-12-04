-- Família do Pudim — Migração 0004 (Aditiva): Prefixo FAM (anti-enumeração) + Blindagem RLS & RPCs Seguras

-- 1. Corrigir search_path mutável (Supabase Security Advisor 0011)
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- 2. Sufixo aleatório não ambíguo para impedir enumeração de pedidos públicos
create or replace function public.generate_order_code_suffix()
returns text
language plpgsql
set search_path = public, extensions
as $$
declare
  v_alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  v_bytes bytea := extensions.gen_random_bytes(4);
  v_out text := '';
  v_i int;
begin
  for v_i in 0..3 loop
    v_out := v_out || substr(v_alphabet, (get_byte(v_bytes, v_i) % 32) + 1, 1);
  end loop;
  return v_out;
end;
$$;

create or replace function public.set_order_public_code()
returns trigger
language plpgsql
set search_path = public, extensions
as $$
begin
  if new.public_code is null or new.public_code = '' or new.public_code like 'FDP-%' then
    if new.origin = 'catalog' then
      new.public_code := 'FAM-' || new.order_number::text || '-' || public.generate_order_code_suffix();
    else
      new.public_code := 'FAM-' || new.order_number::text;
    end if;
  end if;
  return new;
end;
$$;

-- 3. Restringir acesso direto às tabelas orders e order_items exclusivamente à equipe autenticada
alter policy "Public read catalog orders"
  on public.orders
  using (public.is_staff());

alter policy "Public read catalog order_items"
  on public.order_items
  using (public.is_staff());

alter policy "Public create online orders"
  on public.orders
  with check (public.is_staff());

alter policy "Public insert online order_items"
  on public.order_items
  with check (public.is_staff());

-- Garantir leitura pública de itens exclusivos de encomenda sazonal em /encomendas
alter policy "Public read active products"
  on public.products
  using ((is_active = true and (show_online = true or allow_scheduling = true)) or public.is_staff());

-- 4. RPC pública segura para contagem de vagas por data (sem expor dados de clientes)
create or replace function public.count_campaign_orders_by_date(p_campaign_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_counts jsonb := '{}'::jsonb;
begin
  if p_campaign_id is null then
    return v_counts;
  end if;

  select coalesce(jsonb_object_agg(d.date_key, d.cnt), '{}'::jsonb)
  into v_counts
  from (
    select
      to_char((scheduled_for at time zone 'America/Sao_Paulo')::date, 'YYYY-MM-DD') as date_key,
      count(*)::int as cnt
    from public.orders
    where campaign_id = p_campaign_id
      and scheduled_for is not null
      and status not in ('cancelado', 'recusado')
    group by 1
  ) d;

  return v_counts;
end;
$$;

grant execute on function public.count_campaign_orders_by_date(uuid) to anon, authenticated;

-- 5. RPC pública segura para acompanhamento de pedido por código (exige código completo, oculta CPF e unit_cost)
create or replace function public.get_public_order_by_code(p_public_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_code text := upper(trim(coalesce(p_public_code, '')));
  v_order public.orders%rowtype;
  v_items jsonb := '[]'::jsonb;
begin
  if length(v_code) < 7 then
    return null;
  end if;

  if v_code like 'FDP-%' then
    v_code := regexp_replace(v_code, '^FDP-', 'FAM-');
  end if;

  select *
  into v_order
  from public.orders o
  where o.origin = 'catalog'
    and o.public_code = v_code
  limit 1;

  if not found then
    return null;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', oi.id,
        'order_id', oi.order_id,
        'product_id', oi.product_id,
        'pdv_code', oi.pdv_code,
        'product_name', oi.product_name,
        'category_name', oi.category_name,
        'unit_price', oi.unit_price,
        'quantity', oi.quantity,
        'total_price', oi.total_price,
        'addons_json', oi.addons_json,
        'notes', oi.notes
      )
      order by oi.id
    ),
    '[]'::jsonb
  )
  into v_items
  from public.order_items oi
  where oi.order_id = v_order.id;

  return jsonb_build_object(
    'id', v_order.id,
    'order_number', v_order.order_number,
    'public_code', v_order.public_code,
    'register_id', null,
    'origin', v_order.origin,
    'fulfillment_type', v_order.fulfillment_type,
    'scheduled_delivery_mode', v_order.scheduled_delivery_mode,
    'campaign_id', v_order.campaign_id,
    'scheduled_for', v_order.scheduled_for,
    'scheduled_slot', v_order.scheduled_slot,
    'status', v_order.status,
    'authorization_status', v_order.authorization_status,
    'customer_name', v_order.customer_name,
    'customer_phone', v_order.customer_phone,
    'customer_cpf', '',
    'delivery_address_json', v_order.delivery_address_json,
    'delivery_fee', v_order.delivery_fee,
    'subtotal', v_order.subtotal,
    'discount', v_order.discount,
    'total', v_order.total,
    'payment_method', v_order.payment_method,
    'change_for', v_order.change_for,
    'notes', v_order.notes,
    'created_by', null,
    'created_by_name', v_order.created_by_name,
    'closed_at', v_order.closed_at,
    'created_at', v_order.created_at,
    'updated_at', v_order.updated_at,
    'items', v_items
  );
end;
$$;

grant execute on function public.get_public_order_by_code(text) to anon, authenticated;

-- 6. RPC pública segura para criação de pedidos do catálogo (preços e regras validados 100% no banco)
create or replace function public.create_catalog_order_secure(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_fulfillment text := trim(coalesce(p_payload->>'fulfillment_type', ''));
  v_sched_mode text := nullif(trim(coalesce(p_payload->>'scheduled_delivery_mode', '')), '');
  v_payment text := trim(coalesce(p_payload->>'payment_method', ''));
  v_customer_name text := trim(coalesce(p_payload->>'customer_name', ''));
  v_customer_phone text := trim(coalesce(p_payload->>'customer_phone', ''));
  v_customer_cpf text := trim(coalesce(p_payload->>'customer_cpf', ''));
  v_notes text := left(trim(coalesce(p_payload->>'notes', '')), 500);
  v_change_for numeric(10,2);
  v_is_scheduled boolean;
  v_needs_delivery boolean;

  v_store public.store_settings%rowtype;
  v_campaign public.scheduling_campaigns%rowtype;
  v_campaign_id uuid;
  v_scheduled_date date;
  v_scheduled_slot text;
  v_used_slots int;

  v_items jsonb := coalesce(p_payload->'items', '[]'::jsonb);
  v_item jsonb;
  v_prod record;
  v_qty numeric(10,3);
  v_addon_id uuid;
  v_addon_rec record;
  v_addons_total numeric(10,2);
  v_selected_addons jsonb;
  v_unit_price numeric(10,2);
  v_line_total numeric(10,2);
  v_subtotal numeric(10,2) := 0;

  v_resolved_items jsonb := '[]'::jsonb;
  v_delivery_addr jsonb := null;
  v_delivery_fee numeric(10,2) := 0;
  v_min_tier_fee numeric(10,2) := 0;
  v_min_nb_fee numeric(10,2) := 0;
  v_min_valid_fee numeric(10,2) := 0;
  v_total numeric(10,2);
  v_inserted_order public.orders%rowtype;
  v_res_item jsonb;
begin
  if v_fulfillment not in ('delivery', 'pickup', 'dine_in', 'scheduled') then
    raise exception 'Modalidade de atendimento inválida.';
  end if;

  if v_payment not in ('dinheiro', 'credito', 'debito', 'pix') then
    raise exception 'Forma de pagamento inválida.';
  end if;

  if length(v_customer_name) < 2 or length(v_customer_name) > 120 then
    raise exception 'Informe seu nome.';
  end if;

  if length(v_customer_phone) < 8 or length(v_customer_phone) > 40 then
    raise exception 'Informe um WhatsApp válido.';
  end if;

  if jsonb_typeof(v_items) <> 'array' or jsonb_array_length(v_items) < 1 or jsonb_array_length(v_items) > 50 then
    raise exception 'Sua sacola deve conter entre 1 e 50 itens.';
  end if;

  if v_payment = 'dinheiro' and (p_payload ? 'change_for') and jsonb_typeof(p_payload->'change_for') <> 'null' then
    v_change_for := greatest(0, (p_payload->>'change_for')::numeric(10,2));
  else
    v_change_for := null;
  end if;

  select * into v_store from public.store_settings limit 1;
  if not found then
    raise exception 'Configurações da loja não encontradas.';
  end if;

  v_is_scheduled := (v_fulfillment = 'scheduled');
  if v_is_scheduled then
    if v_sched_mode is null then
      v_sched_mode := 'pickup';
    end if;
    if v_sched_mode not in ('pickup', 'delivery') then
      raise exception 'Modalidade de encomenda inválida.';
    end if;

    if nullif(trim(coalesce(p_payload->>'campaign_id', '')), '') is not null then
      select * into v_campaign
      from public.scheduling_campaigns
      where id = (p_payload->>'campaign_id')::uuid and active = true
      limit 1;
    end if;

    if not found then
      select * into v_campaign
      from public.scheduling_campaigns
      where active = true
      order by start_date asc
      limit 1;
    end if;

    if not found then
      raise exception 'Nenhuma campanha de agendamento ativa no momento.';
    end if;

    v_campaign_id := v_campaign.id;

    if nullif(trim(coalesce(p_payload->>'scheduled_date', '')), '') is null
       or nullif(trim(coalesce(p_payload->>'scheduled_slot', '')), '') is null then
      raise exception 'Selecione a data e o turno da sua encomenda.';
    end if;

    v_scheduled_date := (p_payload->>'scheduled_date')::date;
    v_scheduled_slot := trim(p_payload->>'scheduled_slot');

    if v_scheduled_date < v_campaign.start_date or v_scheduled_date > v_campaign.end_date then
      raise exception 'Escolha uma data dentro do período da campanha.';
    end if;

    if not (v_campaign.available_slots_json ? v_scheduled_slot) then
      raise exception 'Turno selecionado não está disponível nesta campanha.';
    end if;

    if v_campaign.max_orders_per_day is not null then
      select count(*)::int
      into v_used_slots
      from public.orders
      where campaign_id = v_campaign.id
        and scheduled_for is not null
        and (scheduled_for at time zone 'America/Sao_Paulo')::date = v_scheduled_date
        and status not in ('cancelado', 'recusado');

      if v_used_slots >= v_campaign.max_orders_per_day then
        raise exception 'As vagas de encomenda para esta data já esgotaram. Escolha outro dia.';
      end if;
    end if;
  else
    v_sched_mode := null;
    v_campaign_id := null;
  end if;

  for v_item in select * from jsonb_array_elements(v_items)
  loop
    select p.*, coalesce(c.name, 'Geral') as category_name
    into v_prod
    from public.products p
    left join public.categories c on c.id = p.category_id
    where p.id = (v_item->>'product_id')::uuid;

    if not found or not v_prod.is_active then
      raise exception 'Um dos produtos selecionados não está mais disponível.';
    end if;

    if v_is_scheduled and not v_prod.allow_scheduling then
      raise exception 'O item "%" não faz parte do cardápio de encomendas agendadas.', v_prod.name;
    end if;

    if not v_is_scheduled and not v_prod.show_online then
      raise exception 'O item "%" está disponível apenas no balcão.', v_prod.name;
    end if;

    v_qty := greatest(1, least(99, round(coalesce((v_item->>'quantity')::numeric, 1))));
    v_addons_total := 0;
    v_selected_addons := '[]'::jsonb;

    if (v_item ? 'addon_item_ids') and jsonb_typeof(v_item->'addon_item_ids') = 'array' then
      for v_addon_id in
        select (value #>> '{}')::uuid
        from jsonb_array_elements(v_item->'addon_item_ids')
      loop
        select ag.name as group_name, ai.name as item_name, ai.price
        into v_addon_rec
        from public.addon_items ai
        join public.addon_groups ag on ag.id = ai.group_id
        where ai.id = v_addon_id
          and ag.product_id = v_prod.id
          and ai.is_active = true
        limit 1;

        if found then
          v_addons_total := round((v_addons_total + v_addon_rec.price)::numeric, 2);
          v_selected_addons := v_selected_addons || jsonb_build_object(
            'group_name', v_addon_rec.group_name,
            'item_name', v_addon_rec.item_name,
            'price', v_addon_rec.price
          );
        end if;
      end loop;
    end if;

    v_unit_price := round((v_prod.sale_price + v_addons_total)::numeric, 2);
    v_line_total := round((v_unit_price * v_qty)::numeric, 2);
    v_subtotal := round((v_subtotal + v_line_total)::numeric, 2);

    v_resolved_items := v_resolved_items || jsonb_build_object(
      'product_id', v_prod.id,
      'pdv_code', v_prod.pdv_code,
      'product_name', v_prod.name,
      'category_name', v_prod.category_name,
      'unit_cost', v_prod.cost_price,
      'unit_price', v_unit_price,
      'quantity', v_qty,
      'total_price', v_line_total,
      'addons_json', v_selected_addons,
      'notes', left(trim(coalesce(v_item->>'notes', '')), 300)
    );
  end loop;

  if v_fulfillment = 'delivery' and v_subtotal < v_store.min_order_value then
    raise exception 'O pedido mínimo para delivery é de R$ %.', replace(to_char(v_store.min_order_value, 'FM999990.00'), '.', ',');
  end if;

  v_needs_delivery := (v_fulfillment = 'delivery') or (v_is_scheduled and v_sched_mode = 'delivery');

  if v_needs_delivery then
    if jsonb_typeof(p_payload->'delivery_address_json') <> 'object'
       or length(trim(coalesce(p_payload->'delivery_address_json'->>'street', ''))) < 2
       or length(trim(coalesce(p_payload->'delivery_address_json'->>'number', ''))) < 1 then
      raise exception 'Informe rua e número para entrega.';
    end if;

    v_delivery_addr := p_payload->'delivery_address_json';

    select min(fee) into v_min_tier_fee from public.delivery_distance_tiers where active = true;
    select min(fee) into v_min_nb_fee from public.delivery_neighborhoods where active = true;
    v_min_valid_fee := least(coalesce(v_min_tier_fee, 9999), coalesce(v_min_nb_fee, 9999));
    if v_min_valid_fee >= 9999 then
      v_min_valid_fee := 0;
    end if;

    v_delivery_fee := round(coalesce((p_payload->>'delivery_fee')::numeric, 0), 2);
    if v_delivery_fee < v_min_valid_fee or v_delivery_fee > 250 then
      raise exception 'Taxa de entrega inválida para o endereço informado.';
    end if;
  else
    v_delivery_fee := 0;
    v_delivery_addr := null;
  end if;

  v_total := round((v_subtotal + v_delivery_fee)::numeric, 2);

  insert into public.orders (
    public_code,
    origin,
    fulfillment_type,
    scheduled_delivery_mode,
    campaign_id,
    scheduled_for,
    scheduled_slot,
    status,
    authorization_status,
    customer_name,
    customer_phone,
    customer_cpf,
    delivery_address_json,
    delivery_fee,
    subtotal,
    discount,
    total,
    payment_method,
    change_for,
    notes,
    created_by_name
  ) values (
    '',
    'catalog',
    v_fulfillment,
    v_sched_mode,
    v_campaign_id,
    case when v_is_scheduled then ((v_scheduled_date::text || 'T12:00:00-03:00')::timestamptz) else null end,
    case when v_is_scheduled then v_scheduled_slot else null end,
    case when v_is_scheduled then 'aguardando_autorizacao' else 'iniciado' end,
    case when v_is_scheduled then 'pending' else 'none' end,
    v_customer_name,
    v_customer_phone,
    left(v_customer_cpf, 20),
    v_delivery_addr,
    v_delivery_fee,
    v_subtotal,
    0,
    v_total,
    v_payment,
    v_change_for,
    v_notes,
    'Catálogo Online'
  )
  returning * into v_inserted_order;

  for v_res_item in select * from jsonb_array_elements(v_resolved_items)
  loop
    insert into public.order_items (
      order_id,
      product_id,
      pdv_code,
      product_name,
      category_name,
      unit_cost,
      unit_price,
      quantity,
      total_price,
      addons_json,
      notes
    ) values (
      v_inserted_order.id,
      (v_res_item->>'product_id')::uuid,
      coalesce(v_res_item->>'pdv_code', ''),
      v_res_item->>'product_name',
      v_res_item->>'category_name',
      (v_res_item->>'unit_cost')::numeric(10,2),
      (v_res_item->>'unit_price')::numeric(10,2),
      (v_res_item->>'quantity')::numeric(10,3),
      (v_res_item->>'total_price')::numeric(10,2),
      v_res_item->'addons_json',
      coalesce(v_res_item->>'notes', '')
    );
  end loop;

  return public.get_public_order_by_code(v_inserted_order.public_code);
end;
$$;

grant execute on function public.create_catalog_order_secure(jsonb) to anon, authenticated;
