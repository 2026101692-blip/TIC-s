(function(){
"use strict";
const root=document.getElementById("app");
const curtain=document.getElementById("museum-transition");
const api=window.MUSEUM_API;
const db=api&&api.client;
const snapshot=Array.isArray(window.TICS_ARTWORKS)?window.TICS_ARTWORKS:[];
let entries=[],questions=[],answers=new Map(),visitorName="",visitId=null,opening=false,loading=false;
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const artImage=e=>e.image_path?db.storage.from("gallery-images").getPublicUrl(e.image_path).data.publicUrl:e.image_url;
function showError(text){const p=root.querySelector("#visitor-error");if(p){p.textContent=text;p.hidden=false;}else{root.insertAdjacentHTML("afterbegin",'<div class="museum-error" role="alert">'+esc(text)+'</div>');}}
function captureVisitorName(selector){const input=root.querySelector(selector);if(input)visitorName=input.value.trim().replace(/\s+/g," ").slice(0,80);}
function bindImages(){
  root.querySelectorAll("img[data-art]").forEach(img=>{
    img.addEventListener("error",()=>{
      if(img.dataset.fallback!=="yes"){
        img.dataset.fallback="yes";
        const e=entries.find(a=>a.id===img.dataset.art);
        const original=snapshot.find(a=>a.id===img.dataset.art);
        if(e&&e.image_path&&original){img.src=original.image;return;}
      }
      const frame=img.closest(".art-frame,.museum-card");
      if(frame&&!frame.querySelector(".asset-warning")){const p=document.createElement("p");p.className="asset-warning";p.textContent="Imagem temporariamente indisponível.";frame.appendChild(p);}
    });
  });
}
function go(next){
  if(opening)return;
  opening=true;
  if(!curtain||window.matchMedia("(prefers-reduced-motion: reduce)").matches){next();opening=false;window.scrollTo(0,0);return;}
  curtain.classList.remove("active");void curtain.offsetWidth;curtain.classList.add("active");
  setTimeout(()=>{next();window.scrollTo(0,0);setTimeout(()=>{curtain.classList.remove("active");opening=false;},360);},1810);
}
async function load(){
  if(!db){root.innerHTML='<section class="museum-hero"><div class="museum-hero-content"><h1>Galeria temporariamente indisponível</h1><p>O serviço de registro não foi carregado. Tente novamente mais tarde.</p><button id="retry-gallery" class="museum-btn">Tentar novamente</button></div></section>';root.querySelector("#retry-gallery").onclick=load;return;}
  root.innerHTML='<section class="museum-hero"><div class="museum-hero-content"><h1>Preparando a exposição…</h1></div></section>';
  const [a,q]=await Promise.all([
    db.from("gallery_artworks").select("id,title,artist,year_label,image_url,image_path,audio_path,transcript,position").eq("active",true).order("position"),
    db.from("gallery_questions").select("id,artwork_id,prompt,options,multiple,position").eq("active",true).order("position")
  ]);
  if(a.error||q.error){root.innerHTML='<section class="museum-hero"><div class="museum-hero-content"><h1>Não foi possível abrir o acervo</h1><p>'+esc(api.errorMessage(a.error||q.error))+'</p><button id="retry-gallery" class="museum-btn">Tentar novamente</button></div></section>';root.querySelector("#retry-gallery").onclick=load;return;}
  entries=a.data||[];questions=q.data||[];welcome();
}
function currentConsent(){return Boolean(root.querySelector("#visitor-consent")?.checked);}
async function startVisit(){
  if(visitId)return true;
  if(!currentConsent()){showError("Para registrar respostas, leia e aceite o aviso de participação antes de entrar.");root.querySelector("#visitor-consent")?.focus();return false;}
  if(loading)return false;
  loading=true;
  try{
    const id=window.crypto.randomUUID();
    const result=await db.from("gallery_visits").insert({id,display_name:visitorName||null,consented:true,consent_version:"piloto-v1"});
    if(result.error)throw result.error;
    visitId=id;
    return true;
  }catch(e){showError("Não foi possível iniciar a visita registrada: "+api.errorMessage(e));return false;}
  finally{loading=false;}
}
function welcome(){
  const count=answers.size;
  root.innerHTML='<section class="museum-hero museum-gallery-hero"><div class="museum-hero-content">'+
    '<span class="museum-kicker">TIC-s · Museu de Percepções</span><div class="hero-motif" aria-hidden="true">✧ ─── ✧ ─── ✧</div>'+
    '<h1>Escolha um quadro. <em>Descubra outro olhar.</em></h1>'+
    '<p>Explore livremente o acervo. Escolha uma obra, caminhe até ela e veja as cortinas vermelhas se abrirem. As perguntas aparecem abaixo da pintura.</p>'+ '<div class="museum-actions"><a class="museum-btn" href="oficina.html">Participar da oficina de 3 audiodescrições →</a></div>'+
    '<div class="museum-note"><strong>Registro de percepções.</strong> '+entries.length+' obras disponíveis. Com seu consentimento, o museu guarda seu nome informado, as obras visitadas, suas respostas e a data do registro para consulta restrita do pesquisador. O nome é opcional; suas respostas serão armazenadas no banco da plataforma.</div>'+
    (visitId?'<p class="museum-gallery-progress">Visita registrada · '+count+' obra(s) respondida(s) nesta visita.</p>':
      '<form class="visitor-name-form" id="visitor-intro-form"><label for="visitor-name">Seu nome nesta visita <small>(opcional)</small></label>'+
      '<div class="visitor-name-fields"><input id="visitor-name" name="visitorName" type="text" autocomplete="name" maxlength="80" value="'+esc(visitorName)+'" placeholder="Como deseja ser chamado?" /></div>'+
      '<label class="visitor-consent" for="visitor-consent"><input id="visitor-consent" type="checkbox" required> Concordo com o registro das minhas respostas para testes de usabilidade e avaliação do museu. Entendo que o pesquisador poderá consultar meu nome, se informado, e as respostas fornecidas.</label>'+
      '<p>Esta coleta de usabilidade é diferente da pesquisa formal antes/depois da audiodescrição. Evite inserir informações sensíveis no nome.</p>'+
      '<p id="visitor-error" class="museum-error" role="alert" hidden></p>'+
      '<button type="submit" class="museum-btn">Iniciar visita registrada</button></form>')+
    '<div class="museum-actions"><button class="museum-btn secondary" type="button" id="browse">Explorar as salas ↓</button></div></div></section>'+
    '<section class="museum-catalog" id="catalog" aria-label="Escolha uma obra"><div class="catalog-head"><span class="museum-kicker">Acervo da exposição</span><h2>Qual obra você deseja visitar?</h2><p>Escolha livremente uma moldura. Para responder, é necessário registrar seu consentimento.</p></div>'+
    '<div class="catalog-grid">'+entries.map((e,i)=>'<button type="button" class="museum-card" data-choose="'+esc(e.id)+'" aria-label="Visitar '+esc(e.title)+'">'+
      '<span class="museum-card-art"><img loading="lazy" data-art="'+esc(e.id)+'" src="'+esc(artImage(e))+'" alt="" /></span>'+
      '<span class="museum-card-label"><small>Sala '+String(i+1).padStart(2,"0")+(answers.has(e.id)?' · Avaliada':'')+'</small><strong>'+esc(e.title)+'</strong><em>'+esc(e.artist)+'</em></span></button>').join("")+'</div></section>';
  const intro=root.querySelector("#visitor-intro-form");
  if(intro)intro.addEventListener("submit",async ev=>{
    ev.preventDefault();captureVisitorName("#visitor-name");
    if(await startVisit())welcome();
  });
  root.querySelector("#browse")?.addEventListener("click",()=>root.querySelector("#catalog")?.scrollIntoView({behavior:"smooth"}));
  root.querySelectorAll("[data-choose]").forEach(b=>b.addEventListener("click",async()=>{
    const item=entries.find(e=>e.id===b.dataset.choose);
    if(!item)return;
    if(!visitId){
      const intro=root.querySelector("#visitor-intro-form");
      if(intro){captureVisitorName("#visitor-name");if(!await startVisit()){intro.scrollIntoView({behavior:"smooth",block:"center"});return;}}
    }
    if(visitId)go(()=>room(item));
  }));
  bindImages();
}
function questionHtml(e){
  const related=questions.filter(q=>q.artwork_id===e.id);
  if(!related.length)return '<p>Não existem perguntas ativas para esta obra.</p>';
  return related.map((q,i)=>{
    const saved=answers.get(e.id)?.find(a=>a.question_id===q.id)?.selections||[];
    return '<fieldset class="form-question" data-question="'+esc(q.id)+'"><legend>'+esc(q.prompt)+'</legend>'+
      '<p class="form-question-hint">'+(q.multiple?'Marque uma ou mais opções':'Marque uma opção')+'</p>'+
      (q.options||[]).map(o=>'<label class="quiz-option"><input type="'+(q.multiple?'checkbox':'radio')+'" name="perception-'+esc(q.id)+'" value="'+esc(o.code)+'" data-exclusive="'+(o.exclusive?'yes':'no')+'" '+(saved.includes(o.code)?'checked':'')+' /><span><strong>'+esc(o.code)+')</strong> '+esc(o.text)+'</span></label>').join("")+'</fieldset>';
  }).join("");
}
function room(e){
  const qs=questions.filter(q=>q.artwork_id===e.id);
  root.innerHTML='<section class="gallery-stage visitor-gallery">'+
    '<div class="gallery-top"><span class="room-label">Sala '+String(entries.indexOf(e)+1).padStart(2,"0")+' · '+esc(e.artist)+'</span>'+
    '<button type="button" id="back-gallery" class="museum-btn ghost">← Escolher outra obra</button></div>'+
    '<p class="visitor-welcome" aria-live="polite">'+(visitorName?'Visitante: '+esc(visitorName):'Visita sem nome informado')+'</p>'+
    '<div class="visitor-art-zone"><div class="exhibit-display"><div class="spotlight"></div>'+
    '<div class="art-frame visitor-frame"><img data-art="'+esc(e.id)+'" src="'+esc(artImage(e))+'" alt="Reprodução de '+esc(e.title)+'" /></div>'+
    '<p class="wall-plaque">'+esc(e.title)+(e.year_label?' · '+esc(e.year_label):'')+'</p></div>'+
    '<aside class="visitor-audio-side"><span class="museum-kicker">Audiodescrição</span>'+
    (e.audio_path?'<audio controls preload="none" aria-label="Audiodescrição da obra '+esc(e.title)+'" src="'+esc(db.storage.from("gallery-audio").getPublicUrl(e.audio_path).data.publicUrl)+'"></audio>':
      '<button type="button" class="museum-btn secondary" disabled aria-label="Áudio ainda não cadastrado para esta obra">♫ Ouvir áudio</button>')+
    (e.transcript?'<details><summary>Ler transcrição</summary><p>'+esc(e.transcript)+'</p></details>':
       '<p>'+(e.audio_path?'Reprodução iniciada por você.':'Áudio ainda não disponível. O pesquisador poderá vinculá-lo à obra posteriormente.')+'</p>')+
    '</aside></div><div class="visitor-questions"><span class="museum-kicker">Primeiro olhar · Avaliação visual</span>'+
    '<h2>O que esta obra despertou em você?</h2><p>Observe com atenção e escolha as alternativas que representam sua percepção.</p>'+
    '<form id="visitor-form">'+questionHtml(e)+
    '<p class="museum-error" id="answer-error" role="alert" hidden></p>'+
    '<div class="museum-actions"><button type="submit" class="museum-btn" '+(!qs.length||answers.has(e.id)?'disabled':'')+'>'+(answers.has(e.id)?'✓ Resposta já registrada':'Registrar respostas no museu')+'</button>'+
    '<button type="button" class="museum-btn secondary" id="next-art">Escolher outra obra →</button></div></form>'+
    '<p class="visitor-data-note">As respostas são salvas no banco de dados e ficam visíveis ao pesquisador. A mesma obra só pode ser respondida uma vez nesta visita.</p></div></section>';
  root.querySelector("#back-gallery").addEventListener("click",()=>go(welcome));
  root.querySelector("#next-art").addEventListener("click",()=>go(welcome));
  root.querySelectorAll('input[type="checkbox"]').forEach(inp=>inp.addEventListener("change",()=>{
    if(!inp.checked)return;
    const fieldset=inp.closest("fieldset");
    fieldset.querySelectorAll('input[type="checkbox"]').forEach(other=>{
      if(other!==inp&&(inp.dataset.exclusive==="yes"||other.dataset.exclusive==="yes"))other.checked=false;
    });
  }));
  root.querySelector("#visitor-form").addEventListener("submit",async ev=>{
    ev.preventDefault();if(!visitId||!qs.length||answers.has(e.id)||loading)return;
    const selections=qs.map(q=>{
      const field=root.querySelector('[data-question="'+q.id+'"]');
      const chosen=Array.from(field.querySelectorAll("input:checked")).map(i=>i.value);
      return {question_id:q.id,selections:chosen,prompt:q.prompt,options:q.options};
    });
    if(selections.some(q=>!q.selections.length)){const error=root.querySelector("#answer-error");error.textContent="Responda todas as perguntas desta imagem.";error.hidden=false;return;}
    loading=true;const button=root.querySelector('#visitor-form button[type="submit"]');button.disabled=true;button.textContent="Registrando respostas…";
    try{
      const rows=selections.map(q=>({id:window.crypto.randomUUID(),visit_id:visitId,artwork_id:e.id,question_id:q.question_id,selections:q.selections,question_snapshot:{prompt:q.prompt,options:q.options}}));
      // Cada pergunta é gravada separadamente; a repetição é bloqueada pelo índice único.
      const saved=await db.from("gallery_answers").insert(rows);
      if(saved.error)throw saved.error;
      answers.set(e.id,selections);
      button.textContent="✓ Respostas registradas no banco";
      root.querySelector("#answer-error").hidden=true;
      setTimeout(()=>go(welcome),500);
    }catch(err){button.disabled=false;button.textContent="Tentar registrar novamente";const box=root.querySelector("#answer-error");box.textContent="Falha ao salvar: "+api.errorMessage(err);box.hidden=false;}
    finally{loading=false;}
  });
  bindImages();
}
load();
}());
