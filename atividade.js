(function(){
"use strict";
const root=document.getElementById("app"),api=window.MUSEUM_API;
if(!root||!api)return;
const db=api.client,esc=api.escape,store="tics-description-response-v1",descStore="tics-description-card-v1";
let busy=false,session=null;
function layout(title,subtitle,body){root.innerHTML='<section class="workshop-view"><div class="workshop-panel"><span class="museum-kicker">TIC-s · Museu de Percepções</span><h1>'+esc(title)+'</h1><p class="workshop-subtitle">'+esc(subtitle)+'</p>'+body+'<p id="activity-error" class="museum-error" role="alert" hidden></p></div></section>';window.scrollTo(0,0);}
const button=(id,label)=>'<button id="'+id+'" type="button" class="museum-btn">'+esc(label)+'</button>';
function error(e){const box=root.querySelector("#activity-error");if(box){box.textContent=api.errorMessage(e);box.hidden=false;}}
async function rpc(action,code=null,id=null,payload=null){const r=await db.rpc("description_activity",{p_action:action,p_code:code,p_session:id,p_payload:payload});if(r.error)throw r.error;return r.data;}
async function run(fn){if(busy)return;busy=true;const controls=[...root.querySelectorAll("button")];controls.forEach(b=>b.disabled=true);try{await fn();}catch(e){error(e);}finally{busy=false;controls.forEach(b=>b.disabled=false);}}
function image(w){return w.image_path?db.storage.from("gallery-images").getPublicUrl(w.image_path).data.publicUrl:w.image_url;}
function home(){
 layout("Qual é o seu papel?","Escolha como você vai participar da atividade.",'<div class="activity-role-grid"><button id="describe" class="activity-role" type="button"><strong>Descrever</strong><span>Receba uma imagem e compartilhe o código com quem vai ouvir a descrição.</span></button><button id="respond" class="activity-role" type="button"><strong>Responder</strong><span>Digite o código recebido, responda às perguntas e escolha a imagem.</span></button></div>');
 root.querySelector("#describe").onclick=()=>run(async()=>{let d;try{d=JSON.parse(sessionStorage.getItem(descStore)||"null");}catch{}if(!d){d=await rpc("create");sessionStorage.setItem(descStore,JSON.stringify(d));}describe(d);});
 root.querySelector("#respond").onclick=joinForm;
}
function describe(d){
 layout("Descreva esta imagem","Mostre apenas o código ao respondente. Descreva a imagem em voz alta, sem mostrar a tela.",'<div class="activity-original"><img src="'+esc(image(d.image))+'" alt="Imagem a ser descrita"></div><div class="activity-code"><span>Código da descrição</span><strong>'+esc(d.code)+'</strong><p>O mesmo código pode ser usado por várias pessoas.</p>'+button("copy-code","Copiar código")+'</div><div class="museum-actions">'+button("new-image","Receber outra imagem")+'<button type="button" id="back" class="museum-btn secondary">Voltar ao início</button></div>');
 root.querySelector("#copy-code").onclick=async()=>{try{await navigator.clipboard.writeText(d.code);root.querySelector("#copy-code").textContent="Código copiado";}catch{error(Error("Copie manualmente o código exibido."));}};
 root.querySelector("#new-image").onclick=()=>run(async()=>{const next=await rpc("create");sessionStorage.setItem(descStore,JSON.stringify(next));describe(next);});
 root.querySelector("#back").onclick=home;
}
function joinForm(){
 layout("Responder","Ouça a descrição e digite o código que a pessoa compartilhou.",'<form id="join-form" class="workshop-form"><div class="field"><label for="description-code">Código da descrição (ex.: A7)</label><input id="description-code" maxlength="8" minlength="2" required autocomplete="off" autocapitalize="characters" placeholder="Ex.: A7" pattern="([A-Za-z][0-9]|[A-Fa-f0-9]{8})"></div><label class="workshop-consent"><input type="checkbox" required> Concordo com o registro anônimo de minhas respostas para análise da atividade.</label><button class="museum-btn" type="submit">Responder às perguntas</button></form><div class="museum-actions"><button id="back" class="museum-btn secondary" type="button">Voltar</button></div>');
 root.querySelector("#back").onclick=home;
 root.querySelector("#join-form").onsubmit=e=>{e.preventDefault();const code=root.querySelector("#description-code").value.trim().toUpperCase();run(async()=>{let saved;try{saved=JSON.parse(sessionStorage.getItem(store)||"null");}catch{}let result;if(saved?.code===code){result=await rpc("resume",null,saved.session);}else{result=await rpc("join",code);}sessionStorage.setItem(store,JSON.stringify({code:result.code,session:result.session}));render(result);});};
}
function render(result){session=result.session;if(result.step==="survey")survey(result);else if(result.step==="choice")choice(result);else finish();}
function survey(result){
 const fields=result.questions.map((q,i)=>'<fieldset class="form-question" data-id="'+esc(q.id)+'"><legend>'+(i+1)+'. '+esc(q.prompt)+'</legend><p class="form-question-hint">'+(q.multiple?"Marque uma ou mais opções.":"Marque uma opção.")+'</p>'+q.options.map(o=>'<label class="workshop-answer"><input type="'+(q.multiple?"checkbox":"radio")+'" name="q-'+esc(q.id)+'" value="'+esc(o.code)+'"><span><strong>'+esc(o.code)+')</strong> '+esc(o.text)+'</span></label>').join("")+'</fieldset>').join("");
 layout("Questionário de percepção","Responda com base na descrição ouvida. A imagem não será mostrada nesta etapa.",'<form class="workshop-form" id="survey">'+fields+'<button type="submit" class="museum-btn">Registrar respostas e escolher imagem →</button></form>');
 root.querySelector("#survey").onsubmit=e=>{e.preventDefault();const answers=[...root.querySelectorAll("fieldset[data-id]")].map(q=>({question_id:q.dataset.id,selections:[...q.querySelectorAll("input:checked")].map(i=>i.value)}));if(answers.some(a=>!a.selections.length)){error(Error("Responda todas as perguntas."));return;}run(async()=>render(await rpc("answers",null,session,answers)));};
}
function choice(result){
 const cards=result.choices.map((w,i)=>'<label class="workshop-art-option"><input type="radio" name="guess" value="'+esc(w.id)+'" aria-label="Imagem '+(i+1)+'" required><span class="workshop-art-frame"><img loading="lazy" src="'+esc(image(w))+'" alt="Imagem '+(i+1)+'"></span></label>').join("");
 layout("Qual imagem você imaginou?","Escolha a imagem que melhor corresponde à descrição.",'<form class="workshop-form" id="choice"><div class="workshop-choice-grid">'+cards+'</div><button class="museum-btn" type="submit">Confirmar escolha</button></form>');
 root.querySelector("#choice").onsubmit=e=>{e.preventDefault();const selected=root.querySelector("input[name=guess]:checked");if(!selected)return;run(async()=>render(await rpc("guess",null,session,{artwork_id:selected.value})));};
}
function finish(){layout("Participação concluída","Suas respostas e a imagem escolhida foram registradas. Obrigado por participar!",button("back","Voltar ao início"));root.querySelector("#back").onclick=home;}
if(!api.configured){layout("Serviço indisponível","Atualize a página e tente novamente.","");return;}
home();
}());
