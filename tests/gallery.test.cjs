const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const data=fs.readFileSync("artworks-catalog.js","utf8");
const gallery=fs.readFileSync("gallery.js","utf8");
const home=fs.readFileSync("index.html","utf8");
const research=fs.readFileSync("pesquisa.html","utf8");
test("Acervo de 28 obras selecionáveis livremente",()=>{
  assert.equal((data.match(/"driveId":/g)||[]).length,28);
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
test("Áudio previsto ao lado das obras, sem tocar antes do upload",()=>{
  assert.match(gallery,/visitor-audio-side/);
  assert.match(gallery,/disabled aria-label="Áudio ainda não cadastrado/);
  assert.match(gallery,/visitor-questions/);
});
test("Página inicial é museu sem coletar dados pessoais",()=>{
  assert.match(home,/src="artworks-catalog\.js"/);
  assert.match(home,/src="gallery\.js"/);
  assert.doesNotMatch(home,/src="backend\.js"/);
  assert.match(research,/src="backend\.js"/);
  assert.doesNotMatch(gallery,/\.from\("responses"\)|signInAnonymously|localStorage|sessionStorage/);
});
test("28 obras versionadas no GitHub têm URLs e arquivos válidos",()=>{
  for(let i=1;i<=28;i++){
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
  assert.match(gallery,/id="visitor-name-room"/);
  assert.match(gallery,/captureVisitorName\("#visitor-name-room"\)/);
  assert.match(gallery,/maxlength="80"/);
  assert.match(gallery,/visitorName=input.value.trim/);
  assert.doesNotMatch(gallery,/localStorage|sessionStorage|signInAnonymously/);
});
