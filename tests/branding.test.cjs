const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const html=fs.readFileSync("index.html","utf8");
const admin=fs.readFileSync("admin.html","utf8");
const css=fs.readFileSync("styles.css","utf8");
const logo=fs.readFileSync("assets/if-simbolo.svg","utf8");
test("Marca do IF preservada na galeria e administração",()=>{
  assert.match(html,/assets\/if-simbolo\.svg/);
  assert.match(admin,/assets\/if-simbolo\.svg/);
  assert.match(logo,/#2f9e41/i);
  assert.match(logo,/#cd191e/i);
  assert.equal((logo.match(/<rect\s/g)||[]).length,9);
  assert.equal((logo.match(/<circle\s/g)||[]).length,1);
});
test("Interface do museu possui tipografia, cortinas, movimento reduzido e acessibilidade",()=>{
  assert.match(html,/Cormorant\+Garamond/);
  assert.match(html,/Open\+Sans/);
  assert.match(html,/class="museum-transition"/);
  assert.match(css,/@keyframes gallery-walk/);
  assert.match(css,/@keyframes curtain-open-left/);
  assert.match(css,/@keyframes curtain-open-right/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(html,/class="skip-link"/);
});
test("Integração só usa configurações públicas",()=>{
  assert.match(fs.readFileSync("oficina.html","utf8"),/src="public-config\.js"/);
  assert.match(fs.readFileSync("oficina.html","utf8"),/src="backend\.js"/);
  assert.match(fs.readFileSync("oficina.html","utf8"),/src="atividade\.js"/);
  assert.match(admin,/src="admin\.js"/);
  assert.match(admin,/src="config\.js"/);
  const config=fs.readFileSync("public-config.js","utf8");
  assert.match(config,/publishableKey/);
  assert.doesNotMatch(config,/sb_secret_[A-Za-z0-9]+/);
});
