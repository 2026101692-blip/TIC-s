// Testes de navegação em navegador real: backend simulado, sem gravar dados reais.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, sep, extname } from "node:path";
import { chromium } from "playwright";

const root=process.cwd();
const types={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".svg":"image/svg+xml",".jpg":"image/jpeg"};
const server=createServer(async(req,res)=>{
  try {
    const url=new URL(req.url,"http://localhost");
    const filename=resolve(root,decodeURIComponent(url.pathname).replace(new RegExp("^/+"),"")||"index.html");
    if(!filename.startsWith(root+sep))throw Error("Caminho inválido");
    const bytes=await readFile(filename);
    res.writeHead(200,{"Content-Type":types[extname(filename)]||"application/octet-stream"});
    res.end(bytes);
  }catch{res.writeHead(404);res.end("Not found");}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const url="http://127.0.0.1:"+server.address().port+"/";
const mockBackend=String.raw`
window.__writes=[];
window.supabase={createClient:function(){
const works=[
 {id:"obra-07",title:"Duas Amigas",artist:"Ernesto de Fiori",year_label:"1943",image_url:"https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-07.jpg",image_path:null,audio_path:null,transcript:"",position:7,active:true},
 {id:"obra-23",title:"Charlotte e Sarah Carteret-Hardy",artist:"Thomas Lawrence",year_label:"1801",image_url:"https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-23.jpg",image_path:null,audio_path:null,transcript:"",position:23,active:true}
];
const qs=works.map((w,i)=>({id:"question-"+i,artwork_id:w.id,prompt:"O que você conseguiu imaginar melhor na obra?",options:[{code:"A",text:"A cena principal"},{code:"H",text:"Não consegui imaginar",exclusive:true}],position:1,multiple:true,active:true}));
return{
 from(table){return{
   select(){return this},
   eq(k,v){this._filter=(this._filter||[]).concat([[k,v]]);return this},
   order(){return this},
   insert(rows){window.__writes.push({table,rows});return Promise.resolve({error:null})},
   then(ok,bad){let data=table==="gallery_artworks"?works:table==="gallery_questions"?qs:[];for(const [key,value] of(this._filter||[]))data=data.filter(x=>x[key]===value);return Promise.resolve({data,error:null}).then(ok,bad)}
 }},
 storage:{from(bucket){return{getPublicUrl(path){return {data:{publicUrl:"https://example.com/"+bucket+"/"+path}}}}}}
};
}};
`;
const browser=await chromium.launch({headless:true});
const specs=[
 {name:"celular",viewport:{width:390,height:844},reducedMotion:"reduce"},
 {name:"desktop",viewport:{width:1365,height:900},reducedMotion:"no-preference"}
];
try{
  for(const spec of specs){
    const context=await browser.newContext({viewport:spec.viewport,reducedMotion:spec.reducedMotion});
    const page=await context.newPage(),errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.route("https://cdn.jsdelivr.net/npm/@supabase/**",route=>route.fulfill({status:200,contentType:"text/javascript",body:mockBackend}));
    await page.route("https://raw.githubusercontent.com/**",route=>route.fulfill({status:200,contentType:"image/svg+xml",body:'<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>'}));
    await page.route("https://fonts.googleapis.com/**",route=>route.abort());
    await page.route("https://fonts.gstatic.com/**",route=>route.abort());
    await page.goto(url,{waitUntil:"domcontentloaded"});
    await page.locator("#visitor-name").waitFor();
    await page.locator('button[data-choose="obra-07"]').click();
    assert.equal(await page.locator("#visitor-error").isVisible(),true,"Consentimento obrigatório");
    await page.locator("#visitor-name").fill("Pessoa de teste");
    await page.locator("#visitor-consent").check();
    await page.locator('#visitor-intro-form button[type="submit"]').click();
    await page.locator('button[data-choose="obra-07"]').click();
    await page.locator(".visitor-frame img").waitFor({timeout:15000});
    assert.match(await page.locator(".visitor-welcome").textContent(),/Pessoa de teste/);
    assert.equal(await page.locator(".visitor-audio-side button").isDisabled(),true);
    await page.locator('input[name^="perception-"]').first().check();
    await page.locator('#visitor-form button[type="submit"]').click();
    await page.locator(".museum-gallery-progress").waitFor({timeout:20000});
    const recorded=await page.evaluate(()=>window.__writes);
    assert.ok(recorded.some(x=>x.table==="gallery_visits"),"A visita foi registrada");
    assert.ok(recorded.some(x=>x.table==="gallery_answers"),"As respostas foram registradas");
    await page.locator('button[data-choose="obra-23"]').click();
    await page.locator(".visitor-frame img").waitFor({timeout:15000});
    assert.match(await page.locator(".visitor-welcome").textContent(),/Pessoa de teste/);
    await page.reload({waitUntil:"domcontentloaded"});
    await page.locator("#visitor-name").waitFor();
    assert.equal(await page.locator("#visitor-name").inputValue(),"");
    assert.equal(errors.length,0,"Erros JavaScript: "+errors.join(" | "));
    console.log("Fluxo consentido verificado: "+spec.name);
    await context.close();
  }
}finally{
  await browser.close();await new Promise(resolve=>server.close(resolve));
}
