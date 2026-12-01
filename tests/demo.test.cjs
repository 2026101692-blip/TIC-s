const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const demo = fs.readFileSync("demo.js","utf8");
const html = fs.readFileSync("demo.html","utf8");
const home = fs.readFileSync("app.js","utf8");
const workflow = fs.readFileSync(".github/workflows/publicar-museu.yml","utf8");

test("Páginas antigas encaminham à oficina presencial sem carregar o percurso desativado",()=>{
 for(const path of ["demo.html","pesquisa.html"]){
   const page=fs.readFileSync(path,"utf8");
   assert.match(page,/content="0;url=oficina.html"/);
   assert.match(page,/href="oficina.html"/);
   assert.doesNotMatch(page,/<audio|src="demo\.js"|src="app\.js"|áudio|transcrição/i);
 }
});

test("publicação de site estático exige testes e GitHub Pages", () => {
  assert.match(workflow,/workflow_dispatch/);
  assert.match(workflow,/node --test tests\/\*\.test\.cjs/);
  assert.match(workflow,/actions\/configure-pages@v5/);
  assert.match(workflow,/enablement: true/);
  assert.match(workflow,/actions\/upload-pages-artifact@v3/);
  assert.match(workflow,/actions\/deploy-pages@v4/);
});
