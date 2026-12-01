
-- Galeria de usabilidade TIC-s: esquema separado da coleta formal.
-- Sem conta anônima obrigatória: visitantes só podem inserir dados consentidos,
-- jamais consultar nomes, respostas ou registros de terceiros.
create table if not exists public.gallery_artworks (
  id text primary key check (id ~ '^[a-z0-9-]{5,80}$'),
  title text not null check (char_length(btrim(title)) between 1 and 140),
  artist text not null default '',
  year_label text not null default '',
  image_url text not null check (image_url ~ '^https://'),
  image_path text,
  audio_path text,
  transcript text not null default '',
  position integer not null check (position between 1 and 9999),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.gallery_questions (
  id uuid primary key default gen_random_uuid(),
  artwork_id text not null references public.gallery_artworks(id) on delete restrict,
  prompt text not null check (char_length(btrim(prompt)) between 3 and 1000),
  options jsonb not null check (jsonb_typeof(options)='array' and jsonb_array_length(options) between 2 and 12),
  multiple boolean not null default true,
  position integer not null default 1 check (position between 1 and 9999),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.gallery_visits (
  id uuid primary key default gen_random_uuid(),
  display_name text check (display_name is null or char_length(display_name)<=80),
  consent_version text not null check (consent_version='piloto-v1'),
  consented boolean not null default false check (consented),
  consented_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create table if not exists public.gallery_answers (
  id uuid primary key default gen_random_uuid(),
  visit_id uuid not null references public.gallery_visits(id) on delete cascade,
  artwork_id text not null references public.gallery_artworks(id) on delete restrict,
  question_id uuid references public.gallery_questions(id) on delete set null,
  selections jsonb not null check (jsonb_typeof(selections)='array' and jsonb_array_length(selections) between 1 and 12 and char_length(selections::text)<=150),
  question_snapshot jsonb not null check (jsonb_typeof(question_snapshot)='object' and char_length(question_snapshot::text)<=5500),
  created_at timestamptz not null default now(),
  unique(visit_id,question_id)
);
create index if not exists gallery_answers_visit_time_idx on public.gallery_answers(visit_id,created_at);
create index if not exists gallery_answers_artwork_idx on public.gallery_answers(artwork_id);
create index if not exists gallery_visits_recent_idx on public.gallery_visits(created_at desc);
create index if not exists gallery_questions_order_idx on public.gallery_questions(artwork_id,position);
alter table public.gallery_artworks enable row level security;
alter table public.gallery_questions enable row level security;
alter table public.gallery_visits enable row level security;
alter table public.gallery_answers enable row level security;

create policy "gallery_artworks_visible" on public.gallery_artworks for select to anon,authenticated
  using (active or exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy "gallery_artworks_admin_write" on public.gallery_artworks for all to authenticated
  using (exists(select 1 from public.admins a where a.user_id=(select auth.uid())))
  with check (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy "gallery_questions_visible" on public.gallery_questions for select to anon,authenticated
  using ((active and exists(select 1 from public.gallery_artworks w where w.id=artwork_id and w.active))
     or exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy "gallery_questions_admin_write" on public.gallery_questions for all to authenticated
  using (exists(select 1 from public.admins a where a.user_id=(select auth.uid())))
  with check (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy "gallery_visits_consent_insert" on public.gallery_visits for insert to anon,authenticated
  with check (consented and consent_version='piloto-v1');
create policy "gallery_visits_admin_read" on public.gallery_visits for select to authenticated
  using (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy "gallery_visits_admin_delete" on public.gallery_visits for delete to authenticated
  using (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy "gallery_answers_public_insert" on public.gallery_answers for insert to anon,authenticated
  with check (
    exists(select 1 from public.gallery_artworks w where w.id=artwork_id and w.active)
    and exists(select 1 from public.gallery_questions q where q.id=question_id and q.artwork_id=artwork_id and q.active)
  );
create policy "gallery_answers_admin_read" on public.gallery_answers for select to authenticated
  using (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
revoke all on public.gallery_artworks, public.gallery_questions, public.gallery_visits, public.gallery_answers from anon,authenticated;
grant select on public.gallery_artworks,public.gallery_questions to anon,authenticated;
grant insert on public.gallery_visits,public.gallery_answers to anon,authenticated;
grant insert,update,delete on public.gallery_artworks,public.gallery_questions to authenticated;
grant select,delete on public.gallery_visits to authenticated;
grant select on public.gallery_answers to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('gallery-images','gallery-images',true,15728640,array['image/jpeg','image/png','image/webp']),
 ('gallery-audio','gallery-audio',true,41943040,array['audio/mpeg','audio/mp4','audio/ogg','audio/wav','audio/x-wav','audio/webm'])
on conflict(id) do nothing;
create policy "gallery_media_admin_select" on storage.objects for select to authenticated
  using (bucket_id in ('gallery-images','gallery-audio') and exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy "gallery_media_admin_insert" on storage.objects for insert to authenticated
  with check (bucket_id in ('gallery-images','gallery-audio') and exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy "gallery_media_admin_update" on storage.objects for update to authenticated
  using (bucket_id in ('gallery-images','gallery-audio') and exists(select 1 from public.admins a where a.user_id=(select auth.uid())))
  with check (bucket_id in ('gallery-images','gallery-audio') and exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy "gallery_media_admin_delete" on storage.objects for delete to authenticated
  using (bucket_id in ('gallery-images','gallery-audio') and exists(select 1 from public.admins a where a.user_id=(select auth.uid())));

insert into public.gallery_artworks(id,title,artist,year_label,image_url,position,active)
select elem->>'id',elem->>'title',elem->>'artist',elem->>'year_label',elem->>'image_url',(elem->>'position')::int,true
from jsonb_array_elements($art$[{"id":"obra-01","title":"As Duas Fridas","artist":"Frida Kahlo","year_label":"1939","image_url":"https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-01.jpg","position":1},{"id":"obra-02","title":"American Gothic","artist":"Grant Wood","year_label":"1930","image_url":"https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-02.jpg","position":2},{"id":"obra-03","title":"Duas Amigas","artist":"Ismael Nery","year_label":"c. 1925","image_url":"https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-03.jpg","position":3},{"id":"obra-04","title":"As Duas Irmãs","artist":"Théodore Chassériau","year_label":"1843","image_url":"https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-04.jpg","position":4},{"id":"obra-05","title":"Duas Mulheres na Cidade","artist":"Emiliano Di Cavalcanti","year_label":"1930","image_url":"https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-05.jpg","position":5},{"id":"obra-06","title":"Duas Figuras","artist":"Ernesto de Fiori","year_label":"","image_url":"https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-06.jpg","position":6},{"id":"obra-07","title":"Duas Amigas","artist":"Ernesto de Fiori","year_label":"1943","image_url":"https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-07.jpg","position":7},{"id":"obra-08","title":"Mulheres (Elegância)","artist":"Emiliano Di Cavalcanti","year_label":"década de 1920","image_url":"https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-08.jpg","position":8},{"id":"obra-09","title":"Duas Mulheres (óleo sobre tela)","artist":"Emiliano Di Cavalcanti","year_label":"","image_url":"https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-09.jpg","position":9},{"id":"obra-10","title":"Les deux soeurs","artist":"Pierre-Auguste Renoir","year_label":"c. 1890–1895","image_url":"https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-10.jpg","position":10},{"id":"obra-11","title":"Dos Mujeres (Salvadora y Herminia)","artist":"Frida Kahlo","year_label":"1928","image_url":"https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-11.jpg","position":11},{"id":"obra-12","title":"Jeunes filles lisant","artist":"Pierre-Auguste Renoir","year_label":"1889","image_url":"https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-12.jpg","position":12},{"id":"obra-13","title":"La Lecture","artist":"Pierre-Auguste Renoir","year_label":"","image_url":"https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-13.jpg","position":13},{"id":"obra-14","title":"Duas Mulheres","artist":"Ismael Nery","year_label":"1926","image_url":"https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-14.jpg","position":14},{"id":"obra-15","title":"As Irmãs","artist":"Ismael Nery","year_label":"1924","image_url":"https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-15.jpg","position":15},{"id":"obra-16","title":"Sem título (arquivo Ismael Nery)","artist":"Ismael Nery","year_label":"","image_url":"https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-16.jpg","position":16},{"id":"obra-17","title":"Meninas","artist":"Georgina de Albuquerque","year_label":"","image_url":"https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-17.jpg","position":17},{"id":"obra-18","title":"O Casal Arnolfini","artist":"Jan van Eyck","year_label":"1434","image_url":"https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-18.jpg","position":18},{"id":"obra-19","title":"Quando te casarás?","artist":"Paul Gauguin","year_label":"1892","image_url":"https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-19.jpg","position":19},{"id":"obra-20","title":"A Família Kieseritzky","artist":"Hermann Eduard Hartmann","year_label":"1853","image_url":"https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-20.jpg","position":20},{"id":"obra-21","title":"Two Women in an Italian Landscape","artist":"Miner Kilbourne Kellogg","year_label":"1854","image_url":"https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-21.jpg","position":21},{"id":"obra-22","title":"The Wizard (O Mago)","artist":"Edward Burne-Jones","year_label":"1896–1898","image_url":"https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-22.jpg","position":22},{"id":"obra-23","title":"Charlotte e Sarah Carteret-Hardy","artist":"Thomas Lawrence","year_label":"1801","image_url":"https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-23.jpg","position":23},{"id":"obra-24","title":"Duas Mulheres num Interior","artist":"Emiliano Di Cavalcanti","year_label":"1967","image_url":"https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-24.jpg","position":24},{"id":"obra-25","title":"Duas Mulheres","artist":"Emiliano Di Cavalcanti","year_label":"1962","image_url":"https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-25.jpg","position":25},{"id":"obra-26","title":"Two Sisters (On the Terrace)","artist":"Pierre-Auguste Renoir","year_label":"","image_url":"https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-26.jpg","position":26},{"id":"obra-27","title":"Rosa e Azul","artist":"Pierre-Auguste Renoir","year_label":"","image_url":"https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-27.jpg","position":27},{"id":"obra-28","title":"The Daughters of Durand-Ruel","artist":"Pierre-Auguste Renoir","year_label":"1882","image_url":"https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-28.jpg","position":28}]$art$::jsonb) elem
on conflict(id) do nothing;
insert into public.gallery_questions(artwork_id,prompt,options,multiple,position,active)
select w.id,'O que você conseguiu imaginar melhor na obra?',$opts$[{"code":"A","text":"A pessoa, o objeto ou a cena principal bem no centro da atenção"},{"code":"B","text":"O lugar ou o fundo onde a cena acontece"},{"code":"C","text":"As cores e o brilho (se a obra é clara, escura, colorida ou sem cor)"},{"code":"D","text":"As formas, linhas ou o jeito como a obra foi feita (pinceladas, texturas, materiais)"},{"code":"E","text":"As expressões do rosto, o olhar ou a posição do corpo de quem aparece"},{"code":"F","text":"O movimento ou a sensação de que algo está acontecendo na cena"},{"code":"G","text":"Imaginei partes soltas, mas foi difícil juntar tudo na cabeça"},{"code":"H","text":"Não consegui imaginar bem como a obra é","exclusive":true}]$opts$::jsonb,true,1,true
from public.gallery_artworks w
where not exists(select 1 from public.gallery_questions q where q.artwork_id=w.id);
