-- A oficina não solicita nem armazena nomes, e-mails ou identificação nominal dos participantes.
-- A sessão mantém apenas um UUID técnico e o ID da identidade anônima do Supabase
-- para proteger e agrupar as três rodadas; esses identificadores não aparecem no painel nem no CSV.
-- Os registros de consentimento e os instantes técnicos de criação permanecem
-- para a integridade da pesquisa, mas não são exportados como dados individuais.
alter table public.workshop_sessions drop column if exists display_name;
comment on table public.workshop_sessions is
  'Participações anônimas sem nome/email; IDs técnicos de sessão e autorização restritos por RLS.';
