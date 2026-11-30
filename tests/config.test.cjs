const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const context = {window:{}};
vm.runInNewContext(fs.readFileSync("config.js","utf8"),context);
const cfg = context.window.TICS_QUIZ_CONFIG;
test("Há obras e perguntas configuradas", () => {
  assert.ok(cfg.artworks.length > 0);
  cfg.artworks.forEach(a => { assert.ok(a.id && a.title && a.questions.length); });
});
test("IDs e alternativas são únicos", () => {
  const ids = cfg.artworks.map(a => a.id);
  assert.equal(new Set(ids).size, ids.length);
  cfg.artworks.forEach(a => {
    assert.equal(new Set(a.questions.map(q => q.id)).size, a.questions.length);
    a.questions.forEach(q => {
      assert.equal(new Set(q.options.map(o => o.code)).size, q.options.length);
      assert.ok(q.options.every(o => o.text && o.text.trim()));
    });
  });
});
test("Perguntas originais estão preservadas", () => {
  const q = cfg.artworks[0].questions;
  assert.equal(q.length,2);
  assert.equal(q[0].options.length,8);
  assert.equal(q[1].options.length,5);
  assert.deepEqual(Array.from(q[0].options.filter(x=>x.exclusive).map(x=>x.code)),["H"]);
});