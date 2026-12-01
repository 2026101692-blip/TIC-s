const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const app=fs.readFileSync("app.js","utf8");
const admin=fs.readFileSync("admin.js","utf8");
const db=fs.readFileSync("supabase/migrations/20261130213000_museu_percepcoes.sql","utf8");
test("Respostas antes/depois são registradas com identificação e modo de mídia",()=>{
  assert.match(app,/signInAnonymously/);
  assert.match(app,/from\("participant_sessions"\)\.insert/);
  assert.match(app,/from\("responses"\)\.insert/);
  assert.match(app,/phase==="before"/);
  assert.match(app,/media_mode:/);
  assert.match(app,/sessionStorage/);
  assert.match(app,/withdrawSession/);
});
test("Áudio privado somente depois do primeiro olhar, sem autoplay",()=>{
  assert.match(app,/createSignedUrl/);
  assert.match(app,/preload="none"/);
  assert.match(app,/addEventListener\("ended"/);
  assert.match(app,/transcriptRead/);
  assert.doesNotMatch(app,/<audio[^>]*autoplay/);
});
test("Admin tem autenticação, upload de mídia e exportação",()=>{
  assert.match(admin,/signInWithPassword/);
  assert.match(admin,/from\("admins"\)/);
  assert.match(admin,/museum-images/);
  assert.match(admin,/museum-audio/);
  assert.match(admin,/upload\(/);
  assert.match(admin,/tics-pesquisa-/);
  assert.match(admin,/data-delete-session/);
});
test("Banco tem RLS, perfil seguro e barreira de audiodescrição",()=>{
  const tables=["admins","exhibitions","artworks","artwork_audio","questions","participant_sessions","responses"];
  tables.forEach(function(name){assert.ok(db.includes("alter table public."+name+" enable row level security;"));});
  assert.match(db,/museum_audio_after_first_answer/);
  assert.match(db,/artwork_audio_after_first_answer/);
  assert.match(db,/guard_exhibition_publication/);
  assert.match(db,/validate_museum_response/);
  assert.match(db,/revoke all on public\.admins from anon,authenticated/);
  assert.match(db,/status='draft' and exists/);
  assert.match(db,/sessions_owner_delete/);
  assert.match(db,/sessions_admin_delete/);
});

test("Ambientes administrativo e visitante não compartilham tokens no navegador",()=>{
  const backend=fs.readFileSync("backend.js","utf8");
  assert.match(backend,/tics-museu-admin-session/);
  assert.match(backend,/tics-museu-visitor-session/);
  const cfg=fs.readFileSync("public-config.js","utf8");
  assert.match(cfg,/https:\/\/eprqvaywmkepsqjsymis\.supabase\.co/);
  assert.match(cfg,/sb_publishable_/);
});

test("O museu permite retomar sessão de uma exposição encerrada",()=>{
  assert.match(app,/previous\.data\.status !== "closed"/);
  assert.match(app,/sessionStorage/);
});
test("O administrador pode encerrar, mas não reabrir, a coleta",()=>{
  const migration=fs.readFileSync("supabase/migrations/20261130234500_encerramento_seguro_coleta.sql","utf8");
  assert.match(migration,/new\.closed_at/);
  assert.match(migration,/old\.status='closed'/);
  assert.match(migration,/exhibitions_closed_session_read/);
  assert.match(admin,/Encerrar coleta/);
  assert.match(admin,/status==="closed"/);
});
test("Exposição inaugural permanece em rascunho, sem coleta automática",()=>{
  const seed=fs.readFileSync("supabase/migrations/20261130233000_seed_exposicao_inaugural.sql","utf8");
  assert.match(seed,/'draft'/);
  assert.match(seed,/question_items/);
  assert.doesNotMatch(seed,/insert into public\.participant_sessions/i);
});

test("Ativação ADM exige login, e-mail confirmado e código único sem chave no navegador",()=>{
  const sql=fs.readFileSync("supabase/migrations/20261201110000_ativacao_administrativa_unica.sql","utf8");
  assert.match(admin,/auth\.signUp/);
  assert.match(admin,/signInWithPassword/);
  assert.match(admin,/renderActivation/);
  assert.match(admin,/db\.rpc\("activate_museum_admin"/);
  assert.match(sql,/v_confirmed is null/);
  assert.match(sql,/is_anonymous/);
  assert.match(sql,/used_at is null/);
  assert.match(sql,/security definer/);
  assert.match(sql,/grant execute on function public\.activate_museum_admin\(text\) to authenticated/);
  assert.match(sql,/revoke all on private_museum\.admin_activations from PUBLIC, anon, authenticated/);
  assert.doesNotMatch(admin,/service_role|sb_secret_/);
  assert.doesNotMatch(sql,/Gxen9Aqi5WEPAUNT775KpGuqh9luKX4GDEcs/);
});


test("Cadastro do pesquisador permite senhas a partir de seis caracteres",()=>{
  assert.match(admin,/Crie uma senha com 6 caracteres ou mais/);
  assert.match(admin,/id="signup-password"[^>]*minlength="6"/);
  assert.doesNotMatch(admin,/id="signup-password"[^>]*minlength="12"/);
});
