(function(){
"use strict";
const root=document.getElementById("app"),api=window.MUSEUM_API;
if(!root||!api)return;
const db=api.client,esc=api.escape,store="tics-description-response-v3",descStore="tics-description-card-v3";
let busy=false,session=null;
const descriptionTypes={human:"Descrição humana",ai:"Descrição IA",museological:"Descrição museológica"};
const curtain=document.getElementById("museum-transition");
let entranceTimer;
let corridorTimer;
function walkMuseum(){
 if(!curtain||window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
 clearTimeout(entranceTimer);clearTimeout(corridorTimer);curtain.classList.remove("active","museum-walking");
 curtain.querySelector(".transition-caption").textContent="Percorrendo a galeria";
 void curtain.offsetWidth;curtain.classList.add("active","museum-walking");
 corridorTimer=setTimeout(()=>curtain.classList.remove("active","museum-walking"),1900);
}
function reveal(message){if(!curtain||window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;clearTimeout(entranceTimer);clearTimeout(corridorTimer);curtain.classList.remove("museum-walking");curtain.querySelector(".transition-caption").textContent=message;curtain.classList.remove("active");void curtain.offsetWidth;curtain.classList.add("active");entranceTimer=setTimeout(()=>curtain.classList.remove("active"),1250);}
function progress(step){return '<nav class="activity-progress" aria-label="Etapas da atividade">'+["Código","Percepção","Escolha"].map((name,i)=>'<span class="'+(i===step?"current":i<step?"passed":"") +'" '+(i===step?'aria-current="step"':"")+'><i>'+(i+1)+'</i>'+name+'</span>').join("")+'</nav>';}
const symbols={eye:`<svg viewBox="0 0 64 64" fill="none" aria-hidden="true"><path d="M5 32Q32 7 59 32Q32 57 5 32Z" stroke="currentColor" stroke-width="1.6"/><circle cx="32" cy="32" r="10" stroke="currentColor" stroke-width="1.6"/><circle cx="32" cy="32" r="3" fill="currentColor"/><path d="M32 4v9M32 51v9" stroke="currentColor" stroke-width="1.4"/></svg>`,ear:`<svg viewBox="0 0 64 64" fill="none" aria-hidden="true"><path d="M17 27c-2-15 11-23 22-18 14 5 15 23 4 32-6 5-7 14-15 14-6 0-9-4-9-9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M25 26c0-8 9-12 14-6 6 7-5 12-7 18M8 20v18M3 26v6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`};
function layout(title,subtitle,body,scene="paper",step=-1){root.dataset.scene=scene;root.innerHTML='<section class="workshop-view activity-scene activity-'+scene+'"><div class="workshop-panel"><span class="museum-kicker">TIC-s · Museu das Percepções</span>'+(step>=0?progress(step):"")+'<h1 tabindex="-1">'+esc(title)+'</h1><p class="workshop-subtitle">'+esc(subtitle)+'</p>'+body+'<p id="activity-error" class="museum-error" role="alert" hidden></p></div></section>';window.scrollTo({top:0,behavior:"instant"});root.querySelector("h1").focus({preventScroll:true});}
const button=(id,label)=>'<button id="'+id+'" type="button" class="museum-btn">'+esc(label)+'</button>';
function error(e){const box=root.querySelector("#activity-error");if(box){box.textContent=api.errorMessage(e);box.hidden=false;}}
async function rpc(action,code=null,id=null,payload=null){const r=await db.rpc("description_activity",{p_action:action,p_code:code,p_session:id,p_payload:payload});if(r.error)throw r.error;return r.data;}
async function run(fn){if(busy)return;busy=true;const controls=[...root.querySelectorAll("button")];controls.forEach(b=>b.disabled=true);try{await fn();}catch(e){error(e);}finally{busy=false;controls.forEach(b=>b.disabled=false);}}
function image(w){return w.image_path?db.storage.from("gallery-images").getPublicUrl(w.image_path).data.publicUrl:w.image_url;}
function home(){
 root.dataset.scene="home";
 root.innerHTML='<section class="activity-lobby"><div class="lobby-architecture" aria-hidden="true"><i></i><i></i><i></i></div><div class="lobby-content"><span class="museum-kicker">Exposição interativa · TIC-s / IFRS</span><div class="lobby-ornament" aria-hidden="true">✦</div><h1>Museu das<br><em>Percepções</em></h1><p class="lobby-intro">Ver, ouvir, imaginar, interpretar.</p><p class="lobby-question">Escolha como deseja participar da experiência.</p><div class="activity-role-grid"><button id="describe" class="activity-role" type="button"><span class="role-number">01 · O olhar</span><span class="role-icon">'+symbols.eye+'</span><strong>Descrever</strong><span class="role-copy">Observe uma obra e transforme o que vê em palavras.</span><span class="role-cta">Entrar na exposição <b aria-hidden="true">→</b></span></button><button id="respond" class="activity-role" type="button"><span class="role-number">02 · A escuta</span><span class="role-icon">'+symbols.ear+'</span><strong>Responder</strong><span class="role-copy">Ouça, imagine e descubra qual imagem corresponde à descrição.</span><span class="role-cta">Iniciar experiência <b aria-hidden="true">→</b></span></button></div><p class="lobby-note">Uma experiência de arte, escuta e descoberta.</p><p id="activity-error" class="museum-error" role="alert" hidden></p></div></section>';window.scrollTo({top:0,behavior:"instant"});
 root.querySelector("#describe").onclick=()=>run(async()=>{chooseModality();reveal("O olhar abre uma nova perspectiva");});
 root.querySelector("#respond").onclick=()=>{joinForm();reveal("A escuta abre uma nova perspectiva");};
}
function chooseModality(initialType=""){
 const modes=Object.entries(descriptionTypes).map(([key,label])=>'<label class="description-mode"><input type="checkbox" name="description-type" value="'+key+'"><span>'+esc(label)+'</span><b aria-hidden="true">→</b></label>').join("");
 layout("Como deseja descrever?","Escolha uma modalidade para entrar na exposição.",'<div class="descriptor-entry"><div class="entry-emblem" aria-hidden="true">✦</div><fieldset class="description-modes"><legend>Tipo de descrição</legend><div class="description-mode-grid">'+modes+'</div></fieldset><div class="museum-actions"><button id="back" type="button" class="museum-btn secondary">Voltar ao início</button></div></div>',"choice");
 const checks=[...root.querySelectorAll('[name="description-type"]')];
 checks.forEach(c=>c.onchange=()=>{if(!c.checked)return;checks.forEach(other=>{if(other!==c)other.checked=false;});run(async()=>{await chooseDescription(c.value);walkMuseum();});});
 root.querySelector("#back").onclick=home;
}
async function chooseDescription(modality){
 const result=await rpc("catalogue"),works=result.artworks||[];
 const cards=works.map(w=>'<button type="button" class="descriptor-art-button" data-descriptor-art="'+esc(w.id)+'"><span class="workshop-art-frame"><img loading="lazy" src="'+esc(image(w))+'" alt=""></span><span class="activity-art-plaque"><span>'+esc(w.title)+'</span><b aria-hidden="true">→</b></span></button>').join("");
 layout("Galeria das Percepções","Caminhe pela exposição e toque na obra que deseja contemplar.",'<div class="descriptor-gallery-head"><div><span class="descriptor-mode-tag">'+esc(descriptionTypes[modality])+'</span><h2>Acervo da exposição</h2></div><span>'+works.length+' imagens</span></div><div id="descriptor-form" class="workshop-choice-grid descriptor-gallery">'+(cards||'<p>Nenhuma obra disponível.</p>')+'</div><div class="museum-actions"><button id="change-modality" type="button" class="museum-btn secondary">Trocar modalidade</button><button id="back" type="button" class="museum-btn secondary">Voltar ao início</button></div>',"choice");
 root.querySelector("#back").onclick=home;
 root.querySelector("#change-modality").onclick=()=>chooseModality();
 root.querySelectorAll("[data-descriptor-art]").forEach(b=>b.onclick=()=>run(async()=>{const d=await rpc("create",null,null,{description_type:modality,artwork_id:b.dataset.descriptorArt});sessionStorage.setItem(descStore,JSON.stringify(d));describe(d);reveal("A obra escolhida se revela");}));
}

function describe(d){
 layout("Descreva esta imagem","Mostre apenas o código ao respondente. Descreva a imagem em voz alta, sem mostrar a tela.",'<div class="activity-exhibit"><span class="spotlight" aria-hidden="true"></span><div class="activity-original art-frame"><img src="'+esc(image(d.image))+'" alt="Imagem a ser descrita"></div></div><div class="descriptor-plaque"><strong>'+esc(d.image.title||"Imagem escolhida")+'</strong><span>'+esc(descriptionTypes[d.description_type]||"Descrição")+'</span></div><div class="activity-code"><span>Código da descrição</span><strong>'+esc(d.code)+'</strong><p>O mesmo código pode ser usado por várias pessoas.</p>'+button("copy-code","Copiar código")+'</div><div class="museum-actions">'+button("new-image","Escolher outra imagem ou modalidade")+'<button type="button" id="back" class="museum-btn secondary">Voltar ao início</button></div>',"exhibit");
 root.querySelector("#copy-code").onclick=async()=>{try{await navigator.clipboard.writeText(d.code);root.querySelector("#copy-code").textContent="Código copiado";}catch{error(Error("Copie manualmente o código exibido."));}};
 root.querySelector("#new-image").onclick=()=>run(async()=>{chooseModality();});
 root.querySelector("#back").onclick=home;
}
function joinForm(){
 layout("Responder","Ouça a descrição e digite o código que a pessoa compartilhou.",'<form id="join-form" class="workshop-form"><div class="field"><label for="description-code">Código da descrição (ex.: A7)</label><input id="description-code" maxlength="8" minlength="2" required autocomplete="off" autocapitalize="characters" placeholder="Ex.: A7" pattern="([A-Za-z][0-9]|[A-Fa-f0-9]{8})"></div><label class="workshop-consent"><input type="checkbox" required> Concordo com o registro anônimo de minhas respostas para análise da atividade.</label><button class="museum-btn" type="submit">Responder às perguntas</button></form><div class="museum-actions"><button id="back" class="museum-btn secondary" type="button">Voltar</button></div>',"join",0);
 root.querySelector("#back").onclick=home;
 root.querySelector("#join-form").onsubmit=e=>{e.preventDefault();const code=root.querySelector("#description-code").value.trim().toUpperCase();run(async()=>{let saved;try{saved=JSON.parse(sessionStorage.getItem(store)||"null");}catch{}let result;if(saved?.code===code){result=await rpc("resume",null,saved.session);}else{result=await rpc("join",code);}sessionStorage.setItem(store,JSON.stringify({code:result.code,session:result.session}));render(result);});};
}
function render(result){session=result.session;if(result.step==="survey")survey(result);else if(result.step==="choice")choice(result);else finish();}
function survey(result){
 const fields=result.questions.map((q,i)=>'<fieldset class="form-question" data-id="'+esc(q.id)+'"><legend>'+(i+1)+'. '+esc(q.prompt)+'</legend><p class="form-question-hint">'+(q.multiple?"Marque uma ou mais opções.":"Marque uma opção.")+'</p>'+q.options.map(o=>'<label class="workshop-answer"><input type="'+(q.multiple?"checkbox":"radio")+'" name="q-'+esc(q.id)+'" value="'+esc(o.code)+'"><span><strong>'+esc(o.code)+')</strong> '+esc(o.text)+'</span></label>').join("")+'</fieldset>').join("");
 layout("Questionário de percepção","Responda com base na descrição ouvida. A imagem não será mostrada nesta etapa.",'<form class="workshop-form" id="survey">'+fields+'<button type="submit" class="museum-btn">Registrar respostas e escolher imagem →</button></form>',"survey",1);
 root.querySelector("#survey").onsubmit=e=>{e.preventDefault();const answers=[...root.querySelectorAll("fieldset[data-id]")].map(q=>({question_id:q.dataset.id,selections:[...q.querySelectorAll("input:checked")].map(i=>i.value)}));if(answers.some(a=>!a.selections.length)){error(Error("Responda todas as perguntas."));return;}run(async()=>{render(await rpc("answers",null,session,answers));reveal("A galeria das percepções");});};
}
function choice(result){
 const cards=result.choices.map((w,i)=>'<label class="workshop-art-option"><input type="radio" name="guess" value="'+esc(w.id)+'" aria-label="Imagem '+(i+1)+'" required><span class="workshop-art-frame"><img loading="lazy" src="'+esc(image(w))+'" alt="Imagem '+(i+1)+'"></span><span class="activity-art-plaque">Imagem '+String(i+1).padStart(2,"0")+'<span class="activity-selected" aria-hidden="true">✓</span></span></label>').join("");
 layout("Qual imagem você imaginou?","Escolha a imagem que melhor corresponde à descrição.",'<form class="workshop-form" id="choice"><div class="workshop-choice-grid">'+cards+'</div><button class="museum-btn" type="submit">Confirmar escolha</button></form>',"choice",2);
 root.querySelector("#choice").onsubmit=e=>{e.preventDefault();const selected=root.querySelector("input[name=guess]:checked");if(!selected)return;run(async()=>render(await rpc("guess",null,session,{artwork_id:selected.value})));};
}
function finish(){layout("Participação concluída","Suas respostas e a imagem escolhida foram registradas. Obrigado por participar!",'<div class="activity-finish-seal" aria-hidden="true">✦</div>'+button("back","Voltar ao início"),"finish");root.querySelector("#back").onclick=home;}
if(!api.configured){layout("Serviço indisponível","Atualize a página e tente novamente.","");return;}
home();
if(!sessionStorage.getItem("tics-entrance-seen")){sessionStorage.setItem("tics-entrance-seen","1");reveal("Bem-vindo ao Museu das Percepções");}
}());
