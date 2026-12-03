-- Família do Pudim — Admin Operator Management (Create, Update, Archive/Remove)
-- Additive migration (zero DROP/DELETE) preserving historical cash register & order FKs.

alter table public.profiles
  add column if not exists archived boolean not null default false;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.active = true
      and p.archived = false
      and p.role in ('admin', 'operator')
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.active = true
      and p.archived = false
      and p.role = 'admin'
  );
$$;

create or replace function public.admin_create_operator(
  p_full_name text,
  p_email text,
  p_password text,
  p_role text default 'operator'
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_name text := trim(coalesce(p_full_name, ''));
  v_email text := lower(trim(coalesce(p_email, '')));
  v_role text := lower(trim(coalesce(p_role, 'operator')));
  v_id uuid := gen_random_uuid();
  v_now timestamptz := timezone('utc', now());
  v_encrypted text;
begin
  if not public.is_admin() then
    raise exception 'Acesso restrito ao perfil Administrador.';
  end if;

  if length(v_name) < 2 then
    raise exception 'Informe o nome completo do operador.';
  end if;

  if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Informe um e-mail válido.';
  end if;

  if length(coalesce(p_password, '')) < 6 then
    raise exception 'A senha deve ter pelo menos 6 caracteres.';
  end if;

  if v_role not in ('admin', 'operator') then
    raise exception 'Perfil inválido (use admin ou operator).';
  end if;

  if exists (select 1 from auth.users where lower(email) = v_email) then
    raise exception 'Já existe um operador cadastrado com este e-mail.';
  end if;

  v_encrypted := extensions.crypt(p_password, extensions.gen_salt('bf', 10));

  insert into auth.users (
    id,
    instance_id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    confirmation_token,
    recovery_token,
    email_change,
    email_change_token_new,
    email_change_token_current,
    phone_change,
    phone_change_token,
    reauthentication_token,
    email_change_confirm_status,
    raw_app_meta_data,
    raw_user_meta_data,
    is_sso_user,
    is_anonymous,
    created_at,
    updated_at
  ) values (
    v_id,
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    v_email,
    v_encrypted,
    v_now,
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    0,
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object(
      'sub', v_id::text,
      'email', v_email,
      'email_verified', true,
      'phone_verified', false
    ),
    false,
    false,
    v_now,
    v_now
  );

  insert into auth.identities (
    id,
    user_id,
    identity_data,
    provider,
    provider_id,
    last_sign_in_at,
    created_at,
    updated_at
  ) values (
    gen_random_uuid(),
    v_id,
    jsonb_build_object(
      'sub', v_id::text,
      'email', v_email,
      'email_verified', true,
      'phone_verified', false
    ),
    'email',
    v_id::text,
    v_now,
    v_now,
    v_now
  );

  insert into public.profiles (
    id,
    full_name,
    email,
    role,
    active,
    archived
  ) values (
    v_id,
    v_name,
    v_email,
    v_role,
    true,
    false
  );

  return jsonb_build_object(
    'id', v_id,
    'full_name', v_name,
    'email', v_email,
    'role', v_role,
    'active', true
  );
end;
$$;

create or replace function public.admin_update_operator(
  p_target_id uuid,
  p_full_name text,
  p_email text,
  p_role text,
  p_active boolean,
  p_new_password text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_name text := trim(coalesce(p_full_name, ''));
  v_email text := lower(trim(coalesce(p_email, '')));
  v_role text := lower(trim(coalesce(p_role, 'operator')));
  v_now timestamptz := timezone('utc', now());
  v_pwd text := coalesce(p_new_password, '');
begin
  if not public.is_admin() then
    raise exception 'Acesso restrito ao perfil Administrador.';
  end if;

  if not exists (
    select 1 from public.profiles where id = p_target_id and archived = false
  ) then
    raise exception 'Operador não encontrado.';
  end if;

  if p_target_id = auth.uid() and (v_role <> 'admin' or not p_active) then
    raise exception 'Você não pode remover ou pausar seu próprio acesso de administrador.';
  end if;

  if length(v_name) < 2 then
    raise exception 'Informe o nome completo do operador.';
  end if;

  if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Informe um e-mail válido.';
  end if;

  if v_role not in ('admin', 'operator') then
    raise exception 'Perfil inválido (use admin ou operator).';
  end if;

  if length(v_pwd) > 0 and length(v_pwd) < 6 then
    raise exception 'A nova senha deve ter pelo menos 6 caracteres.';
  end if;

  if exists (
    select 1 from auth.users where lower(email) = v_email and id <> p_target_id
  ) then
    raise exception 'Já existe outro operador usando este e-mail.';
  end if;

  update public.profiles
  set full_name = v_name,
      email = v_email,
      role = v_role,
      active = p_active,
      updated_at = v_now
  where id = p_target_id;

  update auth.users
  set email = v_email,
      raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('email', v_email),
      banned_until = case when p_active then null else '2099-12-31T00:00:00Z'::timestamptz end,
      encrypted_password = case
        when length(v_pwd) >= 6 then extensions.crypt(v_pwd, extensions.gen_salt('bf', 10))
        else encrypted_password
      end,
      updated_at = v_now
  where id = p_target_id;

  update auth.identities
  set identity_data = coalesce(identity_data, '{}'::jsonb) || jsonb_build_object('email', v_email),
      updated_at = v_now
  where user_id = p_target_id;

  return jsonb_build_object(
    'id', p_target_id,
    'full_name', v_name,
    'email', v_email,
    'role', v_role,
    'active', p_active
  );
end;
$$;

create or replace function public.admin_remove_operator(p_target_id uuid)
returns void
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_email text;
  v_archived_email text;
  v_now timestamptz := timezone('utc', now());
begin
  if not public.is_admin() then
    raise exception 'Acesso restrito ao perfil Administrador.';
  end if;

  if p_target_id = auth.uid() then
    raise exception 'Você não pode excluir o usuário atualmente logado.';
  end if;

  select email into v_email
  from public.profiles
  where id = p_target_id and archived = false;

  if v_email is null then
    raise exception 'Operador não encontrado.';
  end if;

  v_archived_email := 'archived-' || substr(p_target_id::text, 1, 8) || '-' || extract(epoch from v_now)::bigint::text || '-' || v_email;

  update public.profiles
  set archived = true,
      active = false,
      email = v_archived_email,
      updated_at = v_now
  where id = p_target_id;

  update auth.users
  set email = v_archived_email,
      banned_until = '2099-12-31T00:00:00Z'::timestamptz,
      encrypted_password = extensions.crypt(gen_random_uuid()::text, extensions.gen_salt('bf', 10)),
      updated_at = v_now
  where id = p_target_id;

  update auth.identities
  set identity_data = coalesce(identity_data, '{}'::jsonb) || jsonb_build_object('email', v_archived_email),
      updated_at = v_now
  where user_id = p_target_id;
end;
$$;

revoke all on function public.admin_create_operator(text, text, text, text) from public;
grant execute on function public.admin_create_operator(text, text, text, text) to authenticated;

revoke all on function public.admin_update_operator(uuid, text, text, text, boolean, text) from public;
grant execute on function public.admin_update_operator(uuid, text, text, text, boolean, text) to authenticated;

revoke all on function public.admin_remove_operator(uuid) from public;
grant execute on function public.admin_remove_operator(uuid) to authenticated;
