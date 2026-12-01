-- Endpoints públicos permanecem SECURITY INVOKER.
-- As funções com privilégios elevados ficam em esquema interno não exposto pela API.
create schema if not exists workshop_internal;
revoke all on schema workshop_internal from public,authenticated;
grant usage on schema workshop_internal to anon;

alter function public.workshop_start_guest() set schema workshop_internal;
alter function public.workshop_resume_guest(uuid) set schema workshop_internal;
alter function public.workshop_submit_answers_guest(uuid,text,jsonb,text) set schema workshop_internal;
alter function public.workshop_submit_guess_guest(uuid,text,text) set schema workshop_internal;

create function public.workshop_start_guest()
returns uuid language sql security invoker set search_path = ''
as $$ select workshop_internal.workshop_start_guest(); $$;

create function public.workshop_resume_guest(p_session_id uuid)
returns jsonb language sql security invoker set search_path = ''
as $$ select workshop_internal.workshop_resume_guest(p_session_id); $$;

create function public.workshop_submit_answers_guest(
  p_session_id uuid,p_stage text,p_answers jsonb,p_media_mode text
)
returns boolean language sql security invoker set search_path = ''
as $$ select workshop_internal.workshop_submit_answers_guest(p_session_id,p_stage,p_answers,p_media_mode); $$;

create function public.workshop_submit_guess_guest(
  p_session_id uuid,p_stage text,p_artwork_id text
)
returns boolean language sql security invoker set search_path = ''
as $$ select workshop_internal.workshop_submit_guess_guest(p_session_id,p_stage,p_artwork_id); $$;

revoke all on function public.workshop_start_guest() from public,anon,authenticated;
revoke all on function public.workshop_resume_guest(uuid) from public,anon,authenticated;
revoke all on function public.workshop_submit_answers_guest(uuid,text,jsonb,text) from public,anon,authenticated;
revoke all on function public.workshop_submit_guess_guest(uuid,text,text) from public,anon,authenticated;
grant execute on function public.workshop_start_guest() to anon;
grant execute on function public.workshop_resume_guest(uuid) to anon;
grant execute on function public.workshop_submit_answers_guest(uuid,text,jsonb,text) to anon;
grant execute on function public.workshop_submit_guess_guest(uuid,text,text) to anon;
