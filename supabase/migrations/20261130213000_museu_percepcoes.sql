-- TIC-s — Museu de Percepções
-- Executar uma única vez no SQL Editor de um projeto Supabase exclusivo para a pesquisa.
-- NÃO incluir usuários, nomes, respostas ou chaves secretas neste repositório.
-- O controle de acesso é feito pelo servidor (RLS), nunca por um botão no navegador.
begin;

create extension if not exists pgcrypto;

create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.exhibitions (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 3 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{2,90}$'),
  intro text not null default '',
  consent_text text not null default '',
  consent_version text not null default 'v1',
  status text not null default 'draft' check (status in ('draft','published')),
  created_at timestamptz not null default now()
);

create table if not exists public.artworks (
  id uuid primary key default gen_random_uuid(),
  exhibition_id uuid not null references public.exhibitions(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 140),
  image_path text not null check (char_length(image_path) > 3),
  position integer not null check (position between 1 and 999),
  created_at timestamptz not null default now()
);

create table if not exists public.artwork_audio (
  artwork_id uuid primary key references public.artworks(id) on delete cascade,
  audio_path text not null check (char_length(audio_path) > 3),
  transcript text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  exhibition_id uuid not null references public.exhibitions(id) on delete cascade,
  phase text not null check (phase in ('before','after')),
  prompt text not null check (char_length(btrim(prompt)) between 3 and 1000),
  options jsonb not null check (
    jsonb_typeof(options) = 'array'
    and jsonb_array_length(options) between 2 and 12
  ),
  multiple boolean not null default true,
  position integer not null default 1 check (position between 1 and 999),
  created_at timestamptz not null default now()
);

create table if not exists public.participant_sessions (
  id uuid primary key default gen_random_uuid(),
  exhibition_id uuid not null references public.exhibitions(id) on delete restrict,
  owner_id uuid not null references auth.users(id) on delete restrict,
  display_name text check (display_name is null or char_length(display_name) <= 100),
  consent_version text not null,
  consented_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.responses (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.participant_sessions(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete restrict,
  artwork_id uuid not null references public.artworks(id) on delete restrict,
  phase text not null check (phase in ('before','after')),
  answers jsonb not null check (jsonb_typeof(answers)='array' and jsonb_array_length(answers)>0),
  media_mode text check (
    (phase='before' and media_mode is null)
    or (phase='after' and media_mode in ('audio','transcript'))
  ),
  created_at timestamptz not null default now(),
  unique (session_id,artwork_id,phase)
);

create index if not exists idx_artworks_exhibition on public.artworks(exhibition_id,position);
create index if not exists idx_questions_exhibition on public.questions(exhibition_id,phase,position);
create index if not exists idx_sessions_exhibition on public.participant_sessions(exhibition_id,created_at);
create index if not exists idx_sessions_owner on public.participant_sessions(owner_id);
create index if not exists idx_responses_session on public.responses(session_id,created_at);
create index if not exists idx_responses_artwork on public.responses(artwork_id,phase);

-- Por padrão ninguém pode se conceder acesso administrativo.
revoke all on public.admins from anon,authenticated;
grant select on public.admins to authenticated;

-- A Data API exige GRANT além das políticas RLS.
grant select on public.exhibitions,public.artworks,public.questions to anon,authenticated;
grant insert,update,delete on public.exhibitions,public.artworks,public.questions to authenticated;
grant select,insert,update,delete on public.artwork_audio to authenticated;
grant select,insert on public.participant_sessions,public.responses to authenticated;
-- Exclusão de sessão permite retirada do consentimento e apaga respostas em cascata.
grant delete on public.participant_sessions to authenticated;

alter table public.admins enable row level security;
alter table public.exhibitions enable row level security;
alter table public.artworks enable row level security;
alter table public.artwork_audio enable row level security;
alter table public.questions enable row level security;
alter table public.participant_sessions enable row level security;
alter table public.responses enable row level security;

create policy admins_own_read on public.admins
  for select to authenticated using (user_id=(select auth.uid()));

create policy exhibitions_published_read on public.exhibitions
  for select to anon,authenticated using (status='published');
create policy exhibitions_admin_read on public.exhibitions
  for select to authenticated
  using (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy exhibitions_admin_insert on public.exhibitions
  for insert to authenticated
  with check (status='draft' and exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy exhibitions_admin_update on public.exhibitions
  for update to authenticated
  using (exists(select 1 from public.admins a where a.user_id=(select auth.uid())))
  with check (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy exhibitions_admin_delete on public.exhibitions
  for delete to authenticated
  using (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));

create policy artworks_published_read on public.artworks
  for select to anon,authenticated
  using (exists(select 1 from public.exhibitions e where e.id=exhibition_id and e.status='published'));
create policy artworks_admin_read on public.artworks
  for select to authenticated
  using (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy artworks_admin_insert on public.artworks
  for insert to authenticated
  with check (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy artworks_admin_update on public.artworks
  for update to authenticated
  using (exists(select 1 from public.admins a where a.user_id=(select auth.uid())))
  with check (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy artworks_admin_delete on public.artworks
  for delete to authenticated
  using (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));

create policy questions_published_read on public.questions
  for select to anon,authenticated
  using (exists(select 1 from public.exhibitions e where e.id=exhibition_id and e.status='published'));
create policy questions_admin_read on public.questions
  for select to authenticated
  using (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy questions_admin_insert on public.questions
  for insert to authenticated
  with check (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy questions_admin_update on public.questions
  for update to authenticated
  using (exists(select 1 from public.admins a where a.user_id=(select auth.uid())))
  with check (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy questions_admin_delete on public.questions
  for delete to authenticated
  using (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));

create policy sessions_owner_read on public.participant_sessions
  for select to authenticated using (owner_id=(select auth.uid()));
create policy sessions_admin_read on public.participant_sessions
  for select to authenticated
  using (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy sessions_owner_insert on public.participant_sessions
  for insert to authenticated
  with check (
    owner_id=(select auth.uid())
    and consented_at is not null
    and exists(
      select 1 from public.exhibitions e where e.id=exhibition_id
      and e.status='published' and e.consent_version=consent_version
    )
  );

create policy sessions_owner_delete on public.participant_sessions
  for delete to authenticated using (owner_id=(select auth.uid()));
create policy sessions_admin_delete on public.participant_sessions
  for delete to authenticated
  using (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));

create policy responses_owner_read on public.responses
  for select to authenticated using (owner_id=(select auth.uid()));
create policy responses_admin_read on public.responses
  for select to authenticated
  using (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy responses_owner_insert on public.responses
  for insert to authenticated
  with check (
    owner_id=(select auth.uid())
    and exists (
      select 1 from public.participant_sessions s
      join public.artworks w on w.exhibition_id=s.exhibition_id
      where s.id=session_id and s.owner_id=(select auth.uid()) and w.id=artwork_id
    )
  );

-- Audiodescrições e transcrições só ficam visíveis após a primeira resposta.
create policy artwork_audio_admin_read on public.artwork_audio
  for select to authenticated
  using (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy artwork_audio_after_first_answer on public.artwork_audio
  for select to authenticated
  using (exists (
    select 1 from public.responses r
    where r.artwork_id=artwork_audio.artwork_id and r.phase='before'
      and r.owner_id=(select auth.uid())
  ));
create policy artwork_audio_admin_insert on public.artwork_audio
  for insert to authenticated
  with check (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy artwork_audio_admin_update on public.artwork_audio
  for update to authenticated
  using (exists(select 1 from public.admins a where a.user_id=(select auth.uid())))
  with check (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy artwork_audio_admin_delete on public.artwork_audio
  for delete to authenticated
  using (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));

-- As exposições em coleta têm conteúdo imutável para evitar alteração de variáveis
-- enquanto as pessoas estão respondendo.
create or replace function public.guard_exhibition_content()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_old_exhibition uuid;
  v_new_exhibition uuid;
begin
  if tg_table_name='artwork_audio' then
    if tg_op <> 'INSERT' then
      select w.exhibition_id into v_old_exhibition from public.artworks w where w.id=old.artwork_id;
    end if;
    if tg_op <> 'DELETE' then
      select w.exhibition_id into v_new_exhibition from public.artworks w where w.id=new.artwork_id;
    end if;
  else
    if tg_op <> 'INSERT' then v_old_exhibition:=old.exhibition_id; end if;
    if tg_op <> 'DELETE' then v_new_exhibition:=new.exhibition_id; end if;
  end if;
  if exists (
    select 1 from public.exhibitions e
    where e.id in (v_old_exhibition,v_new_exhibition) and e.status='published'
  ) or exists (
    select 1 from public.participant_sessions s
    where s.exhibition_id in (v_old_exhibition,v_new_exhibition)
  ) then
    raise exception 'A exposição já está publicada ou recebeu participantes. Crie uma nova versão em rascunho para alterações.';
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;

create trigger guard_artworks before insert or update or delete on public.artworks
  for each row execute function public.guard_exhibition_content();
create trigger guard_audio before insert or update or delete on public.artwork_audio
  for each row execute function public.guard_exhibition_content();
create trigger guard_questions before insert or update or delete on public.questions
  for each row execute function public.guard_exhibition_content();

create or replace function public.guard_exhibition_publication()
returns trigger language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.participant_sessions s where s.exhibition_id=old.id)
    and new is distinct from old then
    raise exception 'Uma pesquisa que já recebeu participantes é imutável. Crie outra exposição para uma nova versão.';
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
create trigger guard_exhibitions before update on public.exhibitions
  for each row execute function public.guard_exhibition_publication();

-- Validação no servidor: impede saltar o áudio, pular questões ou adulterar
-- alternativas de uma etapa e mantém a primeira resposta sem edição posterior.
create or replace function public.validate_museum_response()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_exhibition uuid;
  v_question_count integer;
  v_answer jsonb;
  v_question public.questions%rowtype;
  v_code text;
  v_count integer;
begin
  select s.exhibition_id into v_exhibition from public.participant_sessions s
  where s.id=new.session_id and s.owner_id=new.owner_id;
  if v_exhibition is null then
    raise exception 'Sessão inválida.';
  end if;
  if not exists (select 1 from public.artworks w where w.id=new.artwork_id and w.exhibition_id=v_exhibition) then
    raise exception 'Obra não pertence à exposição.';
  end if;
  if new.phase='after' and not exists(
    select 1 from public.responses r where r.session_id=new.session_id
      and r.artwork_id=new.artwork_id and r.phase='before'
  ) then
    raise exception 'Registre primeiro a avaliação inicial.';
  end if;
  select count(*) into v_question_count from public.questions q
    where q.exhibition_id=v_exhibition and q.phase=new.phase;
  if jsonb_array_length(new.answers)<>v_question_count then
    raise exception 'Quantidade de respostas incompatível com o questionário.';
  end if;
  for v_answer in select value from jsonb_array_elements(new.answers) loop
    if jsonb_typeof(v_answer)<>'object'
      or not (v_answer ? 'question_id')
      or jsonb_typeof(v_answer->'selections')<>'array'
      or jsonb_array_length(v_answer->'selections')<1 then
      raise exception 'Resposta incompleta ou inválida.';
    end if;
    select * into v_question from public.questions q
      where q.id=(v_answer->>'question_id')::uuid and q.exhibition_id=v_exhibition
      and q.phase=new.phase;
    if not found then raise exception 'Pergunta não pertence a este momento.'; end if;
    select count(*) into v_count from jsonb_array_elements(v_answer->'selections');
    if not v_question.multiple and v_count<>1 then
      raise exception 'Pergunta de seleção única exige uma resposta.';
    end if;
    for v_code in select value from jsonb_array_elements_text(v_answer->'selections') loop
      if not exists(
        select 1 from jsonb_array_elements(v_question.options) o
        where o.value->>'code'=v_code
      ) then
        raise exception 'Alternativa inválida.';
      end if;
      if v_count>1 and exists(
        select 1 from jsonb_array_elements(v_question.options) o
        where o.value->>'code'=v_code and coalesce((o.value->>'exclusive')::boolean,false)
      ) then
        raise exception 'Alternativa exclusiva não permite seleção conjunta.';
      end if;
    end loop;
  end loop;
  if (select count(distinct a->>'question_id')
      from jsonb_array_elements(new.answers) a)<>v_question_count then
    raise exception 'Perguntas duplicadas na resposta.';
  end if;
  return new;
end $$;
create trigger validate_responses before insert on public.responses
  for each row execute function public.validate_museum_response();

-- Arquivos de imagem podem ser exibidos; áudio é privado e exige RLS.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('museum-images','museum-images',true,15728640,ARRAY['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('museum-audio','museum-audio',false,41943040,
  ARRAY['audio/mpeg','audio/mp4','audio/ogg','audio/wav','audio/x-wav','audio/webm'])
on conflict (id) do nothing;

create policy museum_media_admin_insert on storage.objects
  for insert to authenticated
  with check (bucket_id in ('museum-images','museum-audio')
    and exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy museum_media_admin_update on storage.objects
  for update to authenticated
  using (bucket_id in ('museum-images','museum-audio')
    and exists(select 1 from public.admins a where a.user_id=(select auth.uid())))
  with check (bucket_id in ('museum-images','museum-audio')
    and exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy museum_media_admin_delete on storage.objects
  for delete to authenticated
  using (bucket_id in ('museum-images','museum-audio')
    and exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy museum_image_read on storage.objects
  for select to anon,authenticated
  using (bucket_id='museum-images');
create policy museum_audio_admin_read on storage.objects
  for select to authenticated
  using (bucket_id='museum-audio' and exists(
    select 1 from public.admins a where a.user_id=(select auth.uid())
  ));
create policy museum_audio_after_first_answer on storage.objects
  for select to authenticated
  using (bucket_id='museum-audio' and exists(
    select 1 from public.artwork_audio a
    join public.responses r on r.artwork_id=a.artwork_id and r.phase='before'
    where a.audio_path=storage.objects.name and r.owner_id=(select auth.uid())
  ));

commit;

-- PRIMEIRO ADMINISTRADOR (EXECUTAR SEPARADAMENTE APÓS CRIAR USUÁRIO NO AUTH):
-- insert into public.admins(user_id)
-- select id from auth.users where email='email-administrativo@instituicao.br';
-- Nunca habilite insert público nesta tabela nem cole a senha em arquivos.
