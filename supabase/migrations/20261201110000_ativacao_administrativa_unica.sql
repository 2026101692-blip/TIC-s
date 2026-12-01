
-- Ativação única do primeiro administrador do Museu TIC-s.
-- Apenas hash do código de uso único e impressão digital com sal do e-mail
-- aparecem no repositório. Não armazenar senha ou token em JavaScript.
create schema if not exists private_museum;
revoke all on schema private_museum from PUBLIC, anon, authenticated;
grant usage on schema private_museum to authenticated;

create table if not exists private_museum.admin_activations(
  id smallint primary key check(id=1),
  email_salt text not null,
  email_sha256 text not null,
  code_sha256 text not null,
  used_at timestamptz
);
revoke all on private_museum.admin_activations from PUBLIC, anon, authenticated;

insert into private_museum.admin_activations(id,email_salt,email_sha256,code_sha256)
values(1,
'1ee0b0a2cd45b8c3d0dce9ffcaed93e7',
'9d65418177324bfd9e966c46a192776a67f7e942913a45572ab50f9d5bdd6475',
'77831be65c324edfdfb6d22b8903e0fc2793412df78c286aff0b04ced36b61b4')
on conflict(id) do nothing;

create or replace function private_museum.activate_admin_once(one_time_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_email text;
  v_confirmed timestamptz;
  v_anonymous boolean;
  v_claimed timestamptz;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Faça login antes de ativar o administrador.';
  end if;
  select lower(u.email),u.email_confirmed_at,u.is_anonymous
    into v_email,v_confirmed,v_anonymous
    from auth.users u where u.id=v_uid;
  if v_email is null or v_confirmed is null or coalesce(v_anonymous,true) then
    raise exception 'A conta deve ter e-mail confirmado e não pode ser anônima.';
  end if;
  if one_time_code is null or char_length(one_time_code) < 30 or char_length(one_time_code) > 128 then
    raise exception 'Código inválido.';
  end if;

  update private_museum.admin_activations a
  set used_at=now()
  where a.id=1 and a.used_at is null
    and a.email_sha256=encode(extensions.digest(
      convert_to(a.email_salt || '|' || v_email,'UTF8'),'sha256'),'hex')
    and a.code_sha256=encode(extensions.digest(
      convert_to(one_time_code,'UTF8'),'sha256'),'hex')
  returning a.used_at into v_claimed;

  if v_claimed is null then
    raise exception 'E-mail ou código incorreto, ou ativação já utilizada.';
  end if;
  insert into public.admins(user_id) values(v_uid)
  on conflict(user_id) do nothing;
  return true;
end;
$$;

revoke all on function private_museum.activate_admin_once(text)
  from PUBLIC, anon, authenticated;
grant execute on function private_museum.activate_admin_once(text) to authenticated;

create or replace function public.activate_museum_admin(one_time_code text)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  select private_museum.activate_admin_once(one_time_code);
$$;
revoke all on function public.activate_museum_admin(text) from PUBLIC,anon;
grant execute on function public.activate_museum_admin(text) to authenticated;
