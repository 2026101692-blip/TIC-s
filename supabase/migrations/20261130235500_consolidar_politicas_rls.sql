-- Consolidar políticas SELECT/DELETE permissivas sem ampliar acesso.
-- Mantém: acesso público às exposições publicadas; leitura de sessões
-- próprias; áudio acessível somente após resposta inicial; ADM autorizado.
begin;

drop policy if exists exhibitions_published_read on public.exhibitions;
drop policy if exists exhibitions_admin_read on public.exhibitions;
drop policy if exists exhibitions_closed_session_read on public.exhibitions;
create policy exhibitions_anon_read on public.exhibitions
  for select to anon using (status='published');
create policy exhibitions_authenticated_read on public.exhibitions
  for select to authenticated using (
    status='published'
    or exists(select 1 from public.admins a where a.user_id=(select auth.uid()))
    or (status='closed' and exists(
      select 1 from public.participant_sessions s
      where s.exhibition_id=exhibitions.id and s.owner_id=(select auth.uid())
    ))
  );

drop policy if exists artworks_published_read on public.artworks;
drop policy if exists artworks_admin_read on public.artworks;
drop policy if exists artworks_closed_session_read on public.artworks;
create policy artworks_anon_read on public.artworks
  for select to anon using (
    exists(select 1 from public.exhibitions e
      where e.id=artworks.exhibition_id and e.status='published')
  );
create policy artworks_authenticated_read on public.artworks
  for select to authenticated using (
    exists(select 1 from public.admins a where a.user_id=(select auth.uid()))
    or exists(select 1 from public.exhibitions e
      where e.id=artworks.exhibition_id and e.status='published')
    or exists(select 1 from public.exhibitions e
      join public.participant_sessions s on s.exhibition_id=e.id
      where e.id=artworks.exhibition_id and e.status='closed'
        and s.owner_id=(select auth.uid()))
  );

drop policy if exists questions_published_read on public.questions;
drop policy if exists questions_admin_read on public.questions;
drop policy if exists questions_closed_session_read on public.questions;
create policy questions_anon_read on public.questions
  for select to anon using (
    exists(select 1 from public.exhibitions e
      where e.id=questions.exhibition_id and e.status='published')
  );
create policy questions_authenticated_read on public.questions
  for select to authenticated using (
    exists(select 1 from public.admins a where a.user_id=(select auth.uid()))
    or exists(select 1 from public.exhibitions e
      where e.id=questions.exhibition_id and e.status='published')
    or exists(select 1 from public.exhibitions e
      join public.participant_sessions s on s.exhibition_id=e.id
      where e.id=questions.exhibition_id and e.status='closed'
        and s.owner_id=(select auth.uid()))
  );

drop policy if exists artwork_audio_admin_read on public.artwork_audio;
drop policy if exists artwork_audio_after_first_answer on public.artwork_audio;
create policy artwork_audio_authenticated_read on public.artwork_audio
  for select to authenticated using (
    exists(select 1 from public.admins a where a.user_id=(select auth.uid()))
    or exists(select 1 from public.responses r
      where r.artwork_id=artwork_audio.artwork_id and r.phase='before'
        and r.owner_id=(select auth.uid()))
  );

drop policy if exists sessions_owner_read on public.participant_sessions;
drop policy if exists sessions_admin_read on public.participant_sessions;
create policy sessions_authenticated_read on public.participant_sessions
  for select to authenticated using (
    owner_id=(select auth.uid())
    or exists(select 1 from public.admins a where a.user_id=(select auth.uid()))
  );
drop policy if exists sessions_owner_delete on public.participant_sessions;
drop policy if exists sessions_admin_delete on public.participant_sessions;
create policy sessions_authenticated_delete on public.participant_sessions
  for delete to authenticated using (
    owner_id=(select auth.uid())
    or exists(select 1 from public.admins a where a.user_id=(select auth.uid()))
  );

drop policy if exists responses_owner_read on public.responses;
drop policy if exists responses_admin_read on public.responses;
create policy responses_authenticated_read on public.responses
  for select to authenticated using (
    owner_id=(select auth.uid())
    or exists(select 1 from public.admins a where a.user_id=(select auth.uid()))
  );
commit;
