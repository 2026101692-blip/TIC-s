(function () {
  "use strict";
  const root=document.getElementById("app"),api=window.MUSEUM_API;
  if(!root||!api)return;
  const db=api.client,esc=api.escape,store="tics-workshop-session-v1";
  const stageOrder=["colega","chatgpt","museologica"];
  const explanations={
    colega:"Audiodescrição elaborada por um colega.",
    chatgpt:"Audiodescrição produzida com ChatGPT a partir da proposta de um colega.",
    museologica:"Audiodescrição museológica elaborada por um colega."
  };
  const s={rounds:[],questions:[],artworks:[],sessionId:null,name:"",answers:new Map(),guesses:new Map(),
    index:0,step:"audio",mediaMode:null,loading:false};
  const btn=(id,text)=>'<button class="museum-btn" type="button" id="'+id+'">'+text+'</button>';
  const alertHtml=text=>'<p class="museum-error" role="alert">'+esc(text)+'</p>';
  function fail(err){
    const box=root.querySelector("#workshop-error");
    if(box){box.textContent=api.errorMessage(err);box.hidden=false;box.scrollIntoView({block:"nearest"});}
    else root.insertAdjacentHTML("afterbegin",alertHtml(api.errorMessage(err)));
  }
  function busy(title){root.innerHTML='<section class="workshop-view"><div class="workshop-panel"><h1>'+esc(title)+'</h1></div></section>';}
  function stage(){return s.rounds[s.index];}
  function imageUrl(w){return w.image_path?db.storage.from("gallery-images").getPublicUrl(w.image_path).data.publicUrl:w.image_url;}
  function stageHeader(){
    const current=stage();
    return '<div class="workshop-progress"><span>Etapa '+(s.index+1)+' de 3</span><span>'+esc(current.label)+'</span></div>'+
      '<div class="workshop-progress-bar" role="progressbar" aria-label="Rodadas da oficina" aria-valuenow="'+s.index+'" aria-valuemin="0" aria-valuemax="3"><i style="width:'+(s.index/3*100)+'%"></i></div>';
  }
  function layout(title,subtitle,body){
    root.innerHTML='<section class="workshop-view"><div class="workshop-panel">'+
      (s.sessionId?stageHeader():'<span class="museum-kicker">Oficina TIC-s · Museu de Percepções</span>')+
      '<h1>'+title+'</h1><p class="workshop-subtitle">'+subtitle+'</p>'+body+'</div></section>';
    window.scrollTo(0,0);
  }
  async function ensureUser(){
    const check=await db.auth.getUser();
    if(check.data&&check.data.user)return check.data.user;
    const created=await db.auth.signInAnonymously();
    if(created.error)throw created.error;
    if(!created.data.user)throw Error("Não foi possível identificar a sessão.");
    return created.data.user;
  }
  async function load(){
    if(!api.configured){busy("O serviço de registro está indisponível.");return;}
    busy("Preparando a oficina…");
    try{
      await ensureUser();
      const results=await Promise.all([
        db.from("workshop_stages").select("stage,position,label,audio_path,transcript,active").eq("active",true).order("position"),
        db.from("workshop_questions").select("id,prompt,options,multiple,position").eq("active",true).order("position"),
        db.from("gallery_artworks").select("id,title,artist,year_label,image_url,image_path,position").eq("active",true).order("position")
      ]);
      const bad=results.find(x=>x.error);if(bad)throw bad.error;
      s.rounds=results[0].data||[];s.questions=results[1].data||[];s.artworks=results[2].data||[];
      if(s.rounds.length!==3||stageOrder.some((name,i)=>s.rounds[i]?.stage!==name)||s.rounds.some(x=>!x.audio_path)||!s.questions.length||!s.artworks.length){
        layout("A oficina está em preparação.","O apresentador ainda precisa configurar e liberar as três audiodescrições.",
          '<p class="workshop-info">Enquanto isso, você pode explorar a galeria de obras.</p>'+
          '<div class="museum-actions"><a class="museum-btn" href="./">Visitar o museu</a></div>');
        return;
      }
      const id=window.sessionStorage.getItem(store);
      if(id&&await resume(id))return;
      renderIntake();
    }catch(error){layout("Não foi possível iniciar a oficina.","Verifique a conexão e tente novamente.",
      alertHtml(api.errorMessage(error))+'<div class="museum-actions">'+btn("workshop-retry","Tentar novamente")+'</div>');
      root.querySelector("#workshop-retry")?.addEventListener("click",load);
    }
  }
  function renderIntake(){
    s.sessionId=null;
    layout("Escute. Imagine. Escolha.","Três modos de descrever uma obra — três oportunidades de registrar sua percepção.",
      '<ol class="workshop-roadmap"><li>Escute a audiodescrição do colega.</li><li>Responda à percepção e escolha a obra imaginada.</li>'+
      '<li>Repita com a versão do ChatGPT e depois com a versão museológica.</li></ol>'+
      '<p class="workshop-info">As imagens só serão mostradas depois de cada questionário. Você não saberá se acertou até o encerramento conduzido pelo apresentador.</p>'+
      '<form id="workshop-start" class="workshop-form">'+
      '<div class="field"><label for="workshop-name">Seu nome</label><input id="workshop-name" type="text" name="participant" autocomplete="name" maxlength="80" required placeholder="Como deseja ser identificado?"></div>'+
      '<label class="workshop-consent"><input type="checkbox" id="workshop-consent" required> Concordo que meu nome, minhas respostas de percepção e as três escolhas de obra sejam registrados para análise da oficina pelos pesquisadores.</label>'+
      '<p id="workshop-error" class="museum-error" role="alert" hidden></p>'+
      '<div class="museum-actions"><button class="museum-btn" type="submit">Começar a primeira escuta</button></div></form>');
    root.querySelector("#workshop-start").addEventListener("submit",start);
  }
  async function start(ev){
    ev.preventDefault();if(s.loading)return;
    const name=root.querySelector("#workshop-name").value.trim().replace(/\s+/g," ");
    if(!name||!root.querySelector("#workshop-consent").checked){fail(Error("Informe seu nome e aceite o registro da atividade."));return;}
    s.loading=true;
    const submit=root.querySelector("#workshop-start button[type=submit]");submit.disabled=true;
    try{
      const user=await ensureUser();
      const insert=await db.from("workshop_sessions").insert({
        owner_id:user.id,display_name:name,consent_version:"oficina-v1"
      }).select("id").single();
      if(insert.error)throw insert.error;
      s.sessionId=insert.data.id;s.name=name;s.index=0;s.step="audio";
      s.answers=new Map();s.guesses=new Map();
      window.sessionStorage.setItem(store,s.sessionId);
      renderAudio();
    }catch(error){fail(error);submit.disabled=false;}finally{s.loading=false;}
  }
  async function resume(id){
    try{
      const session=await db.from("workshop_sessions").select("id,display_name").eq("id",id).maybeSingle();
      if(session.error||!session.data){window.sessionStorage.removeItem(store);return false;}
      const [answers,guesses]=await Promise.all([
        db.from("workshop_answers").select("stage,answers,media_mode").eq("session_id",id),
        db.from("workshop_guesses").select("stage,artwork_id").eq("session_id",id)
      ]);
      if(answers.error||guesses.error)throw answers.error||guesses.error;
      s.sessionId=id;s.name=session.data.display_name;
      s.answers=new Map((answers.data||[]).map(a=>[a.stage,a]));
      s.guesses=new Map((guesses.data||[]).map(g=>[g.stage,g]));
      for(let i=0;i<3;i++){
        s.index=i;s.mediaMode=null;
        if(!s.answers.has(stage().stage)){s.step="audio";renderAudio();return true;}
        if(!s.guesses.has(stage().stage)){s.step="choice";renderChoices();return true;}
      }
      renderFinished();return true;
    }catch(error){window.sessionStorage.removeItem(store);return false;}
  }
  function renderAudio(){
    s.step="audio";s.mediaMode=null;
    const now=stage();
    const url=db.storage.from("workshop-audio").getPublicUrl(now.audio_path).data.publicUrl;
    layout("Primeiro, escute a descrição.","Neste momento, a imagem permanece oculta. Concentre-se naquilo que consegue imaginar.",
      '<div class="workshop-media"><span class="museum-kicker">'+esc(now.label)+'</span>'+
      '<p>'+esc(explanations[now.stage])+'</p>'+
      '<audio id="workshop-player" controls preload="none" aria-label="'+esc(now.label)+'" src="'+esc(url)+'">Seu navegador não suporta áudio.</audio>'+
      (now.transcript?'<details id="workshop-transcript"><summary>Alternativa acessível: ler a transcrição</summary><p>'+esc(now.transcript)+'</p></details>':'')+
      '<p class="field-help" id="workshop-media-help">Escute até o fim para liberar o questionário. O áudio não começa automaticamente.</p></div>'+
      '<div class="museum-actions"><button type="button" id="after-listen" class="museum-btn" disabled>Responder ao questionário →</button></div>');
    const next=root.querySelector("#after-listen");
    const unlock=mode=>{s.mediaMode=mode;next.disabled=false;root.querySelector("#workshop-media-help").textContent="Escuta concluída. Pode registrar sua percepção.";};
    root.querySelector("#workshop-player").addEventListener("ended",()=>unlock("audio"));
    root.querySelector("#workshop-player").addEventListener("error",()=>{
      root.querySelector("#workshop-media-help").textContent=now.transcript?"Áudio indisponível. Use a transcrição acessível.":"O áudio não pôde ser carregado. Avise o apresentador.";
    });
    root.querySelector("#workshop-transcript")?.addEventListener("toggle",e=>{if(e.target.open)unlock("transcript");});
    next.addEventListener("click",()=>{if(!s.mediaMode)return;s.step="survey";renderSurvey();});
  }
  function renderSurvey(){
    const markup=s.questions.map((q,i)=>{
      const options=(Array.isArray(q.options)?q.options:[]).map(o=>
        '<label class="workshop-answer"><input type="'+(q.multiple?"checkbox":"radio")+'" name="q-'+esc(q.id)+
        '" value="'+esc(o.code)+'" data-exclusive="'+(o.exclusive?"1":"0")+'"><span><strong>'+esc(o.code)+')</strong> '+esc(o.text)+'</span></label>'
      ).join("");
      return '<fieldset class="form-question" data-question="'+esc(q.id)+'" data-multiple="'+(q.multiple?"1":"0")+'">'+
        '<legend>'+(i+1)+'. '+esc(q.prompt)+'</legend><p class="form-question-hint">'+
        (q.multiple?"Você pode marcar mais de uma opção.":"Marque somente uma opção.")+'</p>'+options+'</fieldset>';
    }).join("");
    layout("O que você conseguiu imaginar?","Registre sua percepção antes de descobrir quais são as obras disponíveis.",
      '<form id="workshop-survey" class="workshop-form">'+markup+
      '<p id="workshop-error" class="museum-error" role="alert" hidden></p>'+
      '<div class="museum-actions"><button type="submit" class="museum-btn">Registrar percepção e escolher obra →</button></div></form>');
    root.querySelectorAll('fieldset[data-multiple="1"] input').forEach(input=>
      input.addEventListener("change",()=>{
        if(!input.checked)return;
        const field=input.closest("fieldset");
        field.querySelectorAll("input:checked").forEach(other=>{
          if(other!==input&&(input.dataset.exclusive==="1"||other.dataset.exclusive==="1"))other.checked=false;
        });
      })
    );
    root.querySelector("#workshop-survey").addEventListener("submit",saveSurvey);
  }
  async function saveSurvey(ev){
    ev.preventDefault();if(s.loading)return;
    const answers=s.questions.map(q=>{
      const field=root.querySelector('[data-question="'+q.id+'"]');
      return {question_id:q.id,prompt:q.prompt,options:q.options,
        selections:Array.from(field.querySelectorAll("input:checked")).map(i=>i.value)};
    });
    if(answers.some(a=>!a.selections.length)){fail(Error("Responda todas as perguntas antes de continuar."));return;}
    s.loading=true;const button=root.querySelector("#workshop-survey button[type=submit]");button.disabled=true;
    try{
      const payload={session_id:s.sessionId,stage:stage().stage,answers:answers,media_mode:s.mediaMode};
      const saved=await db.from("workshop_answers").insert(payload);
      if(saved.error)throw saved.error;
      s.answers.set(stage().stage,payload);
      s.step="choice";renderChoices();
    }catch(error){fail(error);button.disabled=false;}finally{s.loading=false;}
  }
  function renderChoices(){
    const cards=s.artworks.map(w=>
      '<label class="workshop-art-option"><input type="radio" name="guessed-artwork" value="'+esc(w.id)+'">'+
      '<span class="workshop-art-frame"><img src="'+esc(imageUrl(w)||"")+'" loading="lazy" alt="" onerror="this.hidden=true"></span>'+
      '<span class="workshop-art-title"><strong>'+esc(w.title)+'</strong><small>'+esc(w.artist||"")+'</small></span></label>'
    ).join("");
    layout("Qual obra você acha que é?","Sua percepção já foi registrada. Agora compare as imagens e escolha apenas uma obra.",
      '<form id="workshop-choice" class="workshop-form">'+
      '<div class="workshop-choice-grid" role="group" aria-label="Escolha uma das obras">'+cards+'</div>'+
      '<p id="workshop-error" class="museum-error" role="alert" hidden></p>'+
      '<div class="museum-actions"><button class="museum-btn" type="submit">Confirmar minha escolha '+(s.index===2?"e finalizar":"e continuar")+' →</button></div></form>');
    root.querySelector("#workshop-choice").addEventListener("submit",saveGuess);
  }
  async function saveGuess(ev){
    ev.preventDefault();if(s.loading)return;
    const chosen=root.querySelector('input[name="guessed-artwork"]:checked');
    if(!chosen){fail(Error("Escolha uma obra para concluir esta rodada."));return;}
    s.loading=true;const button=root.querySelector("#workshop-choice button[type=submit]");button.disabled=true;
    try{
      const guess={session_id:s.sessionId,stage:stage().stage,artwork_id:chosen.value};
      const inserted=await db.from("workshop_guesses").insert(guess);
      if(inserted.error)throw inserted.error;
      s.guesses.set(stage().stage,guess);
      if(s.index===2)renderFinished();
      else{s.index++;renderAudio();}
    }catch(error){fail(error);button.disabled=false;}finally{s.loading=false;}
  }
  function renderFinished(){
    const completed=stageOrder.every(k=>s.guesses.has(k));
    root.innerHTML='<section class="museum-hero"><div class="museum-hero-content">'+
      '<span class="museum-kicker">Oficina TIC-s · 3 de 3 etapas</span><div class="hero-motif" aria-hidden="true">✧ ─── ✧</div>'+
      '<h1>Experiência <em>concluída.</em></h1>'+
      '<p>'+esc(s.name)+', suas três percepções e suas três escolhas de obras foram registradas.'+
      ' Obrigado por participar. O apresentador fará a análise das respostas no painel da oficina.</p>'+
      (!completed?alertHtml("Há uma etapa pendente. Retome a oficina para completá-la."):"")+
      '<div class="museum-actions"><a class="museum-btn secondary" href="./">Visitar o acervo livre</a></div></div></section>';
  }
  load();
}());