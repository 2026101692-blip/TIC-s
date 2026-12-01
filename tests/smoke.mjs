// Testes de navegação em navegador real para celular e desktop.
// Rodam no GitHub Actions, não registram informações no Supabase.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, sep, extname } from "node:path";
import { chromium } from "playwright";

const root=process.cwd();
const types={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".svg":"image/svg+xml",".jpg":"image/jpeg"};
const server=createServer(async(req,res)=>{
  let filename;
  try {
    const url=new URL(req.url,"http://localhost");
    filename=resolve(root,decodeURIComponent(url.pathname).replace(new RegExp("^/+"),"")||"index.html");
    if(!filename.startsWith(root+sep))throw Error("Caminho inválido");
    const bytes=await readFile(filename);
    res.writeHead(200,{"Content-Type":types[extname(filename)]||"application/octet-stream"});
    res.end(bytes);
  }catch{res.writeHead(404);res.end("Not found");}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const address=server.address(),url="http://127.0.0.1:"+address.port+"/";
const browser=await chromium.launch({headless:true});
const testCases=[
  {name:"celular",viewport:{width:390,height:844},reducedMotion:"reduce"},
  {name:"desktop",viewport:{width:1365,height:900},reducedMotion:"no-preference"}
];
try{
  for(const spec of testCases){
    const context=await browser.newContext({viewport:spec.viewport,reducedMotion:spec.reducedMotion});
    const page=await context.newPage();
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    // Não depender de conexão externa nos testes de interface.
    await page.route("https://raw.githubusercontent.com/**",route=>route.fulfill({
      status:200,contentType:"image/svg+xml",body:'<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><rect width="4" height="4" fill="#666"/></svg>'
    }));
    await page.route("https://fonts.googleapis.com/**",route=>route.abort());
    await page.route("https://fonts.gstatic.com/**",route=>route.abort());
    await page.goto(url,{waitUntil:"domcontentloaded"});
    await page.locator("#visitor-name").fill("Pessoa de teste");
    await page.locator("#visitor-intro-form button[type=submit]").click();
    await page.locator('button[data-choose="obra-07"]').click();
    await page.locator("#visitor-name-room").waitFor({timeout:15000});
    assert.equal(await page.locator("#visitor-name-room").inputValue(),"Pessoa de teste");
    assert.equal(await page.locator(".visitor-audio-side button").isDisabled(),true);
    await page.locator('input[name="perception"]').first().check();
    await page.locator('#visitor-form button[type="submit"]').click();
    await page.locator(".museum-gallery-progress").waitFor({timeout:20000});
    await page.locator('button[data-choose="obra-23"]').click();
    await page.locator(".visitor-frame img").waitFor({timeout:15000});
    assert.equal(await page.locator("#visitor-name-room").inputValue(),"Pessoa de teste");
    await page.reload({waitUntil:"domcontentloaded"});
    assert.equal(await page.locator("#visitor-name").inputValue(),"");
    assert.equal(errors.length,0,"Erros de JavaScript: "+errors.join(" | "));
    console.log("Navegação validada: "+spec.name);
    await context.close();
  }
}finally{
  await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
