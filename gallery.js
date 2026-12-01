(function(){
"use strict";
const root=document.getElementById("app");
const curtain=document.getElementById("museum-transition");
const entries=Array.isArray(window.TICS_ARTWORKS)?window.TICS_ARTWORKS:[];
const base=(window.TICS_QUIZ_CONFIG?.artworks?.[0]?.questions)||[];
let selected=null, answers=new Map(), opening=false;
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
const imgFallback=(entry)=>"https://drive.google.com/thumbnail?id="+encodeURIComponent(entry.driveId)+"&sz=w1600";
function imageUrl(entry){return "https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/"+entry.image;}
function bindImages(){
  root.querySelectorAll("img[data-art]").forEach(img=>{
    img.addEventListener("error",()=>{
      if(img.dataset.fallback!=="yes"){
        img.dataset.fallback="yes";
        const entry=entries.find(a=>a.id===img.dataset.art);
        if(entry) img.src=imgFallback(entry);
      }else{
        const frame=img.closest(".art-frame,.museum-card");
        if(frame&&!frame.querySelector(".asset-warning")){
          let p=document.createElement("p");p.className="asset-warning";
          p.textContent="Imagem temporariamente indisponível. Confira a autorização de compartilhamento no Drive.";
          frame.appendChild(p);
        }
      }
    });
  });
}
function go(next){
  if(opening)return;
  opening=true;
  if(!curtain||window.matchMedia("(prefers-reduced-motion: reduce)").matches){
    next();opening=false;window.scrollTo(0,0);return;
  }
  curtain.classList.remove("active");
  void curtain.offsetWidth;
  curtain.classList.add("active");
  setTimeout(()=>{next();window.scrollTo(0,0);
    setTimeout(()=>{curtain.classList.remove("active");opening=false;},360);
  },1810);
}
function welcome(){
  selected=null;
  const count=answers.size;
  root.innerHTML='<section class="museum-hero museum-gallery-hero"><div class="museum-hero-content">'+
    '<span class="museum-kicker">TIC-s · Museu de Percepções</span>'+
    '<div class="hero-motif" aria-hidden="true">✧ ─── ✧ ─── ✧</div>'+
    '<h1>Escolha um quadro. <em>Descubra outro olhar.</em></h1>'+
    '<p>Explore livremente o acervo. Escolha uma obra, caminhe até ela e veja as cortinas vermelhas se abrirem. A avaliação aparece abaixo da pintura.</p>'+
    '<div class="museum-note"><strong>Galeria para testes de usabilidade.</strong> '+entries.length+' obras disponíveis. O áudio será incluído pelo pesquisador. Suas respostas ficam apenas nesta visita e não são enviadas ao banco de pesquisa.</div>'+
    (count?'<p class="museum-gallery-progress">'+count+' obra(s) com avaliação preenchida nesta visita.</p>':'')+
    '<div class="museum-actions"><button class="museum-btn" type="button" id="browse">Explorar as salas →</button></div></div></section>'+
    '<section class="museum-catalog" id="catalog" aria-label="Escolha uma obra"><div class="catalog-head"><span class="museum-kicker">Acervo da exposição</span><h2>Qual obra você deseja visitar?</h2><p>Não existe ordem obrigatória. Escolha qualquer moldura para entrar na sala.</p></div>'+
    '<div class="catalog-grid">'+entries.map((e,i)=>'<button type="button" class="museum-card" data-choose="'+esc(e.id)+'" aria-label="Visitar '+esc(e.title)+'">'+
      '<span class="museum-card-art"><img loading="lazy" data-art="'+esc(e.id)+'" src="'+esc(imageUrl(e))+'" alt="" /></span>'+
      '<span class="museum-card-label"><small>Sala '+String(i+1).padStart(2,"0")+(answers.has(e.id)?' · Avaliada':'')+'</small><strong>'+esc(e.title)+'</strong><em>'+esc(e.artist)+'</em></span></button>').join("")+
    '</div></section>';
  root.querySelector("#browse")?.addEventListener("click",()=>root.querySelector("#catalog")?.scrollIntoView({behavior:"smooth"}));
  root.querySelectorAll("[data-choose]").forEach(b=>b.addEventListener("click",()=>{
    const item=entries.find(e=>e.id===b.dataset.choose);
    if(item)go(()=>room(item));
  }));
  bindImages();
}
function room(e){
  selected=e;
  const saved=answers.get(e.id)||[];
  const question=base[0];
  root.innerHTML='<section class="gallery-stage visitor-gallery">'+
    '<div class="gallery-top"><span class="room-label">Sala '+String(entries.indexOf(e)+1).padStart(2,"0")+' · '+esc(e.artist)+'</span>'+
    '<button type="button" id="back-gallery" class="museum-btn ghost">← Escolher outra obra</button></div>'+
    '<div class="visitor-art-zone"><div class="exhibit-display"><div class="spotlight"></div>'+
    '<div class="art-frame visitor-frame"><img data-art="'+esc(e.id)+'" src="'+esc(imageUrl(e))+'" alt="Reprodução de '+esc(e.title)+'" /></div>'+
    '<p class="wall-plaque">'+esc(e.title)+(e.year?' · '+esc(e.year):'')+'</p></div>'+
    '<aside class="visitor-audio-side"><span class="museum-kicker">Audiodescrição</span>'+
    (e.audioUrl
      ? '<audio id="artwork-player" controls preload="none" src="'+esc(e.audioUrl)+'" aria-label="Audiodescrição da obra '+esc(e.title)+'"></audio><p>Escolha reproduzir quando desejar.</p>'
      : '<button type="button" class="museum-btn secondary" disabled aria-label="Áudio ainda não cadastrado para esta obra">♫ Ouvir áudio</button><p>Áudio ainda não disponível. O pesquisador poderá vinculá-lo a esta obra posteriormente.</p>')+'</aside></div>'+
    '<div class="visitor-questions"><span class="museum-kicker">Primeiro olhar · Avaliação visual</span>'+
    '<h2>O que esta obra despertou em você?</h2><p>Observe a imagem com atenção e selecione as alternativas que melhor descrevem sua percepção.</p>'+
    '<form id="visitor-form">'+(question?'<fieldset class="form-question"><legend>'+esc(question.title)+'</legend>'+
      '<p class="form-question-hint">Marque uma ou mais opções</p>'+
      question.options.map(o=>'<label class="quiz-option"><input type="checkbox" name="perception" value="'+esc(o.code)+'" data-exclusive="'+(o.exclusive?"yes":"no")+'" '+(saved.includes(o.code)?'checked':'')+'/><span><strong>'+esc(o.code)+')</strong> '+esc(o.text)+'</span></label>').join("")+'</fieldset>':'<p>Questionário indisponível.</p>')+
    '<p class="museum-error" id="answer-error" role="alert" hidden>Escolha pelo menos uma alternativa.</p>'+
    '<div class="museum-actions"><button type="submit" class="museum-btn">Salvar resposta nesta visita</button>'+
    '<button type="button" class="museum-btn secondary" id="next-art">Escolher outra obra →</button></div></form>'+
    '<p class="visitor-data-note">Modo de teste: respostas mantidas somente na memória desta página, descartadas ao fechar ou recarregar.</p></div></section>';
  root.querySelector("#back-gallery").addEventListener("click",()=>go(welcome));
  root.querySelector("#next-art").addEventListener("click",()=>go(welcome));
  root.querySelectorAll('input[name="perception"]').forEach(inp=>inp.addEventListener("change",()=>{
    if(!inp.checked)return;
    root.querySelectorAll('input[name="perception"]').forEach(other=>{
      if(other!==inp&&(inp.dataset.exclusive==="yes"||other.dataset.exclusive==="yes"))other.checked=false;
    });
  }));
  root.querySelector("#visitor-form").addEventListener("submit",ev=>{
    ev.preventDefault();
    const choice=Array.from(root.querySelectorAll('input[name="perception"]:checked')).map(inp=>inp.value);
    if(!choice.length){root.querySelector("#answer-error").hidden=false;return;}
    answers.set(e.id,choice);
    const btn=root.querySelector('#visitor-form button[type="submit"]');
    btn.textContent="✓ Resposta salva nesta visita";
    const err=root.querySelector("#answer-error");err.hidden=true;
    setTimeout(()=>go(welcome),450);
  });
  bindImages();
}
if(entries.length===0){root.textContent="O acervo está temporariamente indisponível.";return;}
welcome();
}());