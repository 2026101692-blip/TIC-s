(function () {
  "use strict";
  const root=document.getElementById("app"),api=window.MUSEUM_API;
  if(!root||!api)return;
  const db=api.client,esc=api.escape,store="tics-workshop-guest-v1";
  const stageOrder=["colega","chatgpt","museologica"];
  const roundLabels=["Primeira escuta","Segunda escuta","Terceira escuta"];
  const s={rounds:[],questions:[],artworks:[],sessionId:null,answers:new Map(),guesses:new Map(),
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
    return '<div class="workshop-progress"><span>Etapa '+(s.index+1)+' de 3</span><span>'+roundLabels[s.index]+'</span></div>'+
      '<div class="workshop-progress-bar" role="progressbar" aria-label="Rodadas da oficina" aria-valuenow="'+s.index+'" aria-valuemin="0" aria-valuemax="3"><i style="width:'+(s.index/3*100)+'%"></i></div>';
  }
  function layout(title,subtitle,body){
    root.innerHTML='<section class="workshop-view"><div class="workshop-panel">'+
      (s.sessionId?stageHeader():'<span class="museum-kicker">Oficina TIC-s · Museu de Percepções</span>')+
      '<h1>'+title+'</h1><p class="workshop-subtitle">'+subtitle+'</p>'+body+'</div></section>';
    window.scrollTo(0,0);
  }
  async function load(){
    if(!api.configured){busy("O serviço de registro está indisponível.");return;}
    busy("Preparando a oficina…");
    try{
      const results=await Promise.all([
        db.from("workshop_stages").select("stage,position,active").eq("active",true).order("position"),
        db.from("workshop_questions").select("id,prompt,options,multiple,position").eq("active",true).order("position"),
        db.from("gallery_artworks").select("id,image_url,image_path,position").eq("active",true).order("position")
      ]);
      const bad=results.find(x=>x.error);if(bad)throw bad.error;
      s.rounds=results[0].data||[];s.questions=results[1].data||[];s.artworks=results[2].data||[];
      if(s.rounds.length!==3||stageOrder.some((name,i)=>s.rounds[i]?.stage!==name)||!s.questions.length||!s.artworks.length){
        layout("A oficina está em preparação.","O apresentador ainda precisa liberar as três etapas da oficina.",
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
    layout("Escute. Imagine. Escolha.","",
      '<ol class="workshop-roadmap"><li>Ouça a descrição que será feita.</li>'+
      '<li>Responda às '+s.questions.length+' questões. Não há certo nem errado; pode marcar qualquer número de alternativas.</li>'+
      '<li>Assim que responder, escolha aquela imagem que condiz melhor com o que você imaginou.</li></ol>'+
      '<form id="workshop-start" class="workshop-form">'+
      '<p class="workshop-info">Participação sem nome ou e-mail. Um identificador técnico anônimo é usado somente para reunir suas três respostas nesta oficina.</p>'+
      '<label class="workshop-consent"><input type="checkbox" id="workshop-consent" required> Concordo com o registro das minhas respostas de percepção e escolhas de obras, sem identificação nominal, para análise da oficina.</label>'+
      '<p id="workshop-error" class="museum-error" role="alert" hidden></p>'+
      '<div class="museum-actions"><button class="museum-btn" type="submit">Começar a primeira escuta</button></div></form>');
    root.querySelector("#workshop-start").addEventListener("submit",start);
  }
  async function start(ev){
    ev.preventDefault();if(s.loading)return;
    if(!root.querySelector("#workshop-consent").checked){fail(Error("Confirme que concorda com o registro anônimo das respostas."));return;}
    s.loading=true;
    const submit=root.querySelector("#workshop-start button[type=submit]");submit.disabled=true;
    try{
      const created=await db.rpc("workshop_start_guest");
      if(created.error)throw created.error;
      if(!created.data)throw Error("Não foi possível iniciar a participação anônima.");
      s.sessionId=created.data;s.index=0;s.step="audio";
      const snapshot=await db.rpc("workshop_resume_guest",{p_session_id:s.sessionId});
      if(snapshot.error)throw snapshot.error;
      if(Array.isArray(snapshot.data?.questions)&&snapshot.data.questions.length)s.questions=snapshot.data.questions;
      s.answers=new Map();s.guesses=new Map();
      window.sessionStorage.setItem(store,s.sessionId);
      renderAudio();
    }catch(error){fail(error);submit.disabled=false;}finally{s.loading=false;}
  }
  async function resume(id){
    try{
      const result=await db.rpc("workshop_resume_guest",{p_session_id:id});
      if(result.error||!result.data){window.sessionStorage.removeItem(store);return false;}
      const current=s.questions;
      const previous=Array.isArray(result.data.questions)?result.data.questions:[];
      if(previous.length&&current.map(q=>q.id).join("|")!==previous.map(q=>q.id).join("|")){
        s.sessionId=null;
        layout("Questionário atualizado.","A versão atual contém "+current.length+" questões por escuta.",
          '<p class="workshop-info">Sua participação anterior utiliza uma versão diferente do questionário. As respostas já registradas serão preservadas. Você pode iniciar uma nova participação ou retomar a anterior.</p>'+
          '<div class="museum-actions">'+btn("workshop-new-version","Iniciar com o novo questionário")+btn("workshop-resume-version","Retomar participação anterior")+'</div>');
        root.querySelector("#workshop-new-version").onclick=()=>{
          window.sessionStorage.removeItem(store);s.sessionId=null;s.questions=current;s.answers=new Map();s.guesses=new Map();s.index=0;renderIntake();
        };
        root.querySelector("#workshop-resume-version").onclick=()=>resumeVersion(id,result.data);
        return true;
      }
      return resumeVersion(id,result.data);
    }catch(error){window.sessionStorage.removeItem(store);return false;}
  }
  function resumeVersion(id,result){
      s.sessionId=id;
      if(Array.isArray(result.questions)&&result.questions.length)s.questions=result.questions;
      s.answers=new Map((result.answers||[]).map(stage=>[stage,{stage}]));
      s.guesses=new Map((result.guesses||[]).map(stage=>[stage,{stage}]));
      for(let i=0;i<3;i++){
        s.index=i;s.mediaMode=null;
        if(!s.answers.has(stage().stage)){s.step="audio";renderAudio();return true;}
        if(!s.guesses.has(stage().stage)){s.step="choice";renderChoices();return true;}
      }
      renderFinished();return true;
  }
  function renderAudio(){
    s.step="audio";s.mediaMode=null;
    layout(roundLabels[s.index],"Ouça a descrição que será feita. Quando a escuta terminar, responda ao questionário.",
      '<div class="museum-actions"><button type="button" id="workshop-live" class="museum-btn">Já ouvi a descrição. Responder às questões →</button></div>');
    root.querySelector("#workshop-live").addEventListener("click",()=>{
      s.mediaMode="live";s.step="survey";renderSurvey();
    });
  }
  function renderSurvey(){
    const markup=s.questions.map((q,i)=>{
      const options=(Array.isArray(q.options)?q.options:[]).map(o=>
        '<label class="workshop-answer"><input type="'+(q.multiple?"checkbox":"radio")+'" name="q-'+esc(q.id)+
        '" value="'+esc(o.code)+'" data-exclusive="'+(o.exclusive?"1":"0")+'"><span><strong>'+esc(o.code)+')</strong> '+esc(o.text)+'</span></label>'
      ).join("");
      return '<fieldset class="form-question" data-question="'+esc(q.id)+'" data-multiple="'+(q.multiple?"1":"0")+'">'+
        '<legend>'+(i+1)+'. '+esc(q.prompt)+'</legend><p class="form-question-hint">'+
        (q.multiple?"Marque uma ou mais opções.":"Marque somente uma opção.")+'</p>'+options+'</fieldset>';
    }).join("");
    layout("Questionário de percepção","Não há certo nem errado. Responda às questões antes de escolher a imagem.",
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
      const saved=await db.rpc("workshop_submit_answers_guest",{
        p_session_id:s.sessionId,p_stage:stage().stage,p_answers:answers,p_media_mode:s.mediaMode
      });
      if(saved.error)throw saved.error;
      s.answers.set(stage().stage,payload);
      s.step="choice";renderChoices();
    }catch(error){fail(error);button.disabled=false;}finally{s.loading=false;}
  }
  function renderChoices(){
    const cards=s.artworks.map((w,i)=>
      '<label class="workshop-art-option"><input type="radio" name="guessed-artwork" aria-label="Imagem '+(i+1)+'" value="'+esc(w.id)+'">'+
      '<span class="workshop-art-frame"><img src="'+esc(imageUrl(w)||"")+'" loading="lazy" alt="Imagem '+(i+1)+'" onerror="this.hidden=true"></span></label>'
    ).join("");
    layout("Escolha a imagem.","Escolha aquela imagem que condiz melhor com o que você imaginou.",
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
      const inserted=await db.rpc("workshop_submit_guess_guest",{
        p_session_id:s.sessionId,p_stage:stage().stage,p_artwork_id:chosen.value
      });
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
      '<p>Suas três percepções e suas três escolhas de obras foram registradas anonimamente.'+
      ' Obrigado por participar. O apresentador fará a análise das respostas no painel da oficina.</p>'+
      (!completed?alertHtml("Há uma etapa pendente. Retome a oficina para completá-la."):"")+
      '<div class="museum-actions"><a class="museum-btn secondary" href="./">Visitar o acervo livre</a></div></div></section>';
  }
  load();
}());