-- Oficina TIC-s: três audiodescrições, questionário e identificação da obra.
-- O gabarito é mantido fora das tabelas acessíveis ao participante.
create table if not exists public.workshop_settings (
  singleton smallint primary key default 1 check (singleton=1),
  correct_artwork_id text references public.gallery_artworks(id) on delete restrict,
  updated_at timestamptz not null default now()
);
insert into public.workshop_settings(singleton) values (1) on conflict do nothing;

create table if not exists public.workshop_stages (
  stage text primary key check (stage in ('colega','chatgpt','museologica')),
  position smallint not null unique check (position between 1 and 3),
  label text not null,
  audio_path text,
  transcript text not null default '',
  active boolean not null default false,
  updated_at timestamptz not null default now(),
  constraint workshop_stage_audio_required_when_active check (not active or audio_path is not null)
);
insert into public.workshop_stages(stage,position,label) values
  ('colega',1,'Audiodescrição do colega'),
  ('chatgpt',2,'Audiodescrição com ChatGPT'),
  ('museologica',3,'Audiodescrição museológica')
on conflict(stage) do nothing;

create table if not exists public.workshop_questions (
  id uuid primary key default gen_random_uuid(),
  prompt text not null check (char_length(trim(prompt)) between 5 and 1000),
  options jsonb not null check (
    jsonb_typeof(options)='array' and jsonb_array_length(options) between 2 and 12
    and char_length(options::text)<=6000
  ),
  multiple boolean not null default true,
  position smallint not null default 1,
  active boolean not null default true
);
insert into public.workshop_questions(prompt,options,multiple,position)
select 'O que você conseguiu imaginar melhor na obra?',
  $opts$[
    {"code":"A","text":"A pessoa, o objeto ou a cena principal bem no centro da atenção"},
    {"code":"B","text":"O lugar ou o fundo onde a cena acontece"},
    {"code":"C","text":"As cores e o brilho (se a obra é clara, escura, colorida ou sem cor)"},
    {"code":"D","text":"As formas, linhas ou o jeito como a obra foi feita (pinceladas, texturas, materiais)"},
    {"code":"E","text":"As expressões do rosto, o olhar ou a posição do corpo de quem aparece"},
    {"code":"F","text":"O movimento ou a sensação de que algo está acontecendo na cena"},
    {"code":"G","text":"Imaginei partes soltas, mas foi difícil juntar tudo na cabeça"},
    {"code":"H","text":"Não consegui imaginar bem como a obra é","exclusive":true}
  ]$opts$::jsonb,true,1
where not exists(select 1 from public.workshop_questions);

create table if not exists public.workshop_sessions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null check (char_length(trim(display_name)) between 1 and 80),
  consented_at timestamptz not null default now(),
  consent_version text not null default 'oficina-v1',
  created_at timestamptz not null default now()
);

create table if not exists public.workshop_answers (
  session_id uuid not null references public.workshop_sessions(id) on delete cascade,
  stage text not null references public.workshop_stages(stage),
  answers jsonb not null check (
    jsonb_typeof(answers)='array' and jsonb_array_length(answers) between 1 and 10
    and char_length(answers::text)<=25000
  ),
  media_mode text not null check(media_mode in ('audio','transcript')),
  created_at timestamptz not null default now(),
  primary key (session_id,stage)
);

create table if not exists public.workshop_guesses (
  session_id uuid not null references public.workshop_sessions(id) on delete cascade,
  stage text not null references public.workshop_stages(stage),
  artwork_id text not null references public.gallery_artworks(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (session_id,stage)
);
create index if not exists workshop_sessions_time_idx on public.workshop_sessions(created_at desc);
create index if not exists workshop_guesses_stage_idx on public.workshop_guesses(stage,artwork_id);

alter table public.workshop_settings enable row level security;
alter table public.workshop_stages enable row level security;
alter table public.workshop_questions enable row level security;
alter table public.workshop_sessions enable row level security;
alter table public.workshop_answers enable row level security;
alter table public.workshop_guesses enable row level security;

revoke all on public.workshop_settings,public.workshop_stages,public.workshop_questions,
  public.workshop_sessions,public.workshop_answers,public.workshop_guesses from anon,authenticated;
grant select,update on public.workshop_settings to authenticated;
grant select,update on public.workshop_stages to authenticated;
grant select,insert,update,delete on public.workshop_questions to authenticated;
grant select,insert,delete on public.workshop_sessions to authenticated;
grant select,insert on public.workshop_answers,public.workshop_guesses to authenticated;

create policy workshop_settings_admin on public.workshop_settings for all to authenticated
  using (exists(select 1 from public.admins a where a.user_id=(select auth.uid())))
  with check (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));

create policy workshop_stages_public on public.workshop_stages for select to authenticated
  using (active or exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy workshop_stages_admin_update on public.workshop_stages for update to authenticated
  using (exists(select 1 from public.admins a where a.user_id=(select auth.uid())))
  with check (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));

create policy workshop_questions_public on public.workshop_questions for select to authenticated
  using (active or exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy workshop_questions_admin_insert on public.workshop_questions for insert to authenticated
  with check (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy workshop_questions_admin_update on public.workshop_questions for update to authenticated
  using (exists(select 1 from public.admins a where a.user_id=(select auth.uid())))
  with check (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy workshop_questions_admin_delete on public.workshop_questions for delete to authenticated
  using (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));

create policy workshop_sessions_owner_read on public.workshop_sessions for select to authenticated
  using (owner_id=(select auth.uid()));
create policy workshop_sessions_admin_read on public.workshop_sessions for select to authenticated
  using (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy workshop_sessions_owner_insert on public.workshop_sessions for insert to authenticated
  with check (
    owner_id=(select auth.uid())
    and (select count(*) from public.workshop_stages where active and audio_path is not null)=3
    and exists(select 1 from public.workshop_questions where active)
  );
create policy workshop_sessions_admin_delete on public.workshop_sessions for delete to authenticated
  using (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));

create policy workshop_answers_owner_read on public.workshop_answers for select to authenticated
  using (exists(select 1 from public.workshop_sessions s
    where s.id=session_id and s.owner_id=(select auth.uid())));
create policy workshop_answers_admin_read on public.workshop_answers for select to authenticated
  using (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy workshop_answers_owner_insert on public.workshop_answers for insert to authenticated
  with check (
    exists(select 1 from public.workshop_sessions s where s.id=session_id and s.owner_id=(select auth.uid()))
    and exists(select 1 from public.workshop_stages t where t.stage=stage and t.active)
    and (stage='colega'
      or (stage='chatgpt' and exists(select 1 from public.workshop_guesses g
        where g.session_id=session_id and g.stage='colega'))
      or (stage='museologica' and exists(select 1 from public.workshop_guesses g
        where g.session_id=session_id and g.stage='chatgpt')))
  );

create policy workshop_guesses_owner_read on public.workshop_guesses for select to authenticated
  using (exists(select 1 from public.workshop_sessions s
    where s.id=session_id and s.owner_id=(select auth.uid())));
create policy workshop_guesses_admin_read on public.workshop_guesses for select to authenticated
  using (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy workshop_guesses_owner_insert on public.workshop_guesses for insert to authenticated
  with check (
    exists(select 1 from public.workshop_sessions s where s.id=session_id and s.owner_id=(select auth.uid()))
    and exists(select 1 from public.workshop_answers a
      where a.session_id=session_id and a.stage=stage)
    and exists(select 1 from public.gallery_artworks w where w.id=artwork_id and w.active)
  );

-- Impede respostas vazias, códigos inválidos e respostas exclusivas misturadas.
create or replace function public.validate_workshop_answers() returns trigger
language plpgsql set search_path = public as $$
declare
  q record;
  item jsonb;
  picked jsonb;
  total integer;
begin
  select count(*) into total from public.workshop_questions where active;
  if total<>jsonb_array_length(new.answers) then
    raise exception 'Responda a todas as perguntas da oficina.';
  end if;
  for q in select * from public.workshop_questions where active loop
    select x.value into item from jsonb_array_elements(new.answers) x(value)
      where x.value->>'question_id'=q.id::text;
    if item is null then raise exception 'Pergunta obrigatória não encontrada.'; end if;
    picked := item->'selections';
    if jsonb_typeof(picked)<>'array' or jsonb_array_length(picked)<1 then
      raise exception 'Selecione ao menos uma alternativa em cada pergunta.';
    end if;
    if not q.multiple and jsonb_array_length(picked)<>1 then
      raise exception 'Essa pergunta permite apenas uma resposta.';
    end if;
    if exists(
      select 1 from jsonb_array_elements_text(picked) c(code)
      where not exists(select 1 from jsonb_array_elements(q.options) o
        where o->>'code'=c.code)
    ) then raise exception 'Alternativa não cadastrada.'; end if;
    if jsonb_array_length(picked)>1 and exists(
      select 1 from jsonb_array_elements_text(picked) c(code)
      join jsonb_array_elements(q.options) o on o->>'code'=c.code
      where coalesce((o->>'exclusive')::boolean,false)
    ) then raise exception 'A opção exclusiva deve ser selecionada sozinha.'; end if;
    if (select count(distinct code) from jsonb_array_elements_text(picked) c(code))
      <>jsonb_array_length(picked) then
      raise exception 'Alternativa repetida.';
    end if;
    item := null;
  end loop;
  return new;
end $$;
create trigger workshop_validate_answers before insert on public.workshop_answers
  for each row execute function public.validate_workshop_answers();

-- A estrutura da oficina não muda depois que a primeira pessoa começar:
-- garante comparação entre os três métodos nas mesmas condições.
create or replace function public.guard_workshop_setup() returns trigger
language plpgsql set search_path=public as $$
begin
  if exists(select 1 from public.workshop_sessions limit 1) then
    raise exception 'A oficina já recebeu participantes. Preserve a configuração para manter a pesquisa comparável.';
  end if;
  return coalesce(new,old);
end $$;
create trigger workshop_settings_guard before update or delete on public.workshop_settings
  for each row execute function public.guard_workshop_setup();
create trigger workshop_stages_guard before update or delete on public.workshop_stages
  for each row execute function public.guard_workshop_setup();
create trigger workshop_questions_guard before insert or update or delete on public.workshop_questions
  for each row execute function public.guard_workshop_setup();

-- Áudios públicos enquanto a oficina ocorre: nomes aleatórios não identificam a obra.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('workshop-audio','workshop-audio',true,41943040,
  array['audio/mpeg','audio/mp4','audio/ogg','audio/wav','audio/x-wav','audio/webm'])
on conflict(id) do nothing;
create policy workshop_audio_admin_select on storage.objects for select to authenticated
  using (bucket_id='workshop-audio' and exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy workshop_audio_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id='workshop-audio' and exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy workshop_audio_admin_delete on storage.objects for delete to authenticated
  using (bucket_id='workshop-audio' and exists(select 1 from public.admins a where a.user_id=(select auth.uid())));