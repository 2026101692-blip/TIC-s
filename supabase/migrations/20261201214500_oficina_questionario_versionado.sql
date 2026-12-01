-- Preserva as perguntas apresentadas a cada participação, inclusive as anteriores.
-- Não altera nem apaga respostas já registradas.
alter table public.workshop_sessions
  add column question_snapshot jsonb;

update public.workshop_sessions
set question_snapshot=(
  select jsonb_agg(jsonb_build_object('id',q.id,'prompt',q.prompt,'options',q.options,'multiple',q.multiple,'position',q.position) order by q.position,q.id)
  from public.workshop_questions q where q.active
);
alter table public.workshop_sessions
  alter column question_snapshot set not null;

create function public.workshop_capture_question_snapshot()
returns trigger language plpgsql set search_path = '' as $$
begin
  select jsonb_agg(jsonb_build_object('id',q.id,'prompt',q.prompt,'options',q.options,'multiple',q.multiple,'position',q.position) order by q.position,q.id)
  into new.question_snapshot
  from public.workshop_questions q where q.active;
  if new.question_snapshot is null then raise exception 'Questionário indisponível.'; end if;
  return new;
end;
$$;
revoke all on function public.workshop_capture_question_snapshot() from public,anon,authenticated;
create trigger workshop_capture_question_snapshot before insert on public.workshop_sessions
for each row execute function public.workshop_capture_question_snapshot();

-- Valida as respostas com a versão atribuída à sessão, não com as questões atuais.
create or replace function public.validate_workshop_answers()
returns trigger language plpgsql set search_path = '' as $$
declare
  qs jsonb;
  q jsonb;
  item jsonb;
  picked jsonb;
  normalized jsonb := '[]'::jsonb;
begin
  select question_snapshot into qs from public.workshop_sessions where id=new.session_id;
  if qs is null or jsonb_array_length(qs)<>jsonb_array_length(new.answers) then
    raise exception 'Responda a todas as perguntas da oficina.';
  end if;
  for q in select value from jsonb_array_elements(qs) loop
    select x.value into item from jsonb_array_elements(new.answers) x(value)
      where x.value->>'question_id'=q->>'id';
    if item is null then raise exception 'Pergunta obrigatória não encontrada.'; end if;
    picked:=item->'selections';
    if picked is null or jsonb_typeof(picked)<>'array' or jsonb_array_length(picked)<1 then
      raise exception 'Selecione ao menos uma alternativa em cada pergunta.';
    end if;
    if not coalesce((q->>'multiple')::boolean,true) and jsonb_array_length(picked)<>1 then
      raise exception 'Essa pergunta permite apenas uma resposta.';
    end if;
    if exists(select 1 from jsonb_array_elements_text(picked) c(code)
      where not exists(select 1 from jsonb_array_elements(q->'options') o where o->>'code'=c.code)) then
      raise exception 'Alternativa não cadastrada.';
    end if;
    if jsonb_array_length(picked)>1 and exists(
      select 1 from jsonb_array_elements_text(picked) c(code)
      join jsonb_array_elements(q->'options') o on o->>'code'=c.code
      where coalesce((o->>'exclusive')::boolean,false)
    ) then raise exception 'A opção exclusiva deve ser selecionada sozinha.'; end if;
    if (select count(distinct code) from jsonb_array_elements_text(picked) c(code))<>jsonb_array_length(picked) then
      raise exception 'Alternativa repetida.';
    end if;
    normalized:=normalized||jsonb_build_array(jsonb_build_object(
      'question_id',q->>'id','prompt',q->>'prompt','options',q->'options','selections',picked));
    item:=null;
  end loop;
  new.answers:=normalized;
  return new;
end;
$$;

create or replace function workshop_internal.workshop_resume_guest(p_session_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare qs jsonb;
begin
  if auth.uid() is not null then raise exception 'A oficina usa participação sem conta de usuário.'; end if;
  select question_snapshot into qs from public.workshop_sessions
    where id=p_session_id and owner_id is null;
  if qs is null then return null; end if;
  return jsonb_build_object(
    'questions',qs,
    'answers',coalesce((select jsonb_agg(a.stage order by a.created_at)
      from public.workshop_answers a where a.session_id=p_session_id),'[]'::jsonb),
    'guesses',coalesce((select jsonb_agg(g.stage order by g.created_at)
      from public.workshop_guesses g where g.session_id=p_session_id),'[]'::jsonb)
  );
end;
$$;

-- Nova versão: as duas questões originais comprovadamente existentes no projeto.
-- As questões 3 e 4 não foram recuperadas. Não inventa conteúdo de pesquisa.
-- A questão 1 recebe novo ID porque a alternativa H deixa de ser exclusiva.
drop trigger workshop_questions_guard on public.workshop_questions;
insert into public.workshop_questions(prompt,options,multiple,position,active)
select prompt,(select jsonb_agg(o.value-'exclusive' order by o.ordinality)
 from jsonb_array_elements(q.options) with ordinality o(value,ordinality)),true,1,true
from public.workshop_questions q where q.active and q.position=1;
-- Desativa somente os IDs que constam no questionário anterior. Os dados permanecem.
update public.workshop_questions q set active=false
where q.active and exists(select 1 from public.workshop_sessions s
  cross join lateral jsonb_array_elements(s.question_snapshot) snap
  where snap->>'id'=q.id::text);
insert into public.workshop_questions(prompt,options,multiple,position,active)
select prompt,(select jsonb_agg(o.value-'exclusive' order by o.ordinality)
 from jsonb_array_elements(q.options) with ordinality o(value,ordinality)),true,2,true
from public.questions q where q.prompt='O que mais chamou sua atenção na descrição da obra?'
order by q.position limit 1;
create trigger workshop_questions_guard before insert or update or delete on public.workshop_questions
for each row execute function public.guard_workshop_setup();
