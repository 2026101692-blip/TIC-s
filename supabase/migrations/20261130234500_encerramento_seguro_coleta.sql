-- Permite encerramento seguro de coleta sem modificar respostas anteriores.
-- Exposições encerradas deixam de aceitar novos participantes.
-- Sessões já iniciadas podem continuar e retomar a experiência.
begin;
alter table public.exhibitions add column if not exists closed_at timestamptz;
alter table public.exhibitions drop constraint if exists exhibitions_status_check;
alter table public.exhibitions add constraint exhibitions_status_check
  check (status in ('draft','published','closed'));

create or replace function public.guard_exhibition_publication()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- Encerramento permite parar novas inscrições sem adulterar dados existentes.
  if old.status='closed' and new is distinct from old then
    raise exception 'Uma exposição encerrada não pode ser reaberta ou editada.';
  end if;
  if new.status='closed' and old.status='published' then
    if (to_jsonb(new)-'status'-'closed_at') is distinct from (to_jsonb(old)-'status'-'closed_at') then
      raise exception 'Ao encerrar uma exposição, não altere campos de pesquisa.';
    end if;
    new.closed_at:=coalesce(old.closed_at,now());
    return new;
  end if;
  if new.status='closed' then
    raise exception 'Somente uma exposição publicada pode ser encerrada.';
  end if;
  if exists (select 1 from public.participant_sessions s where s.exhibition_id=old.id)
    and new is distinct from old then
    raise exception 'Não é permitido alterar uma exposição com participantes. Encerre a coleta e crie outra versão.';
  end if;
  if new.status='published' and old.status<>'published' then
    if char_length(btrim(new.consent_text))<80 then
      raise exception 'Preencha um termo de consentimento de ao menos 80 caracteres.';
    end if;
    if not exists(select 1 from public.artworks w where w.exhibition_id=new.id) then
      raise exception 'Cadastre pelo menos uma obra antes de publicar.';
    end if;
    if exists(
      select 1 from public.artworks w
      left join public.artwork_audio a on a.artwork_id=w.id
      where w.exhibition_id=new.id and (a.audio_path is null or a.audio_path='')
    ) then
      raise exception 'Todas as obras precisam de audiodescrição cadastrada.';
    end if;
    if not exists(select 1 from public.questions q where q.exhibition_id=new.id and q.phase='before')
      or not exists(select 1 from public.questions q where q.exhibition_id=new.id and q.phase='after') then
      raise exception 'É necessária pelo menos uma pergunta antes e outra depois do áudio.';
    end if;
  end if;
  return new;
end $$;

create policy exhibitions_closed_session_read on public.exhibitions
  for select to authenticated
  using (
    status='closed' and exists(
      select 1 from public.participant_sessions s
      where s.exhibition_id=exhibitions.id and s.owner_id=(select auth.uid())
    )
  );
create policy artworks_closed_session_read on public.artworks
  for select to authenticated
  using (
    exists(
      select 1 from public.exhibitions e
      join public.participant_sessions s on s.exhibition_id=e.id
      where e.id=artworks.exhibition_id and e.status='closed'
        and s.owner_id=(select auth.uid())
    )
  );
create policy questions_closed_session_read on public.questions
  for select to authenticated
  using (
    exists(
      select 1 from public.exhibitions e
      join public.participant_sessions s on s.exhibition_id=e.id
      where e.id=questions.exhibition_id and e.status='closed'
        and s.owner_id=(select auth.uid())
    )
  );
commit;
