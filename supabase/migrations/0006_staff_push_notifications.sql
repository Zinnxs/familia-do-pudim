-- Família do Pudim — Migração 0006 (Aditiva): Web Push para Operadores com Segredo de Disparo Hash

create table if not exists public.internal_secrets (
  key text primary key,
  secret_hash text not null,
  updated_at timestamptz not null default timezone('utc', now())
);

alter table public.internal_secrets enable row level security;

create table if not exists public.staff_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_staff_push_subscriptions_user_id
  on public.staff_push_subscriptions(user_id);

alter table public.staff_push_subscriptions enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'staff_push_subscriptions'
      and policyname = 'Staff manage own push subscriptions'
  ) then
    create policy "Staff manage own push subscriptions"
      on public.staff_push_subscriptions
      for all
      to authenticated
      using (public.is_staff() and user_id = auth.uid())
      with check (public.is_staff() and user_id = auth.uid());
  end if;
end
$$;

do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'set_staff_push_subscriptions_updated_at'
  ) then
    create trigger set_staff_push_subscriptions_updated_at
      before update on public.staff_push_subscriptions
      for each row execute function public.set_updated_at();
  end if;
end
$$;

create or replace function public.upsert_staff_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_user_agent text default ''
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_staff() then
    raise exception 'Acesso restrito à equipe.';
  end if;

  if coalesce(trim(p_endpoint), '') = '' or coalesce(trim(p_p256dh), '') = '' or coalesce(trim(p_auth), '') = '' then
    raise exception 'Dados de inscrição Push inválidos.';
  end if;

  insert into public.staff_push_subscriptions (
    user_id,
    endpoint,
    p256dh,
    auth,
    user_agent,
    is_active,
    updated_at
  )
  values (
    auth.uid(),
    trim(p_endpoint),
    trim(p_p256dh),
    trim(p_auth),
    left(coalesce(p_user_agent, ''), 300),
    true,
    timezone('utc', now())
  )
  on conflict (endpoint) do update
    set user_id = auth.uid(),
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        user_agent = excluded.user_agent,
        is_active = true,
        updated_at = timezone('utc', now());
end;
$$;

revoke all on function public.upsert_staff_push_subscription(text, text, text, text) from public;
grant execute on function public.upsert_staff_push_subscription(text, text, text, text) to authenticated;

create or replace function public.delete_staff_push_subscription(
  p_endpoint text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_staff() then
    raise exception 'Acesso restrito à equipe.';
  end if;

  update public.staff_push_subscriptions
     set is_active = false,
         updated_at = timezone('utc', now())
   where endpoint = trim(coalesce(p_endpoint, ''));
end;
$$;

revoke all on function public.delete_staff_push_subscription(text) from public;
grant execute on function public.delete_staff_push_subscription(text) to authenticated;

create or replace function public.list_active_staff_push_subscriptions(
  p_dispatch_secret text
)
returns table (
  endpoint text,
  p256dh text,
  auth text
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_expected_hash text;
  v_given_hash text;
begin
  if coalesce(p_dispatch_secret, '') = '' then
    raise exception 'Segredo de disparo inválido.';
  end if;

  select s.secret_hash
    into v_expected_hash
    from public.internal_secrets s
   where s.key = 'push_dispatch';

  if v_expected_hash is null then
    return;
  end if;

  v_given_hash := encode(sha256(convert_to(p_dispatch_secret, 'UTF8')), 'hex');
  if v_given_hash <> v_expected_hash then
    raise exception 'Segredo de disparo inválido.';
  end if;

  return query
    select sub.endpoint, sub.p256dh, sub.auth
      from public.staff_push_subscriptions sub
      join public.profiles prof on prof.id = sub.user_id
     where sub.is_active = true
       and prof.active = true
       and prof.archived = false;
end;
$$;

revoke all on function public.list_active_staff_push_subscriptions(text) from public;
grant execute on function public.list_active_staff_push_subscriptions(text) to anon, authenticated;

create or replace function public.prune_dead_staff_push_subscription(
  p_dispatch_secret text,
  p_endpoint text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_expected_hash text;
  v_given_hash text;
begin
  if coalesce(p_dispatch_secret, '') = '' then
    raise exception 'Segredo de disparo inválido.';
  end if;

  select s.secret_hash
    into v_expected_hash
    from public.internal_secrets s
   where s.key = 'push_dispatch';

  if v_expected_hash is null then
    return;
  end if;

  v_given_hash := encode(sha256(convert_to(p_dispatch_secret, 'UTF8')), 'hex');
  if v_given_hash <> v_expected_hash then
    raise exception 'Segredo de disparo inválido.';
  end if;

  update public.staff_push_subscriptions
     set is_active = false,
         updated_at = timezone('utc', now())
   where endpoint = trim(coalesce(p_endpoint, ''));
end;
$$;

revoke all on function public.prune_dead_staff_push_subscription(text, text) from public;
grant execute on function public.prune_dead_staff_push_subscription(text, text) to anon, authenticated;
