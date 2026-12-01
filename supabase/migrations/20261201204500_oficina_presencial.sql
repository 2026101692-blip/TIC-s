-- A oficina também aceita audiodescrição realizada ao vivo, sem arquivo de áudio.
alter table public.workshop_stages
  drop constraint if exists workshop_stage_audio_required_when_active;
alter table public.workshop_answers
  drop constraint if exists workshop_answers_media_mode_check;
alter table public.workshop_answers
  add constraint workshop_answers_media_mode_check
  check (media_mode in ('audio','transcript','live'));

-- Mantém os mesmos limites de acesso do RPC original.
-- O gabarito pode ser informado depois; não impede a coleta presencial.
create or replace function workshop_internal.workshop_start_guest()
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  if auth.uid() is not null then
    raise exception 'A oficina usa participação sem conta de usuário.';
  end if;
  if (select count(*) from public.workshop_stages where active) <> 3
      or not exists(select 1 from public.workshop_questions where active)
      or not exists(select 1 from public.gallery_artworks where active) then
    raise exception 'A oficina ainda não está liberada pelo apresentador.';
  end if;
  insert into public.workshop_sessions(owner_id,consent_version)
    values (null,'oficina-v3-sem-identificacao')
    returning id into v_id;
  return v_id;
end;
$$;

-- Protege o gabarito após a coleta, mas permite defini-lo uma única vez
-- se a oficina foi iniciada sem obra correta cadastrada.
create or replace function public.guard_workshop_target()
returns trigger language plpgsql set search_path = '' as $$
begin
  if TG_OP = 'DELETE' then
    if exists(select 1 from public.workshop_sessions) then
      raise exception 'Não é possível excluir a configuração após a primeira participação.';
    end if;
    return old;
  end if;
  if exists(select 1 from public.workshop_sessions)
      and (old.correct_artwork_id is not null or new.correct_artwork_id is null) then
    raise exception 'O gabarito já está fixado para preservar a pesquisa.';
  end if;
  if new.correct_artwork_id is not null and not exists(
    select 1 from public.gallery_artworks where id=new.correct_artwork_id and active
  ) then
    raise exception 'Escolha uma obra disponível no acervo.';
  end if;
  return new;
end;
$$;
drop trigger workshop_settings_guard on public.workshop_settings;
create trigger workshop_settings_guard before update or delete on public.workshop_settings
  for each row execute function public.guard_workshop_target();

-- O pedido é liberar agora, sem áudios nem gabarito fictício.
-- Nunca reabre ou altera uma configuração de coleta já iniciada.
update public.workshop_stages set active=true
where not active and not exists(select 1 from public.workshop_sessions);
