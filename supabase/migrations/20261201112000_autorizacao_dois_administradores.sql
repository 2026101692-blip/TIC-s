
-- Os endereços autorizados são mantidos exclusivamente em esquema privado.
-- Cada usuário cria sua própria senha; nenhum administrador consegue escolher a senha de outra pessoa.
create table if not exists private_museum.admin_email_allowlist (
  email text primary key check (email = lower(btrim(email))),
  created_at timestamptz not null default now()
);
revoke all on private_museum.admin_email_allowlist from public,anon,authenticated;
insert into private_museum.admin_email_allowlist (email) values
  ('marceloloiro100cm@gmail.com'),
  ('nikolastnd@gmail.com')
on conflict(email) do nothing;

create or replace function private_museum.claim_allowlisted_admin()
returns boolean language plpgsql security definer
set search_path = ''
as $$
declare v_user_id uuid;
begin
  v_user_id := auth.uid();
  if v_user_id is null then return false; end if;
  insert into public.admins (user_id)
  select u.id
  from auth.users u
  join private_museum.admin_email_allowlist allowed
    on allowed.email = lower(btrim(u.email))
  where u.id = v_user_id
    and u.email_confirmed_at is not null
    and coalesce(u.is_anonymous,false) = false
  on conflict (user_id) do nothing;
  return exists (select 1 from public.admins a where a.user_id = v_user_id);
end;
$$;
revoke all on function private_museum.claim_allowlisted_admin() from public, anon, authenticated;
grant execute on function private_museum.claim_allowlisted_admin() to authenticated;

create or replace function public.ensure_museum_admin()
returns boolean language sql security invoker
set search_path = ''
as $$
  select private_museum.claim_allowlisted_admin();
$$;
revoke all on function public.ensure_museum_admin() from public, anon;
grant execute on function public.ensure_museum_admin() to authenticated;

-- O código de ativação anterior é substituído pela conta com e-mail confirmado.
drop function if exists public.activate_museum_admin(text);
drop function if exists private_museum.activate_admin_once(text);
drop table if exists private_museum.admin_activations;

-- Autoriza imediatamente a conta existente, já confirmada.
insert into public.admins (user_id)
select id from auth.users
where lower(btrim(email)) = 'marceloloiro100cm@gmail.com'
  and email_confirmed_at is not null and coalesce(is_anonymous,false) = false
on conflict (user_id) do nothing;
