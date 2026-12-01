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
test("Admin mantém autenticação, envio de imagens e exportação de respostas",()=>{
  assert.match(admin,/signInWithPassword/);
  assert.match(admin,/from\("admins"\)/);
  const galleryAdmin=fs.readFileSync("gallery-admin.js","utf8");
  assert.match(galleryAdmin,/gallery-images/);
  assert.match(galleryAdmin,/upload\(/);
  assert.match(galleryAdmin,/gallery-results-export/);
  assert.match(galleryAdmin,/data-delete-gallery-visit/);
  assert.doesNotMatch(galleryAdmin,/gallery-audio|<audio/);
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
  assert.doesNotMatch(admin,/renderExhibitions|renderArtworks/);
  assert.match(fs.readFileSync("pesquisa.html","utf8"),/url=oficina.html/);
});
test("Exposição inaugural permanece em rascunho, sem coleta automática",()=>{
  const seed=fs.readFileSync("supabase/migrations/20261130233000_seed_exposicao_inaugural.sql","utf8");
  assert.match(seed,/'draft'/);
  assert.match(seed,/question_items/);
  assert.doesNotMatch(seed,/insert into public\.participant_sessions/i);
});

test("Administrador autorizado confirma email sem utilizar codigo de ativacao",()=>{
  const sql=fs.readFileSync("supabase/migrations/20261201112000_autorizacao_dois_administradores.sql","utf8");
  assert.match(admin,/auth\.signUp/);
  assert.match(admin,/signInWithPassword/);
  assert.match(admin,/db\.rpc\("ensure_museum_admin"\)/);
  assert.doesNotMatch(admin,/renderActivation|activate_museum_admin|activation-code/);
  assert.match(sql,/private_museum\.admin_email_allowlist/);
  assert.match(sql,/nikolastnd@gmail\.com/);
  assert.match(sql,/marceloloiro100cm@gmail\.com/);
  assert.match(sql,/email_confirmed_at is not null/);
  assert.match(sql,/auth\.uid\(\)/);
  assert.match(sql,/on conflict \(user_id\) do nothing/);
  assert.match(sql,/security definer/);
  assert.match(sql,/grant execute on function public\.ensure_museum_admin\(\) to authenticated/);
  assert.match(sql,/revoke all on function public\.ensure_museum_admin\(\) from public, anon/);
  assert.doesNotMatch(admin,/service_role|sb_secret_/);
});

test("Cadastro do pesquisador permite senhas a partir de seis caracteres",()=>{
  assert.match(admin,/Crie uma senha com 6 caracteres ou mais/);
  assert.match(admin,/id="signup-password"[^>]*minlength="6"/);
  assert.doesNotMatch(admin,/id="signup-password"[^>]*minlength="12"/);
});
