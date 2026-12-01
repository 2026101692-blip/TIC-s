
-- Correção das políticas RLS: visitantes anônimos não consultam public.admins.
drop policy if exists "gallery_artworks_visible" on public.gallery_artworks;
drop policy if exists "gallery_questions_visible" on public.gallery_questions;

create policy "gallery_artworks_anon_read" on public.gallery_artworks
for select to anon using (active);

create policy "gallery_artworks_authenticated_read" on public.gallery_artworks
for select to authenticated
using (active or exists(select 1 from public.admins a where a.user_id=(select auth.uid())));

create policy "gallery_questions_anon_read" on public.gallery_questions
for select to anon
using (active and exists (select 1 from public.gallery_artworks w where w.id=artwork_id and w.active));

create policy "gallery_questions_authenticated_read" on public.gallery_questions
for select to authenticated
using ((active and exists(select 1 from public.gallery_artworks w where w.id=artwork_id and w.active))
  or exists(select 1 from public.admins a where a.user_id=(select auth.uid())));

create index if not exists gallery_answers_question_idx on public.gallery_answers(question_id);
