const test=require("node:test");
const assert=require("node:assert/strict");
const analysis=require("../research-analysis.js");
const question=(id,phase,prompt)=>({id,phase,prompt,multiple:true,options:[
  {code:"A",text:"Figura principal"},{code:"B",text:"Ambiente e fundo"}
]});
const questions=[question("q-before","before","O que você percebe?"),
  question("q-after","after","O que você percebe?")];
const sessions=[
 {id:"s1",created_at:"2026-11-30T10:00:00Z",display_name:"Nome pessoal"},
 {id:"s2",created_at:"2026-11-30T10:10:00Z",display_name:"Outro nome"}
];
const response=(session,artwork,phase,code)=>({
  session_id:session,artwork_id:artwork,phase,
  answers:[{question_id:phase==="before"?"q-before":"q-after",selections:[code]}],
  media_mode:phase==="after"?"audio":null
});
test("Compara mesma sessão, mesma obra e pergunta equivalente",()=>{
  const r=analysis.buildPairedAnalysis(sessions,[
    response("s1","obra1","before","A"),response("s1","obra1","after","B"),
    response("s1","obra2","before","A"),
    response("s2","obra2","after","B")
  ],questions);
  assert.equal(r.matchedQuestions,1);
  assert.equal(r.rows.length,1);
  assert.equal(r.rows[0].changed,"sim");
  assert.equal(r.rows[0].participant_code,"P0001");
  assert.equal(r.summaries[0].changed,1);
});
test("Não compara perguntas diferentes ou ambíguas",()=>{
  const changed=[question("b","before","Pergunta A"),question("a","after","Pergunta B")];
  assert.equal(analysis.buildPairedAnalysis(sessions,[],changed).matchedQuestions,0);
  const duplicated=[...questions,question("q-after-duplicate","after","O que você percebe?")];
  assert.equal(analysis.buildPairedAnalysis(sessions,[],duplicated).matchedQuestions,0);
});
test("A análise não expõe nomes nas linhas de exportação",()=>{
  const r=analysis.buildPairedAnalysis(sessions,[
    response("s1","obra1","before","A"),response("s1","obra1","after","A")
  ],questions);
  assert.equal(r.rows[0].changed,"não");
  assert.equal(r.rows[0].participant_code,"P0001");
  assert.ok(!JSON.stringify(r.rows).includes("Nome pessoal"));
  assert.ok(!JSON.stringify(r.rows).includes("s1"));
});
