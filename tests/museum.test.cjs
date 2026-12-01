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
