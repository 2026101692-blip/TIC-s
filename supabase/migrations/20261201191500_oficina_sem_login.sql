-- A oficina aceita participantes sem autenticação de usuário, sem nomes ou emails.
-- Um UUID aleatório funciona como chave de retomada no navegador. Não aparece em relatórios.
-- Os RPCs abaixo expõem somente as três operações necessárias, com validação de sequência.

alter table public.workshop_sessions alter column owner_id drop not null;

grant select on public.workshop_stages, public.workshop_questions to anon;
create policy workshop_stages_guest_read on public.workshop_stages
  for select to anon using (active);
create policy workshop_questions_guest_read on public.workshop_questions
  for select to anon using (active);

create or replace function public.workshop_start_guest()
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  if auth.uid() is not null then
    raise exception 'A oficina usa participação sem conta de usuário.';
  end if;
  if (select count(*) from public.workshop_stages where active and audio_path is not null) <> 3
      or not exists(select 1 from public.workshop_questions where active)
      or not exists(select 1 from public.gallery_artworks where active)
      or not exists(select 1 from public.workshop_settings where correct_artwork_id is not null) then
    raise exception 'A oficina ainda não está liberada pelo apresentador.';
  end if;
  insert into public.workshop_sessions(owner_id,consent_version)
    values (null,'oficina-v3-sem-identificacao')
    returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.workshop_resume_guest(p_session_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is not null then
    raise exception 'A oficina usa participação sem conta de usuário.';
  end if;
  if p_session_id is null or not exists(
    select 1 from public.workshop_sessions
    where id=p_session_id and owner_id is null
  ) then return null; end if;
  return jsonb_build_object(
    'answers',coalesce((
      select jsonb_agg(a.stage order by a.created_at) from public.workshop_answers a
      where a.session_id=p_session_id
    ),'[]'::jsonb),
    'guesses',coalesce((
      select jsonb_agg(g.stage order by g.created_at) from public.workshop_guesses g
      where g.session_id=p_session_id
    ),'[]'::jsonb)
  );
end;
$$;

create or replace function public.workshop_submit_answers_guest(
  p_session_id uuid,p_stage text,p_answers jsonb,p_media_mode text
)
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is not null then
    raise exception 'A oficina usa participação sem conta de usuário.';
  end if;
  if p_session_id is null or not exists(
    select 1 from public.workshop_sessions where id=p_session_id and owner_id is null
  ) then raise exception 'Sessão de participação inválida.'; end if;
  if not exists(
    select 1 from public.workshop_stages where stage=p_stage and active
  ) then raise exception 'Etapa da oficina não liberada.'; end if;
  if p_stage='chatgpt' and not exists(
    select 1 from public.workshop_guesses
    where session_id=p_session_id and stage='colega'
  ) then raise exception 'Conclua a escuta anterior primeiro.'; end if;
  if p_stage='museologica' and not exists(
    select 1 from public.workshop_guesses
    where session_id=p_session_id and stage='chatgpt'
  ) then raise exception 'Conclua a escuta anterior primeiro.'; end if;
  insert into public.workshop_answers(session_id,stage,answers,media_mode)
    values(p_session_id,p_stage,p_answers,p_media_mode);
  return true;
end;
$$;

create or replace function public.workshop_submit_guess_guest(
  p_session_id uuid,p_stage text,p_artwork_id text
)
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is not null then
    raise exception 'A oficina usa participação sem conta de usuário.';
  end if;
  if p_session_id is null or not exists(
    select 1 from public.workshop_sessions where id=p_session_id and owner_id is null
  ) then raise exception 'Sessão de participação inválida.'; end if;
  if not exists(
    select 1 from public.workshop_answers where session_id=p_session_id and stage=p_stage
  ) then raise exception 'Responda ao questionário antes de escolher a obra.'; end if;
  if not exists(
    select 1 from public.gallery_artworks where id=p_artwork_id and active
  ) then raise exception 'Obra não disponível para escolha.'; end if;
  insert into public.workshop_guesses(session_id,stage,artwork_id)
    values(p_session_id,p_stage,p_artwork_id);
  return true;
end;
$$;

revoke all on function public.workshop_start_guest() from public,anon,authenticated;
revoke all on function public.workshop_resume_guest(uuid) from public,anon,authenticated;
revoke all on function public.workshop_submit_answers_guest(uuid,text,jsonb,text) from public,anon,authenticated;
revoke all on function public.workshop_submit_guess_guest(uuid,text,text) from public,anon,authenticated;
grant execute on function public.workshop_start_guest() to anon;
grant execute on function public.workshop_resume_guest(uuid) to anon;
grant execute on function public.workshop_submit_answers_guest(uuid,text,jsonb,text) to anon;
grant execute on function public.workshop_submit_guess_guest(uuid,text,text) to anon;

comment on column public.workshop_sessions.owner_id is
  'Nulo para participantes sem login; somente logins legados utilizam auth.users.';
