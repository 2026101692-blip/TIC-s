-- Preserve historic codes without inventing a modality.
alter table public.description_codes add column description_type text check (description_type in ('human','ai','museological'));
create or replace function workshop_internal.description_activity(p_action text,p_code text,p_session uuid,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.description_codes%rowtype; s public.description_responses%rowtype; q jsonb; v jsonb; chosen jsonb; opts jsonb; target jsonb; catalogue jsonb; qs jsonb; newcode text; modality text; target_title text; canonical jsonb:='[]'::jsonb;
begin
 if auth.uid() is not null then raise exception 'A atividade não utiliza login.'; end if;
 if p_action='catalogue' then
   select coalesce(jsonb_agg(jsonb_build_object('id',id,'title',title,'image_url',image_url,'image_path',image_path,'position',position) order by position,id),'[]'::jsonb) into catalogue from public.gallery_artworks where active;
   return jsonb_build_object('artworks',catalogue);
 elsif p_action='create' then
   modality:=p_payload->>'description_type';
   if p_payload is not null and (modality is null or modality not in ('human','ai','museological') or nullif(p_payload->>'artwork_id','') is null) then
     raise exception 'Selecione uma modalidade e uma imagem.';
   end if;
   select coalesce(jsonb_agg(jsonb_build_object('id',id,'image_url',image_url,'image_path',image_path,'position',position) order by position,id),'[]'::jsonb) into catalogue from public.gallery_artworks where active;
   select coalesce(jsonb_agg(jsonb_build_object('id',id,'prompt',prompt,'options',options,'multiple',multiple,'position',position) order by position),'[]'::jsonb) into qs from public.workshop_questions where active;
   if jsonb_array_length(catalogue)<2 or jsonb_array_length(qs)=0 then raise exception 'Atividade não disponível.'; end if;
   if p_payload is null then
     -- Compatibility with old open clients; modality is unknown.
     select value into target from jsonb_array_elements(catalogue) order by random() limit 1;
   else
     select value into target from jsonb_array_elements(catalogue) where value->>'id'=p_payload->>'artwork_id';
     if target is null then raise exception 'Imagem indisponível. Escolha outra imagem.'; end if;
   end if;
   select title into target_title from public.gallery_artworks where id=target->>'id';
   -- Serialize allocation; existing codes must never be reassigned.
   perform pg_catalog.pg_advisory_xact_lock(20261202,260);
   select candidate into newcode
     from (select chr(65+l)||n::text as candidate from generate_series(0,25) l cross join generate_series(0,9) n) pool
     where not exists (select 1 from public.description_codes dc where dc.code=pool.candidate)
     order by random() limit 1;
   if newcode is null then raise exception 'Todos os 260 códigos curtos foram utilizados. Solicite a abertura de uma nova atividade ao pesquisador.'; end if;
   insert into public.description_codes(code,artwork_id,artwork_snapshot,questions,choices,description_type) values(newcode,target->>'id',target||jsonb_build_object('title',target_title),qs,catalogue,modality);
   return jsonb_build_object('code',newcode,'image',target||jsonb_build_object('title',target_title),'description_type',modality);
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
