const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const demo = fs.readFileSync("demo.js","utf8");
const html = fs.readFileSync("demo.html","utf8");
const home = fs.readFileSync("app.js","utf8");
const workflow = fs.readFileSync(".github/workflows/publicar-museu.yml","utf8");

test("visita de demonstração é isolada do backend e não coleta nomes", () => {
  assert.doesNotMatch(html,/src="backend\.js"|src="public-config\.js"/);
  assert.doesNotMatch(demo,/signInAnonymously|participant_sessions|from\("responses"\)|localStorage|sessionStorage/);
  assert.match(demo,/apenas na memória desta página/);
  assert.match(demo,/state\.answers/);
});

test("duas salas com audiodescrição iniciada pelo usuário e transcrição", () => {
  assert.equal((demo.match(/description:"/g)||[]).length,2);
  assert.match(demo,/id="demo-play"/);
  assert.match(demo,/SpeechSynthesisUtterance/);
  assert.match(demo,/demo-transcript/);
  assert.match(demo,/state\.played/);
  assert.match(demo,/state\.readTranscript/);
  assert.match(demo,/stopVoice\(\)/);
});

test("roteiro completo do questionário original e passagem de salas", () => {
  assert.match(html,/src="config\.js"/);
  assert.match(demo,/window\.TICS_QUIZ_CONFIG/);
  assert.match(demo,/state\.phase="before"/);
  assert.match(demo,/transitionTo\(room\)/);
  assert.match(fs.readFileSync("pesquisa.html","utf8"),/href="demo\.html"/);
});

test("publicação de site estático exige testes e GitHub Pages", () => {
  assert.match(workflow,/workflow_dispatch/);
  assert.match(workflow,/node --test tests\/\*\.test\.cjs/);
  assert.match(workflow,/actions\/configure-pages@v5/);
  assert.match(workflow,/enablement: true/);
  assert.match(workflow,/actions\/upload-pages-artifact@v3/);
  assert.match(workflow,/actions\/deploy-pages@v4/);
});
