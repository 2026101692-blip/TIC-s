// Chromium: três rodadas e painel ADM, sem alterar o banco real.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {resolve,sep,extname} from "node:path";
import {chromium} from "playwright";
const base=process.cwd(),mime={".html":"text/html",".js":"text/javascript",".css":"text/css",".svg":"image/svg+xml"};
const server=createServer(async(req,res)=>{
  try{
    const path=resolve(base,decodeURIComponent(new URL(req.url,"http://localhost").pathname).replace(/^\/+/,"")||"index.html");
    if(!path.startsWith(base+sep))throw Error("invalid");
    res.writeHead(200,{"Content-Type":mime[extname(path)]||"application/octet-stream"});res.end(await readFile(path));
  }catch{res.writeHead(404);res.end("Not found");}
});
await new Promise(done=>server.listen(0,"127.0.0.1",done));
const host="http://127.0.0.1:"+server.address().port+"/";
const questionSql=await readFile(resolve(base,"supabase/migrations/20261201221000_oficina_cinco_questoes.sql"),"utf8");
const completeQuestions=JSON.parse(questionSql.split("$questionario$")[1]).map(q=>({...q,id:"q"+q.position,active:true}));
const fake=String.raw`
window.__writes=[];
window.supabase={createClient:function(){
  const data={
    admins:[{user_id:"adm"}],
    workshop_settings:[{singleton:1,correct_artwork_id:"obra-2"}],
    workshop_stages:[
      {stage:"colega",label:"Audiodescrição do colega",audio_path:location.search.includes("presencial")?null:"a.mp3",transcript:"Transcrição A",position:1,active:true},
      {stage:"chatgpt",label:"Audiodescrição com ChatGPT",audio_path:location.search.includes("presencial")?null:"b.mp3",transcript:"Transcrição B",position:2,active:true},
      {stage:"museologica",label:"Audiodescrição museológica",audio_path:location.search.includes("presencial")?null:"c.mp3",transcript:"Transcrição C",position:3,active:true}
    ],
    workshop_questions:${JSON.stringify(completeQuestions)},
    gallery_artworks:[
      {id:"obra-1",title:"Primeira obra",artist:"Artista 1",position:1,active:true,image_url:"https://example.com/a.jpg",image_path:null},
      {id:"obra-2",title:"Segunda obra",artist:"Artista 2",position:2,active:true,image_url:"https://example.com/b.jpg",image_path:null}
    ],
    description_codes:[],description_responses:[],
    workshop_sessions:/\/(?:apresentador|estatisticas)\.html$/.test(location.pathname)?[{id:"session-id",owner_id:null,created_at:"2026-12-01T10:00:00Z"}]:[],workshop_answers:[],workshop_guesses:[]
  };
  const target=data.gallery_artworks[1];
  data.description_codes=[{code:"A7",description_type:"human",artwork_id:target.id,artwork_snapshot:target,created_at:"2026-12-02T12:00:00Z"}];
  data.description_responses=[{id:"response-1",code:"A7",guessed_artwork_id:"obra-1",answers:data.workshop_questions.map(q=>({question_id:q.id,prompt:q.prompt,options:q.options,selections:["A"]}))}];
  if(location.search.includes("vazio")){data.description_codes=[];data.description_responses=[];}
  function query(table){
    let filters=[],newRows=null,patch=null,removing=false;
    function run(single){
      const records=(data[table]||[]).filter(r=>filters.every(([k,v])=>r[k]===v));
      if(removing){data[table]=data[table].filter(r=>!records.includes(r));return {data:null,error:null};}
      if(newRows){
        const rows=newRows.map(r=>({...r,id:r.id||"session-id"}));
        data[table].push(...rows);
        window.__writes.push({table,rows});
        return {data:single?rows[0]:null,error:null};
      }
      if(patch){records.forEach(r=>Object.assign(r,patch));return {data:null,error:null};}
      return {data:single?records[0]||null:records,error:null};
    }
    const q={
      select(){return q},eq(k,v){filters.push([k,v]);return q},order(){return q},range(){return q},
      insert(r){newRows=Array.isArray(r)?r:[r];return q},update(r){patch=r;return q},delete(){removing=true;return q},
      single(){return Promise.resolve(run(true))},maybeSingle(){return Promise.resolve(run(true))},
      then(ok,bad){return Promise.resolve(run(false)).then(ok,bad)}
    };
    return q;
  }
  return {
    auth:{
      getUser(){return Promise.resolve({data:{user:/\/(?:apresentador|estatisticas)\.html$/.test(location.pathname)?
        {id:"adm",is_anonymous:false}:{id:"visitor",is_anonymous:true}},error:null})},
      signInAnonymously(){window.__unexpectedAnonymousAuth=true;return Promise.resolve({data:null,error:{message:"Anonymous sign-ins are disabled"}})},
      signOut(){return Promise.resolve({error:null})}
    },
    from:query,
    rpc(name,args={}){
      if(name==="description_activity"){
        const p=args.p_action;
        if(p==="catalogue")return Promise.resolve({data:{artworks:data.gallery_artworks.filter(w=>w.active)},error:null});
        if(p==="create"){const selected=data.gallery_artworks.find(w=>w.id===args.p_payload?.artwork_id);return Promise.resolve({data:{code:"A7",image:selected,description_type:args.p_payload.description_type},error:null});}
        if(p==="join"&&args.p_code!=="A7")return Promise.resolve({data:null,error:{message:"Código inválido"}});
        if(p==="join"||p==="resume")return Promise.resolve({data:{session:"response-1",code:"A7",questions:data.workshop_questions,step:"survey"},error:null});
        window.__writes.push({action:p,payload:args.p_payload});
        if(p==="answers")return Promise.resolve({data:{session:"response-1",step:"choice",choices:data.gallery_artworks},error:null});
        if(p==="guess")return Promise.resolve({data:{session:"response-1",step:"done"},error:null});
      }
      if(name==="workshop_start_guest"){
        const id="session-id";
        const row={id,owner_id:null,consent_version:"oficina-v3-sem-identificacao"};
        data.workshop_sessions.push(row);
        window.__writes.push({table:"workshop_sessions",rows:[row]});
        return Promise.resolve({data:id,error:null});
      }
      if(name==="workshop_resume_guest"){
        const match=data.workshop_sessions.find(s=>s.id===args.p_session_id);
        return Promise.resolve({data:match?{
          questions:data.workshop_questions,
          answers:data.workshop_answers.filter(a=>a.session_id===match.id).map(a=>a.stage),
          guesses:data.workshop_guesses.filter(g=>g.session_id===match.id).map(g=>g.stage)
        }:null,error:null});
      }
      if(name==="workshop_submit_answers_guest"){
        const row={session_id:args.p_session_id,stage:args.p_stage,
          answers:args.p_answers,media_mode:args.p_media_mode};
        data.workshop_answers.push(row);
        window.__writes.push({table:"workshop_answers",rows:[row]});
        return Promise.resolve({data:true,error:null});
      }
      if(name==="workshop_submit_guess_guest"){
        const row={session_id:args.p_session_id,stage:args.p_stage,artwork_id:args.p_artwork_id};
        data.workshop_guesses.push(row);
        window.__writes.push({table:"workshop_guesses",rows:[row]});
        return Promise.resolve({data:true,error:null});
      }
      return Promise.resolve({data:true,error:null});
    },
    storage:{from(bucket){return {getPublicUrl(path){return {data:{publicUrl:"https://example.com/"+bucket+"/"+path}}},upload(path){return Promise.resolve({data:{path},error:null})},remove(){return Promise.resolve({data:[],error:null})}}}}
  };
}};
`;
const browser=await chromium.launch({headless:true});
try{
  for(const viewport of [{width:390,height:844},{width:1365,height:900}]){
    const context=await browser.newContext({viewport});
    const page=await context.newPage(),errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.route("https://cdn.jsdelivr.net/npm/@supabase/**",r=>r.fulfill({status:200,contentType:"text/javascript",body:fake}));
    await page.route("https://example.com/**",r=>r.fulfill({status:200,body:"",contentType:"audio/mpeg"}));
    await page.route("https://fonts.googleapis.com/**",r=>r.abort());
    await page.route("https://fonts.gstatic.com/**",r=>r.abort());
    const live=viewport.width===390;
    await page.goto(host+"oficina-legado.html"+(live?"?presencial":""),{waitUntil:"domcontentloaded"});
    await page.locator("#workshop-consent").waitFor();
    assert.equal(await page.locator("#workshop-name").count(),0);
    assert.equal(await page.evaluate(()=>Boolean(window.__unexpectedAnonymousAuth)),false);
    await page.locator("#workshop-consent").check();
    await page.locator("#workshop-start button[type=submit]").click();
    for(let i=0;i<3;i++){
      await page.locator("#workshop-live").waitFor();
      assert.equal(await page.locator("#workshop-player").count(),0);
      assert.ok((await page.locator("#app").textContent()).includes(["Primeira escuta","Segunda escuta","Terceira escuta"][i]));
      assert.doesNotMatch(await page.locator("#app").textContent(),/ChatGPT|museológica|Áudio gravado/i);
      await page.locator("#workshop-live").click();
      await page.locator("#workshop-survey").waitFor();
      assert.equal(await page.locator(".workshop-art-option").count(),0);
      assert.equal(await page.locator("#workshop-survey fieldset").count(),5);
      assert.equal(await page.locator("#workshop-survey input[type=checkbox]").count(),40);
      for(const q of completeQuestions){
        const options=page.locator('input[name="q-'+q.id+'"]');
        await options.first().check();
        await options.last().check();
        assert.equal(await options.first().isChecked(),true);
        assert.equal(await options.last().isChecked(),true);
      }
      await page.locator("#workshop-survey button[type=submit]").click();
      await page.locator("#workshop-choice").waitFor();
      assert.equal(await page.locator(".workshop-art-option").count(),2);
      assert.doesNotMatch(await page.locator(".workshop-choice-grid").textContent(),/Primeira obra|Segunda obra|Artista/);
      await page.locator('input[name="guessed-artwork"]').first().check();
      await page.locator("#workshop-choice button[type=submit]").click();
    }
    await page.locator(".museum-hero h1").waitFor();
    assert.match(await page.locator(".museum-hero h1").textContent(),/concluída/i);
    assert.equal(await page.evaluate(()=>Boolean(window.__unexpectedAnonymousAuth)),false);
    const writes=await page.evaluate(()=>window.__writes);
    assert.equal(writes.find(x=>x.table==="workshop_sessions").rows[0].display_name,undefined);
    assert.deepEqual(writes.filter(x=>x.table==="workshop_answers").map(x=>x.rows[0].stage),["colega","chatgpt","museologica"]);
    assert.deepEqual(writes.filter(x=>x.table==="workshop_guesses").map(x=>x.rows[0].stage),["colega","chatgpt","museologica"]);
    assert.deepEqual(writes.filter(x=>x.table==="workshop_answers").map(x=>x.rows[0].media_mode),Array(3).fill("live"));
    for(const w of writes.filter(x=>x.table==="workshop_answers")){
      assert.equal(w.rows[0].answers.length,5);
      for(const answer of w.rows[0].answers)assert.deepEqual(answer.selections,["A","H"]);
    }
    await page.goto(host+"apresentador.html",{waitUntil:"domcontentloaded"});
    await page.locator(".config-images").waitFor();
    assert.equal(await page.locator(".config-image").count(),2);
    await page.locator("#config-files").setInputFiles({name:"teste.png",mimeType:"image/png",buffer:Buffer.from("test-image")});
    await page.locator("#config-upload button[type=submit]").click();
    await page.locator(".config-image").filter({hasText:"teste"}).waitFor();
    assert.equal(await page.locator(".config-image").count(),3);
    await page.locator(".config-image").filter({hasText:"teste"}).locator("button").click();
    await page.locator(".config-image").filter({hasText:"teste"}).waitFor({state:"detached"});
    await page.locator('[data-config-section="questions"]').click();
    assert.equal(await page.locator(".config-question").count(),5);
    await page.locator("#new-question").click();
    await page.locator("#config-prompt").fill("Uma pergunta de teste?");
    await page.locator("#config-options input").nth(0).fill("Sim");
    await page.locator("#config-options input").nth(1).fill("Não");
    await page.locator("#config-question-form button[type=submit]").click();
    await page.locator(".config-question").filter({hasText:"Uma pergunta de teste?"}).waitFor();
    assert.equal(await page.locator(".config-question").count(),6);
    await page.locator(".config-question").filter({hasText:"Uma pergunta de teste?"}).locator("[data-toggle-question]").click();
    await page.locator(".config-question").filter({hasText:"Uma pergunta de teste?"}).filter({hasText:"Arquivada"}).waitFor();
    page.once("dialog",d=>d.dismiss());
    await page.locator(".config-question").filter({hasText:"Uma pergunta de teste?"}).locator("[data-delete-question]").click();
    assert.equal(await page.locator(".config-question").filter({hasText:"Uma pergunta de teste?"}).count(),1);
    page.once("dialog",d=>d.accept());
    await page.locator(".config-question").filter({hasText:"Uma pergunta de teste?"}).locator("[data-delete-question]").click();
    await page.locator(".config-question").filter({hasText:"Uma pergunta de teste?"}).waitFor({state:"detached"});
    assert.equal(await page.locator(".config-question").count(),5);
    const originalUrl=page.url().split("#")[0];
    await page.locator('[data-panel-tab="stats"]').click();
    await page.locator(".dashboard-grid").waitFor();
    assert.equal(page.url().split("#")[0],originalUrl);
    await page.locator('[data-panel-tab="config"]').click();
    await page.locator(".config-questions").waitFor();
    assert.equal(page.url().split("#")[0],originalUrl);
    await page.goto(host,{waitUntil:"domcontentloaded"});
    await page.locator(".activity-lobby h1").waitFor();
    assert.match(await page.locator(".activity-lobby h1").textContent(),/Museu das.*Percepções/);
    assert.equal(await page.locator(".activity-role").count(),2);
    await page.locator("#describe").click();
    await page.locator('[name="description-type"]').first().waitFor();
    assert.equal(await page.locator('[name="description-type"]').count(),3);
    assert.equal(await page.locator("#descriptor-form").count(),0);
    await page.locator('[name="description-type"][value="human"]').check();
    await page.locator("#descriptor-form").waitFor();
    await page.locator("#museum-transition.museum-walking").waitFor();
    assert.equal(await page.locator("[data-descriptor-art]").count(),2);
    await page.locator('[data-descriptor-art="obra-2"]').click();
    await page.locator(".activity-code strong").waitFor();
    assert.match(await page.locator(".descriptor-plaque").textContent(),/Segunda obra.*Descrição humana/);
    assert.equal(await page.locator(".activity-code strong").textContent(),"A7");
    assert.equal(await page.locator(".activity-original img").count(),1);
    assert.equal(await page.locator(".activity-original.art-frame").count(),1);
    await page.locator("#back").click();
    await page.locator("#respond").click();
    await page.locator("#description-code").fill("Z9");
    await page.locator("#join-form input[type=checkbox]").check();
    await page.locator("#join-form button[type=submit]").click();
    await page.locator("#activity-error").waitFor();
    await page.locator("#description-code").fill("A7");
    await page.locator("#join-form button[type=submit]").click();
    await page.locator("#survey").waitFor();
    assert.equal(await page.locator(".activity-progress [aria-current=step]").textContent(),"2Percepção");
    assert.equal(await page.locator("#survey img").count(),0);
    assert.equal(await page.locator("#survey fieldset").count(),5);
    for(const q of completeQuestions)await page.locator('input[name="q-'+q.id+'"]').first().check();
    await page.locator("#survey button[type=submit]").click();
    await page.locator("#choice").waitFor();
    assert.equal(await page.locator(".workshop-art-option").count(),2);
    await page.locator("input[name=guess]").first().check();
    await page.locator("#choice button[type=submit]").click();
    await page.locator("#app h1").filter({hasText:"Participação concluída"}).waitFor();
    const activityWrites=await page.evaluate(()=>window.__writes);
    assert.deepEqual(activityWrites.map(w=>w.action),["answers","guess"]);
    assert.equal(activityWrites[0].payload.length,5);
    assert.equal(activityWrites[1].payload.artwork_id,"obra-1");
    await page.goto(host+"estatisticas.html",{waitUntil:"domcontentloaded"});
    await page.locator("#code-filter").waitFor();
    await page.locator('[name="modality-filter"][value="ai"]').check();
    assert.equal(await page.locator(".dashboard-image").count(),0);
    await page.locator('[name="modality-filter"][value="human"]').check();
    assert.equal(await page.locator(".dashboard-image").count(),1);
    await page.locator('[name="modality-filter"][value="all"]').check();
    await page.locator("#code-filter").selectOption("A7");
    assert.match(await page.locator(".presenter-table-wrap").textContent(),/Segunda obra/);
    assert.match(await page.locator(".presenter-table-wrap").textContent(),/Primeira obra/);
    assert.match(await page.locator(".presenter-table-wrap").textContent(),/Diferente/);
    assert.equal(await page.locator(".presenter-question-stats").count(),5);
    assert.equal(await page.locator(".dashboard-image[open]").count(),0);
    await page.locator(".dashboard-image summary").first().click();
    assert.equal(await page.locator(".dashboard-image[open]").count(),1);
    await page.locator(".dashboard-code summary").first().click();
    assert.equal(await page.locator(".dashboard-vote").count(),1);
    await page.locator(".dashboard-legend summary").first().click();
    assert.equal(await page.locator(".dashboard-legend[open]").count(),1);
    assert.equal(await page.locator(".dashboard-individual[open]").count(),0);
    await page.goto(host+"estatisticas.html?vazio",{waitUntil:"domcontentloaded"});
    await page.locator(".dashboard-empty").waitFor();
    assert.equal(await page.locator(".dashboard-question").count(),5);
    assert.equal(await page.locator(".dashboard-bar > strong").filter({hasText:"—"}).count(),40);
    assert.equal(await page.locator(".dashboard-image").count(),0);
    assert.deepEqual(await page.locator(".dashboard-metrics article > strong").allTextContents(),["0","0","0","—"]);
    assert.equal(errors.length,0,errors.join(" | "));
    console.log("Oficina e apresentador aprovados: "+viewport.width+"px");
    await context.close();
  }
}finally{await browser.close();await new Promise(ok=>server.close(ok));}
