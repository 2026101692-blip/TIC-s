-- Atividade presencial por código: cada descrição tem sua própria obra-alvo.
create table public.description_codes (
 code text primary key check (code ~ '^[A-F0-9]{8}$'),
 artwork_id text not null references public.gallery_artworks(id),
 artwork_snapshot jsonb not null,
 questions jsonb not null,
 choices jsonb not null,
 created_at timestamptz not null default now()
);
create table public.description_responses (
 id uuid primary key default gen_random_uuid(),
 code text not null references public.description_codes(code),
 answers jsonb,
 guessed_artwork_id text references public.gallery_artworks(id),
 created_at timestamptz not null default now(),
 answered_at timestamptz,
 completed_at timestamptz,
 check (guessed_artwork_id is null or answers is not null)
);
create index description_responses_code_idx on public.description_responses(code);
alter table public.description_codes enable row level security;
alter table public.description_responses enable row level security;
revoke all on public.description_codes,public.description_responses from public,anon,authenticated;
grant select on public.description_codes,public.description_responses to authenticated;
create policy description_codes_admin_read on public.description_codes for select to authenticated using (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create policy description_responses_admin_read on public.description_responses for select to authenticated using (exists(select 1 from public.admins a where a.user_id=(select auth.uid())));
create or replace function workshop_internal.description_activity(p_action text,p_code text,p_session uuid,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.description_codes%rowtype; s public.description_responses%rowtype; q jsonb; v jsonb; chosen jsonb; opts jsonb; target jsonb; catalogue jsonb; qs jsonb; newcode text; canonical jsonb:='[]'::jsonb;
begin
 if auth.uid() is not null then raise exception 'A atividade não utiliza login.'; end if;
 if p_action='create' then
   select coalesce(jsonb_agg(jsonb_build_object('id',id,'image_url',image_url,'image_path',image_path,'position',position) order by position,id),'[]'::jsonb) into catalogue from public.gallery_artworks where active;
   select coalesce(jsonb_agg(jsonb_build_object('id',id,'prompt',prompt,'options',options,'multiple',multiple,'position',position) order by position),'[]'::jsonb) into qs from public.workshop_questions where active;
   if jsonb_array_length(catalogue)<2 or jsonb_array_length(qs)=0 then raise exception 'Atividade não disponível.'; end if;
   select value into target from jsonb_array_elements(catalogue) order by random() limit 1;
   loop
     newcode:=upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));
     insert into public.description_codes(code,artwork_id,artwork_snapshot,questions,choices) values(newcode,target->>'id',target,qs,catalogue) on conflict do nothing;
     exit when found;
   end loop;
   return jsonb_build_object('code',newcode,'image',target);
 elsif p_action='join' then
   select * into c from public.description_codes where code=upper(trim(p_code));
   if not found then raise exception 'Código inválido. Confira com a pessoa que descreveu a imagem.'; end if;
   insert into public.description_responses(code) values(c.code) returning * into s;
   return jsonb_build_object('session',s.id,'code',c.code,'questions',c.questions,'step','survey');
 end if;
 select * into s from public.description_responses where id=p_session for update;
 if not found then raise exception 'Participação inválida.'; end if;
 select * into c from public.description_codes where code=s.code;
 if p_action='answers' and s.answers is null then
   if jsonb_typeof(p_payload) is distinct from 'array' or jsonb_array_length(p_payload)<>jsonb_array_length(c.questions) then raise exception 'Responda todas as perguntas.'; end if;
   for q in select value from jsonb_array_elements(c.questions) loop
     select value into v from jsonb_array_elements(p_payload) where value->>'question_id'=q->>'id';
     if not found or jsonb_typeof(v->'selections') is distinct from 'array' then raise exception 'Resposta inválida.'; end if;
     chosen:=v->'selections'; opts:=q->'options';
     if jsonb_array_length(chosen)=0 or (not (q->>'multiple')::boolean and jsonb_array_length(chosen)<>1) or
        (select count(distinct value) from jsonb_array_elements_text(chosen))<>jsonb_array_length(chosen) or
        exists(select 1 from jsonb_array_elements_text(chosen) a(value) where not exists(select 1 from jsonb_array_elements(opts) o where o->>'code'=a.value)) then raise exception 'Alternativa inválida.'; end if;
     canonical:=canonical||jsonb_build_array(jsonb_build_object('question_id',q->>'id','prompt',q->>'prompt','options',opts,'selections',chosen));
   end loop;
   update public.description_responses set answers=canonical,answered_at=now() where id=s.id returning * into s;
 elsif p_action='guess' and s.guessed_artwork_id is null then
   if s.answers is null then raise exception 'Responda o questionário primeiro.'; end if;
   if not exists(select 1 from jsonb_array_elements(c.choices) a where a->>'id'=p_payload->>'artwork_id') then raise exception 'Imagem inválida.'; end if;
   update public.description_responses set guessed_artwork_id=p_payload->>'artwork_id',completed_at=now() where id=s.id returning * into s;
 elsif p_action not in ('resume','answers','guess') then raise exception 'Operação inválida.';
 end if;
 return jsonb_build_object('session',s.id,'code',c.code,'questions',c.questions,'step',case when s.guessed_artwork_id is not null then 'done' when s.answers is not null then 'choice' else 'survey' end,'choices',case when s.answers is not null and s.guessed_artwork_id is null then c.choices else null end);
end $$;
revoke all on function workshop_internal.description_activity(text,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function workshop_internal.description_activity(text,text,uuid,jsonb) to anon;
create function public.description_activity(p_action text,p_code text default null,p_session uuid default null,p_payload jsonb default null)
returns jsonb language sql security invoker set search_path='' as $$ select workshop_internal.description_activity(p_action,p_code,p_session,p_payload); $$;
revoke all on function public.description_activity(text,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.description_activity(text,text,uuid,jsonb) to anon;
