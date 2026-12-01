const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const html = fs.readFileSync("index.html", "utf8");
const css = fs.readFileSync("styles.css", "utf8");
const logo = fs.readFileSync("assets/if-simbolo.svg", "utf8");

test("A interface usa as cores institucionais do IF", () => {
  assert.match(css, /--if-green:\s*#2f9e41/i);
  assert.match(css, /--if-red:\s*#cd191e/i);
  assert.match(logo, /#2f9e41/i);
  assert.match(logo, /#cd191e/i);
});

test("A marca, a fonte e a configuração do quiz são carregadas", () => {
  assert.match(html, /assets\/if-simbolo\.svg/);
  assert.match(html, /Open\+Sans/);
  assert.match(html, /src="config\.js"/);
  assert.match(html, /src="app\.js"/);
  assert.match(html, /id="app"/);
});

test("O símbolo mantém a composição modular de nove quadrados e um círculo", () => {
  assert.equal((logo.match(/<rect\s/g) || []).length, 9);
  assert.equal((logo.match(/<circle\s/g) || []).length, 1);
});
