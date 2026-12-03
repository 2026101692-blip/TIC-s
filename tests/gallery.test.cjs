const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const data=fs.readFileSync("artworks-catalog.js","utf8");
const gallery=fs.readFileSync("gallery.js","utf8");
const home=fs.readFileSync("gallery.html","utf8");
const research=fs.readFileSync("pesquisa.html","utf8");
test("Acervo de 40 obras selecionáveis livremente",()=>{
  assert.equal((data.match(/"driveId":/g)||[]).length,40);
  assert.match(data,/window\.TICS_ARTWORKS/);
  assert.match(gallery,/data-choose/);
  assert.match(gallery,/entries\.find/);
  assert.match(gallery,/go\(\(\)=>room\(item\)\)/);
});
test("Caminhada e cortinas preservam acesso com movimento reduzido",()=>{
  assert.match(gallery,/museum-transition/);
  assert.match(gallery,/prefers-reduced-motion: reduce/);
  assert.match(gallery,/classList\.add\("active"\)/);
});
test("Galeria exibe obras e questões sem controles de gravação",()=>{
  assert.doesNotMatch(gallery,/visitor-audio-side|<audio|audio_path/);
  assert.doesNotMatch(gallery,/áudio|transcrição/i);
  assert.match(gallery,/visitor-questions/);
});
test("Galeria secundária coleta apenas após consentimento e registra no backend",()=>{
  assert.match(home,/src="artworks-catalog\.js"/);
  assert.match(home,/src="gallery\.js"/);
  assert.match(home,/src="backend\.js"/);
  assert.match(research,/url=oficina.html/);
  assert.match(gallery,/from\("gallery_visits"\)\.insert/);
  assert.match(gallery,/from\("gallery_answers"\)\.insert/);
  assert.match(gallery,/currentConsent\(\)/);
  assert.doesNotMatch(gallery,/signInAnonymously|localStorage|sessionStorage/);
});
test("40 obras versionadas no GitHub têm URLs e arquivos válidos",()=>{
  for(let i=1;i<=40;i++){
    const p="assets/obras/obra-"+String(i).padStart(2,"0")+".jpg";
    assert.ok(fs.existsSync(p),"Imagem ausente: "+p);
    const bytes=fs.readFileSync(p);
    assert.ok(bytes.length>1000,"Imagem vazia: "+p);
    assert.equal(bytes[0],0xff);
    assert.equal(bytes[1],0xd8);
    assert.match(data,new RegExp(p.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")));
  }
});

test("Identificação opcional de visitante antes da avaliação",()=>{
  assert.match(gallery,/id="visitor-intro-form"/);
  assert.match(gallery,/id="visitor-consent"/);
  assert.match(gallery,/captureVisitorName\("#visitor-name"\)/);
  assert.match(gallery,/maxlength="80"/);
  assert.match(gallery,/visitorName=input.value.trim/);
  assert.doesNotMatch(gallery,/localStorage|sessionStorage|signInAnonymously/);
});

test("Painel administrativo mostra cada alternativa separada do enunciado",()=>{
  const adm=fs.readFileSync("gallery-admin.js","utf8");
  const css=fs.readFileSync("styles.css","utf8");
  assert.match(adm,/gallery-question-prompt/);
  assert.match(adm,/gallery-option-list/);
  assert.match(adm,/gallery-option-item/);
  assert.match(adm,/gallery-option-code/);
  assert.match(adm,/gallery-option-group/);
  assert.match(adm,/gallery-options-editor/);
  assert.match(css,/\.gallery-option-item\{/);
  assert.match(css,/@media\(max-width:600px\)/);
  assert.doesNotMatch(adm,/\.map\(o=>o\.code\+"\) "\+o\.text\)\.join\(" · "\)/);
});

test("Administração de 40 imagens e respostas vinculados por usuário",()=>{
  const adm=fs.readFileSync("gallery-admin.js","utf8");
  const main=fs.readFileSync("admin.js","utf8");
  const shell=fs.readFileSync("admin.html","utf8");
  const migration=fs.readFileSync("supabase/migrations/20261201094000_galeria_respostas_admin.sql","utf8");
  assert.match(main,/gallery-works/);assert.match(main,/gallery-results/);
  assert.match(shell,/gallery-admin\.js/);
  assert.match(adm,/gallery-replace-image/);
  assert.doesNotMatch(adm,/gallery-replace-audio|gallery-transcript|gallery-audio|<audio/);
  assert.match(adm,/gallery-questions-list/);
  assert.match(adm,/gallery-results-export/);
  assert.match(adm,/gallery_answers/);
  assert.match(adm,/gallery_visits/);
  assert.match(adm,/related\.count>0/);
  for(const table of ["gallery_artworks","gallery_questions","gallery_visits","gallery_answers"]){
    assert.match(migration,new RegExp("alter table public\\."+table+" enable row level security"));
  }
  assert.match(migration,/gallery_visits_admin_read/);
  assert.match(migration,/gallery_answers_admin_read/);
  assert.match(migration,/gallery_answers_public_insert/);
  assert.match(migration,/consented and consent_version='piloto-v1'/);
});
