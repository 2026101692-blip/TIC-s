(function(){
  "use strict";
  const host=document.getElementById("admin-root"),api=window.MUSEUM_API;
  let root=host, activeTab=location.hash==="#estatisticas"?"stats":location.hash==="#configuracoes"||/\/apresentador\.html$/.test(location.pathname)?"config":"stats", configData=null;
  if(!root||!api)return;
  const db=api.client,esc=api.escape,order=["colega","chatgpt","museologica"];
  let data=null,logged=false,working=false;
  const statisticsPage=true;
  // Temporariamente, apenas a primeira descrição é publicada nos relatórios.
  const visibleStages=["colega"];
  const visibleStage=stage=>visibleStages.includes(stage);
  const stageNames={colega:"Audiodescrição",chatgpt:"2. Audiodescrição gerada por IA",museologica:"3. Audiodescrição museológica"};
  const stageName=stage=>stageNames[stage]||"Descrição";
  const err=e=>api.errorMessage(e);
  const eText=t=>'<div class="museum-error" role="alert">'+esc(t)+'</div>';
  function showError(t){const box=root.querySelector("#presenter-notice");if(box){box.className="museum-error";box.textContent=t;box.hidden=false;}else root.insertAdjacentHTML("afterbegin",eText(t));}
  function showSuccess(t){const box=root.querySelector("#presenter-notice");if(box){box.className="museum-success";box.textContent=t;box.hidden=false;}}
  function loading(t){root.innerHTML='<div class="admin-heading"><h1>'+esc(t||"Preparando painel…")+'</h1></div>';}
  async function authorise(user){
    if(!user||user.is_anonymous)throw Error("Entre com uma conta de pesquisador.");
    let check=await db.from("admins").select("user_id").eq("user_id",user.id).maybeSingle();
    if(check.error)throw check.error;
    if(!check.data){
      const grant=await db.rpc("ensure_museum_admin");
      if(grant.error||!grant.data)throw Error("Este e-mail não está autorizado como apresentador.");
      check=await db.from("admins").select("user_id").eq("user_id",user.id).maybeSingle();
      if(check.error||!check.data)throw Error("Não foi possível confirmar o acesso.");
    }
    logged=true;mountPanel();await refresh();
  }
  async function init(){
    if(!api.configured){root.innerHTML=eText("Banco de dados não configurado.");return;}
    loading("Verificando acesso do apresentador…");
    const current=await db.auth.getUser();
    if(current.data?.user&&!current.data.user.is_anonymous){
      try{await authorise(current.data.user);return;}catch(e){await db.auth.signOut();login(err(e));return;}
    }
    login();
  }
  function login(message){
    logged=false;root=host;configData=null;reportData=null;
    root.innerHTML='<section class="admin-login"><h1>Painel do apresentador</h1><div class="admin-card">'+
      '<p>Entre com uma conta administrativa autorizada para configurar a oficina e consultar os resultados da oficina.</p>'+
      '<form id="presenter-login" class="admin-form">'+
      '<div class="field"><label for="presenter-email">E-mail</label><input id="presenter-email" type="email" autocomplete="username" required></div>'+
      '<div class="field"><label for="presenter-password">Senha</label><input id="presenter-password" type="password" autocomplete="current-password" required></div>'+
      '<button type="submit" class="museum-btn">Entrar no painel</button>'+
      (message?eText(message):"")+'</form>'+
      '<p class="field-help">Primeiro acesso? <a href="admin.html">Cadastre-se na área do pesquisador</a> com um e-mail autorizado.</p></div></section>';
    root.querySelector("#presenter-login").addEventListener("submit",async ev=>{
      ev.preventDefault();if(working)return;working=true;
      const btn=root.querySelector("#presenter-login button");btn.disabled=true;
      try{
        const result=await db.auth.signInWithPassword({email:root.querySelector("#presenter-email").value.trim(),password:root.querySelector("#presenter-password").value});
        if(result.error)throw result.error;
        await authorise(result.data.user);
      }catch(error){await db.auth.signOut();login("Não foi possível entrar: "+err(error));}
      finally{working=false;}
    });
  }
  async function every(table,cols="*"){
    let result=[],from=0;
    while(true){
      const r=await db.from(table).select(cols).range(from,from+499);
      if(r.error)throw r.error;
      result.push(...(r.data||[]));
      if(!r.data||r.data.length<500)break;
      from+=500;
    }
    return result;
  }
  function mountPanel(){
    host.innerHTML='<div class="admin-heading unified-heading"><div><span class="dashboard-kicker">Museu das Percepções · Administração</span><h1>Painel da oficina</h1></div><div class="museum-actions"><a href="./" class="museum-btn secondary small">Visitar museu</a><button id="panel-logout" class="museum-btn secondary small">Sair</button></div></div><nav class="unified-tabs" aria-label="Administração da oficina"><button type="button" data-panel-tab="stats">Estatísticas</button><button type="button" data-panel-tab="config">Configurações da Oficina</button></nav><div id="panel-notice" role="status" hidden></div><div id="panel-content"></div>';
    root=host.querySelector("#panel-content");
    host.querySelector("#panel-logout").onclick=async()=>{await db.auth.signOut();login();};
    host.querySelectorAll("[data-panel-tab]").forEach(b=>b.onclick=()=>switchTab(b.dataset.panelTab));
    updateTabs();
  }
  function updateTabs(){host.querySelectorAll("[data-panel-tab]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.panelTab===activeTab)));}
  function switchTab(tab){if(working||tab===activeTab)return;activeTab=tab;history.replaceState(null,"",tab==="config"?"#configuracoes":"#estatisticas");updateTabs();if(configData&&reportData)drawPanel();else refresh();}
  function drawPanel(){if(activeTab==="stats")renderCodeReport();else renderConfig();}
  function panelNotice(message,bad=false){const el=host.querySelector("#panel-notice");if(el){el.className=bad?"museum-error":"museum-success";el.textContent=message;el.hidden=false;}}
  async function refresh(){
    if(!logged)return false;
    try{const [codes,responses,artworks,questions]=await Promise.all([every("description_codes"),every("description_responses"),every("gallery_artworks"),every("workshop_questions")]);
      configData={artworks:artworks.sort((a,b)=>a.position-b.position||String(a.id).localeCompare(String(b.id))),questions:questions.sort((a,b)=>a.position-b.position||String(a.id).localeCompare(String(b.id)))};
      reportData={codes,responses,artworks,questions:configData.questions.filter(q=>q.active)};drawPanel();return true;
    }catch(e){panelNotice("Não foi possível atualizar: "+err(e),true);if(!configData)root.innerHTML='<button id="reload" class="museum-btn">Tentar novamente</button>';root.querySelector("#reload")?.addEventListener("click",refresh);return false;}
  }
  let configSearch="",configShow="active",questionEdit=null,configSection="images";
  async function saveConfig(fn,message){if(working)return;working=true;const buttons=[...root.querySelectorAll("button")];buttons.forEach(b=>b.disabled=true);try{await fn();if(await refresh())panelNotice(message);}catch(e){await refresh();panelNotice(err(e),true);}finally{working=false;buttons.forEach(b=>b.disabled=false);}}
  async function checked(query){const r=await query;if(r.error)throw r.error;return r.data;}
  function configPicture(w){return w.image_path?db.storage.from("gallery-images").getPublicUrl(w.image_path).data.publicUrl:w.image_url;}
  function renderConfig(){
    const {artworks,questions}=configData,activeImages=artworks.filter(w=>w.active).length,activeQs=questions.filter(q=>q.active).length;
    const filtered=artworks.filter(w=>(configShow==="all"||(configShow==="active"?w.active:!w.active))&&String(w.title).toLowerCase().includes(configSearch.toLowerCase()));
    const imageCards=filtered.map(w=>'<article class="config-image"><img loading="lazy" src="'+esc(configPicture(w))+'" alt=""><div><strong>'+esc(w.title)+'</strong><small>'+(w.active?"Visível na oficina":"Arquivada")+'</small></div><button type="button" class="museum-btn secondary small" data-toggle-image="'+esc(w.id)+'">'+(w.active?"Retirar":"Reativar")+'</button></article>').join("");
    const questionCards=questions.filter(q=>q.active).concat(questions.filter(q=>!q.active)).map(q=>'<article class="config-question"><div class="config-question-title"><span class="config-qnum">'+q.position+'</span><div><strong>'+esc(q.prompt)+'</strong><small>'+(q.active?"Ativa":"Arquivada")+' · '+(q.multiple?"Múltipla escolha":"Escolha única")+' · '+q.options.length+' alternativas</small></div></div><div class="config-actions"><button type="button" class="museum-btn secondary small" data-edit-question="'+esc(q.id)+'">Editar</button><button type="button" class="museum-btn secondary small" data-toggle-question="'+esc(q.id)+'">'+(q.active?"Retirar":"Reativar")+'</button><button type="button" class="museum-btn danger small" data-delete-question="'+esc(q.id)+'">Excluir</button></div></article>').join("");
    root.innerHTML='<section class="admin-card config-overview"><div><h2>Prepare sua oficina</h2><p>Escolha as imagens e personalize o questionário. As alterações valem para novos códigos; os anteriores conservam a versão original.</p></div><div class="config-ready"><strong>'+activeImages+'</strong> imagens ativas <strong>'+activeQs+'</strong> perguntas ativas <span>'+(activeImages>=2&&activeQs>0?"Pronta para participação":"Adicione pelo menos 2 imagens e 1 pergunta")+'</span></div></section><div class="config-tabs"><button data-config-section="images" aria-pressed="'+(configSection==="images")+'">Acervo de imagens</button><button data-config-section="questions" aria-pressed="'+(configSection==="questions")+'">Perguntas da oficina</button></div>'+
      (configSection==="images"?'<section class="admin-card config-section"><h2>Acervo de imagens</h2><p>Envie uma ou várias imagens. Elas serão incluídas na escolha aleatória e na galeria de respostas. Retirar uma imagem preserva as pesquisas anteriores.</p><form id="config-upload" class="config-upload"><label for="config-files"><strong>Adicionar imagens</strong><small>JPG, PNG, WebP ou GIF · até 10 MB por arquivo</small></label><input id="config-files" type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple required><button type="submit" class="museum-btn">Enviar imagens</button></form><div class="config-image-tools"><div class="field"><label for="config-search">Buscar imagem</label><input id="config-search" value="'+esc(configSearch)+'" placeholder="Nome da imagem"></div><div class="field"><label for="config-show">Exibir</label><select id="config-show">'+[["active","Ativas"],["archived","Arquivadas"],["all","Todas"]].map(([k,v])=>'<option value="'+k+'" '+(configShow===k?"selected":"")+'>'+v+'</option>').join("")+'</select></div></div><div class="config-images">'+(imageCards||'<p>Nenhuma imagem neste filtro.</p>')+'</div></section>':'<section class="admin-card config-section"><div class="dashboard-section-head"><div><h2>Perguntas da oficina</h2><p>Crie, edite e organize as perguntas. Use a posição para definir a ordem. Retirar permite reativar depois. Excluir remove a pergunta definitivamente da configuração.</p></div><button id="new-question" class="museum-btn small">+ Nova pergunta</button></div><div id="config-question-editor"></div><div class="config-questions">'+(questionCards||'<p>Nenhuma pergunta cadastrada.</p>')+'</div></section>');
    root.querySelectorAll("[data-config-section]").forEach(b=>b.onclick=()=>{configSection=b.dataset.configSection;questionEdit=null;renderConfig();});
    if(configSection==="images"){
      root.querySelector("#config-search").onchange=e=>{configSearch=e.target.value;renderConfig();};
      root.querySelector("#config-show").onchange=e=>{configShow=e.target.value;renderConfig();};
      root.querySelectorAll("[data-toggle-image]").forEach(b=>b.onclick=()=>{const w=artworks.find(x=>x.id===b.dataset.toggleImage);if(!w)return;if(w.active&&activeImages<=2){panelNotice("Mantenha pelo menos duas imagens ativas para a atividade.",true);return;}saveConfig(()=>checked(db.from("gallery_artworks").update({active:!w.active}).eq("id",w.id)),w.active?"Imagem retirada da oficina.":"Imagem reativada.");});
      root.querySelector("#config-upload").onsubmit=e=>{e.preventDefault();const files=[...root.querySelector("#config-files").files];if(!files.length)return;
        if(files.some(f=>!["image/jpeg","image/png","image/webp","image/gif"].includes(f.type)||f.size>10*1024*1024)){panelNotice("Selecione imagens nos formatos permitidos, com até 10 MB cada.",true);return;}
        saveConfig(async()=>{let pos=Math.max(0,...artworks.map(w=>w.position));let sent=0;for(const file of files){const id="obra-"+crypto.randomUUID(),ext={"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif"}[file.type],path="oficina/"+id+"."+ext;try{await checked(db.storage.from("gallery-images").upload(path,file,{contentType:file.type,upsert:false}));const title=file.name.replace(/\.[^.]+$/,"").trim().slice(0,140)||"Imagem "+(pos+1);await checked(db.from("gallery_artworks").insert({id,title,image_url:db.storage.from("gallery-images").getPublicUrl(path).data.publicUrl,image_path:path,position:++pos,active:true}));sent++;}catch(e){await db.storage.from("gallery-images").remove([path]);throw Error(sent+" imagem(ns) enviada(s). Falha em "+file.name+": "+err(e));}}configShow="active";configSearch="";},"Imagens adicionadas ao acervo.");};
    }else{
      root.querySelector("#new-question").onclick=()=>{questionEdit="new";drawEditor();};
      root.querySelectorAll("[data-edit-question]").forEach(b=>b.onclick=()=>{questionEdit=b.dataset.editQuestion;drawEditor();});
      root.querySelectorAll("[data-toggle-question]").forEach(b=>b.onclick=()=>{const q=questions.find(x=>x.id===b.dataset.toggleQuestion);if(q.active&&activeQs<=1){panelNotice("Mantenha pelo menos uma pergunta ativa.",true);return;}saveConfig(()=>checked(db.from("workshop_questions").update({active:!q.active}).eq("id",q.id)),q.active?"Pergunta retirada.":"Pergunta reativada.");});
      root.querySelectorAll("[data-delete-question]").forEach(b=>b.onclick=()=>{
        const q=questions.find(x=>x.id===b.dataset.deleteQuestion);if(!q)return;
        if(q.active&&activeQs<=1){panelNotice("Mantenha pelo menos uma pergunta ativa.",true);return;}
        if(!window.confirm("Excluir definitivamente esta pergunta?\n\n"+q.prompt+"\n\nAs participações por código anteriores mantêm a versão já registrada. Esta pergunta não poderá ser reativada."))return;
        saveConfig(async()=>{await checked(db.from("workshop_questions").delete().eq("id",q.id));if(questionEdit===q.id)questionEdit=null;},"Pergunta excluída.");
      });
      if(questionEdit)drawEditor();
    }
  }
  function drawEditor(){
    const holder=root.querySelector("#config-question-editor");if(!holder)return;const q=configData.questions.find(x=>x.id===questionEdit),opts=q?q.options.map(o=>o.text):["",""];
    holder.innerHTML='<form id="config-question-form" class="config-editor"><h3>'+(q?"Editar pergunta":"Cadastrar pergunta")+'</h3><div class="field"><label for="config-prompt">Enunciado</label><textarea id="config-prompt" required minlength="5" maxlength="1000">'+esc(q?.prompt||"")+'</textarea></div><div class="config-editor-fields"><div class="field"><label for="config-position">Posição</label><input id="config-position" type="number" min="1" max="999" required value="'+(q?.position||Math.max(0,...configData.questions.map(x=>x.position))+1)+'"></div><div class="field"><label for="config-multiple">Tipo de resposta</label><select id="config-multiple"><option value="true" '+(q?.multiple!==false?"selected":"")+'>Múltipla escolha</option><option value="false" '+(q?.multiple===false?"selected":"")+'>Escolha única</option></select></div></div><div class="field"><label>Alternativas</label><div id="config-options"></div><button type="button" id="add-option" class="museum-btn secondary small">+ Adicionar alternativa</button></div><div class="config-actions"><button type="submit" class="museum-btn">Salvar pergunta</button><button id="cancel-question" type="button" class="museum-btn secondary">Cancelar</button></div></form>';
    const list=holder.querySelector("#config-options");function append(value){if(list.children.length>=12)return;const row=document.createElement("div");row.className="config-option";row.innerHTML='<span></span><input required maxlength="400" placeholder="Texto da alternativa"><button type="button" class="museum-btn secondary small" aria-label="Remover alternativa">×</button>';row.querySelector("input").value=value;row.querySelector("button").onclick=()=>{if(list.children.length>2){row.remove();number();}};list.append(row);number();}
    function number(){[...list.children].forEach((row,i)=>{row.querySelector("span").textContent=String.fromCharCode(65+i);row.querySelector("input").setAttribute("aria-label","Alternativa "+String.fromCharCode(65+i));});}
    opts.forEach(append);holder.querySelector("#add-option").onclick=()=>append("");holder.querySelector("#cancel-question").onclick=()=>{questionEdit=null;holder.innerHTML="";};
    holder.querySelector("form").onsubmit=e=>{e.preventDefault();const options=[...list.querySelectorAll("input")].map((i,n)=>({code:String.fromCharCode(65+n),text:i.value.trim()}));if(options.some(o=>!o.text)){panelNotice("Preencha todas as alternativas.",true);return;}const payload={prompt:holder.querySelector("#config-prompt").value.trim(),position:Number(holder.querySelector("#config-position").value),multiple:holder.querySelector("#config-multiple").value==="true",options};if(payload.prompt.length<5){panelNotice("Informe um enunciado com pelo menos cinco caracteres.",true);return;}saveConfig(async()=>{await checked(q?db.from("workshop_questions").update(payload).eq("id",q.id):db.from("workshop_questions").insert({...payload,active:true}));questionEdit=null;},"Pergunta salva.");};
    holder.scrollIntoView({block:"nearest"});
  }

  let codeFilter="all", artworkFilter="all", modalityFilter="all", reportData=null;
  const descriptionTypes={human:"Descrição humana",ai:"Descrição IA",museological:"Descrição museológica"};
  const modalityLabel=c=>descriptionTypes[c?.description_type]||"Não informada";
  async function codeReport(){
    const [codes,responses,artworks,questions]=await Promise.all([every("description_codes"),every("description_responses"),every("gallery_artworks"),every("workshop_questions")]);
    reportData={codes,responses,artworks,questions:questions.filter(q=>q.active).sort((a,b)=>a.position-b.position)};
    renderCodeReport();
  }
  function renderCodeReport(){
    const {codes:allCodes,responses,artworks,questions:activeQuestions}=reportData;
    const codes=allCodes.filter(c=>modalityFilter==="all"||c.description_type===modalityFilter);
    const images=new Map(artworks.map(w=>[w.id,w])),byCode=new Map(codes.map(c=>[c.code,c]));
    const label=id=>images.get(id)?.title||id||"—";
    const picture=w=>w?'<img class="activity-thumb" loading="lazy" alt="" src="'+esc(w.image_path?db.storage.from("gallery-images").getPublicUrl(w.image_path).data.publicUrl:w.image_url)+'">':"";
    const participantNumbers=new Map(responses.slice().sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at))||String(a.id).localeCompare(String(b.id))).map((r,i)=>[r.id,i+1]));
    if(artworkFilter!=="all"&&!codes.some(c=>c.artwork_id===artworkFilter))artworkFilter="all";
    if(codeFilter!=="all"&&!codes.some(c=>c.code===codeFilter))codeFilter="all";
    const filtered=codes.filter(c=>(artworkFilter==="all"||c.artwork_id===artworkFilter)&&(codeFilter==="all"||c.code===codeFilter));
    const allowed=new Set(filtered.map(c=>c.code));
    const rows=responses.filter(r=>allowed.has(r.code));
    const answered=rows.filter(r=>Array.isArray(r.answers)),completed=rows.filter(r=>r.guessed_artwork_id),hits=completed.filter(r=>byCode.get(r.code)?.artwork_id===r.guessed_artwork_id).length;
    const percent=(n,d)=>d?Math.round(100*n/d)+"%":"—";
    const metric=(n,title,detail)=>'<article><span>'+esc(title)+'</span><strong>'+esc(n)+'</strong><small>'+esc(detail)+'</small></article>';
    const groups=new Map();filtered.forEach(c=>{if(!groups.has(c.artwork_id))groups.set(c.artwork_id,[]);groups.get(c.artwork_id).push(c);});
    const metrics='<div class="dashboard-metrics">'+metric(groups.size,"Imagens descritas",filtered.length+" códigos gerados")+metric(answered.length,"Questionários",rows.length+" participações iniciadas")+metric(completed.length,"Escolhas concluídas",Math.max(0,answered.length-completed.length)+" aguardando escolha")+metric(percent(hits,completed.length),"Identificação correta",hits+" acertos · "+(completed.length-hits)+" erros")+'</div>';
    // Agrupa somente versões idênticas (inclusive quando uma edição mantém o ID).
    const questions=new Map(),questionKey=q=>JSON.stringify([String(q.question_id||q.id),q.prompt,(q.options||[]).map(o=>[o.code,o.text])]);
    const register=(q,index)=>{const k=questionKey(q);if(!questions.has(k))questions.set(k,{q,index,n:0,counts:new Map()});return questions.get(k);};
    activeQuestions.forEach((q,i)=>register(q,i));
    answered.forEach(r=>r.answers.forEach((q,i)=>{const m=register(q,i);m.n++;new Set(q.selections||[]).forEach(v=>m.counts.set(v,(m.counts.get(v)||0)+1));}));
    const questionTitles={"O que você conseguiu imaginar melhor na obra?":"Imagem mental","O que mais chamou sua atenção na descrição da obra?":"Atenção à descrição","Na sua opinião, qual é a ideia principal dessa obra?":"Ideia principal","Que sentimentos ou sensações essa obra despertou em você?":"Sentimentos e sensações","Como foi para você ouvir essa audiodescrição?":"Experiência de escuta"};
    // A numeração é estável; o enunciado verdadeiro permanece na legenda expansível.
    const charts=[...questions.values()].sort((a,b)=>a.index-b.index).map(({q,index,n,counts})=>{
      const options=q.options||[],peak=Math.max(0,...options.map(o=>counts.get(o.code)||0)),leaders=options.filter(o=>peak&&counts.get(o.code)===peak).map(o=>o.code);
      const bars=options.map(o=>{const v=counts.get(o.code)||0,p=n?Math.round(v/n*100):0;return '<div class="dashboard-bar" title="'+esc(o.code+' — '+o.text)+'"><b>'+esc(o.code)+'</b><div class="dashboard-track" aria-hidden="true"><i style="width:'+p+'%"></i></div><span>'+v+'</span><strong>'+percent(v,n)+'</strong></div>';}).join("");
      return '<article class="presenter-question-stats dashboard-question"><header><div><span class="dashboard-overline">Questão '+(index+1)+'</span><h3>'+esc(questionTitles[q.prompt]||"Percepção "+(index+1))+'</h3></div><span class="dashboard-n">n = '+n+'</span></header><div class="dashboard-chart">'+bars+'</div><p class="dashboard-insight">'+(n?(leaders.length?'Mais marcada: '+esc(leaders.join(", "))+' · '+percent(peak,n):'Nenhuma alternativa selecionada'):'Aguardando respostas')+'</p><details class="dashboard-legend"><summary>Ver pergunta e alternativas</summary><p>'+esc(q.prompt)+'</p><dl>'+options.map(o=>'<div><dt>'+esc(o.code)+'</dt><dd>'+esc(o.text)+'</dd></div>').join("")+'</dl></details></article>';
    }).join("");
    const codeRows=(c,rr)=>{
      const done=rr.filter(r=>r.guessed_artwork_id),ok=done.filter(r=>r.guessed_artwork_id===c.artwork_id).length,votes=new Map();
      done.forEach(r=>votes.set(r.guessed_artwork_id,(votes.get(r.guessed_artwork_id)||0)+1));
      const choices=[...votes].sort((a,b)=>b[1]-a[1]).map(([id,n])=>'<div class="dashboard-vote">'+picture(images.get(id))+'<div><strong>'+esc(label(id))+'</strong><small>'+n+' escolha(s) · '+percent(n,done.length)+'</small></div><span class="dashboard-outcome '+(id===c.artwork_id?'correct':'different')+'">'+(id===c.artwork_id?'Correta':'Diferente')+'</span></div>').join("");
      return '<details class="dashboard-code"><summary><b>'+esc(c.code)+'</b><span>'+esc(modalityLabel(c))+' · '+rr.filter(r=>r.answers).length+' questionários</span><span>'+ok+'/'+done.length+' acertos</span></summary><div class="dashboard-detail">'+(choices||'<p>Nenhuma escolha registrada.</p>')+'<p class="dashboard-help">Respostas individuais disponíveis na seção abaixo.</p></div></details>';
    };
    const groupHtml=[...groups].map(([id,cs])=>{
      const cc=new Set(cs.map(c=>c.code)),rr=rows.filter(r=>cc.has(r.code)),done=rr.filter(r=>r.guessed_artwork_id),ok=done.filter(r=>r.guessed_artwork_id===id).length;
      return '<details class="dashboard-image"><summary>'+picture(cs[0].artwork_snapshot||images.get(id))+'<div class="dashboard-image-name"><strong>'+esc(label(id))+'</strong><small>'+cs.length+' código(s) · '+rr.filter(r=>r.answers).length+' respostas</small></div><span class="dashboard-image-rate"><strong>'+percent(ok,done.length)+'</strong><small>'+ok+'/'+done.length+' acertos</small></span></summary><div class="dashboard-detail">'+cs.map(c=>codeRows(c,rr.filter(r=>r.code===c.code))).join("")+'</div></details>';
    }).join("");
    const individual='<details class="dashboard-individual"><summary><strong>Respostas individuais</strong><span>'+rows.length+' participações</span></summary><div class="dashboard-detail"><div class="presenter-table-wrap"><table class="presenter-table"><thead><tr><th>Participante</th><th>Código</th><th>Tipo de descrição</th><th>Imagem original</th><th>Respostas</th><th>Imagem escolhida</th><th>Resultado</th></tr></thead><tbody>'+rows.map(r=>'<tr><th>Participante '+participantNumbers.get(r.id)+'</th><td>'+esc(r.code)+'</td><td>'+esc(modalityLabel(byCode.get(r.code)))+'</td><td>'+picture(byCode.get(r.code)?.artwork_snapshot)+esc(label(byCode.get(r.code)?.artwork_id))+'</td><td>'+esc((r.answers||[]).map((q,j)=>"Q"+(j+1)+": "+q.selections.join(", ")).join(" | ")||"Pendente")+'</td><td>'+picture(images.get(r.guessed_artwork_id))+esc(label(r.guessed_artwork_id))+'</td><td>'+(!r.guessed_artwork_id?"Pendente":r.guessed_artwork_id===byCode.get(r.code)?.artwork_id?"Correta":"Diferente")+'</td></tr>').join("")+'</tbody></table></div>'+(rows.length?'':'<p>Nenhuma participação registrada.</p>')+'</div></details>';
    root.innerHTML='<div class="admin-heading"><div><span class="dashboard-kicker">Museu das Percepções · Pesquisa</span><h1>Estatísticas · Audiodescrição</h1><p>Uma visão consolidada das respostas e da identificação das imagens.</p></div><div class="museum-actions"><button class="museum-btn secondary small" id="refresh-codes">Atualizar</button><button class="museum-btn small" id="export-codes">Exportar CSV</button></div></div><div class="dashboard-shell"><section class="admin-card dashboard-modality"><fieldset><legend>Tipo de descrição</legend><div class="description-mode-grid">'+[["all","Todas"],...Object.entries(descriptionTypes)].map(([key,label])=>'<label class="description-mode"><input type="checkbox" name="modality-filter" value="'+key+'" '+(modalityFilter===key?'checked':'')+'><span>'+esc(label)+'</span></label>').join("")+'</div></fieldset></section><section class="admin-card dashboard-filters"><div class="field"><label for="artwork-filter">Imagem original</label><select id="artwork-filter"><option value="all">Todas as imagens</option>'+[...new Set(codes.map(c=>c.artwork_id))].map(id=>'<option value="'+esc(id)+'" '+(id===artworkFilter?'selected':'')+'>'+esc(label(id))+'</option>').join("")+'</select></div><div class="field"><label for="code-filter">Código</label><select id="code-filter"><option value="all">Todos os códigos</option>'+codes.filter(c=>artworkFilter==="all"||c.artwork_id===artworkFilter).sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at))).map(c=>'<option value="'+esc(c.code)+'" '+(c.code===codeFilter?'selected':'')+'>'+esc(c.code+' — '+label(c.artwork_id))+'</option>').join("")+'</select></div><button class="museum-btn secondary small" id="clear-filters">Limpar filtros</button></section>'+metrics+'<section class="admin-card dashboard-section"><div class="dashboard-section-head"><div><h2>Questionário de percepção</h2><p>Uma visualização por questão. Barras mostram o percentual dos respondentes que marcaram cada alternativa; múltipla escolha pode somar mais de 100%.</p></div></div><div class="dashboard-grid">'+charts+'</div></section><section class="admin-card dashboard-section"><div class="dashboard-section-head"><div><h2>Imagens descritas</h2><p>Expanda uma imagem para consultar seus códigos e as escolhas dos respondentes.</p></div>'+(groups.size?'<button class="museum-btn secondary small" id="toggle-images">Expandir todas</button>':'')+'</div><div class="dashboard-images">'+(groupHtml||'<div class="dashboard-empty"><strong>Nenhuma imagem descrita</strong><p>As imagens e seus resultados aparecerão aqui após o início da atividade.</p></div>')+'</div></section><section class="admin-card dashboard-section">'+individual+'</section></div>';
    root.querySelector("#refresh-codes").onclick=async()=>{const b=root.querySelector("#refresh-codes");b.disabled=true;b.textContent="Atualizando…";try{await refresh();}finally{b.disabled=false;b.textContent="Atualizar";}};

    root.querySelectorAll('[name="modality-filter"]').forEach(c=>c.onchange=()=>{modalityFilter=c.checked?c.value:"all";artworkFilter=codeFilter="all";renderCodeReport();});
    root.querySelector("#artwork-filter").onchange=e=>{artworkFilter=e.target.value;codeFilter="all";renderCodeReport();};
    root.querySelector("#code-filter").onchange=e=>{codeFilter=e.target.value;renderCodeReport();};
    root.querySelector("#clear-filters").onclick=()=>{modalityFilter=artworkFilter=codeFilter="all";renderCodeReport();};
    const toggle=root.querySelector("#toggle-images");if(toggle)toggle.onclick=()=>{const details=[...root.querySelectorAll(".dashboard-image")];const open=details.some(d=>!d.open);details.forEach(d=>d.open=open);toggle.textContent=open?"Recolher todas":"Expandir todas";};
    root.querySelector("#export-codes").onclick=()=>{
      const header=["participante","codigo","tipo_descricao","imagem_original_id","imagem_original","question_id","pergunta","alternativas","imagem_escolhida_id","imagem_escolhida","acerto"];
      const lines=[header];rows.forEach(r=>{const target=byCode.get(r.code)?.artwork_id;(r.answers||[]).forEach(q=>lines.push([participantNumbers.get(r.id),r.code,modalityLabel(byCode.get(r.code)),target,label(target),q.question_id,q.prompt,q.selections.join("|"),r.guessed_artwork_id||"",label(r.guessed_artwork_id),r.guessed_artwork_id?(r.guessed_artwork_id===target?"sim":"não"):""]));});
      const csv="\ufeff"+lines.map(row=>row.map(x=>'"'+String(x??"").replace(/"/g,'""')+'"').join(";")).join("\r\n");const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="tics-audiodescricao-por-codigo.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    };
  }

  function counts(){
    const a=data.answers,g=data.guesses,correct=data.settings.correct_artwork_id;
    return data.stages.filter(st=>visibleStage(st.stage)).map(stage=>{
      const aa=a.filter(x=>x.stage===stage.stage);
      const gg=g.filter(x=>x.stage===stage.stage);
      const hits=correct?gg.filter(x=>x.artwork_id===correct).length:0;
      const votes=new Map(),options=new Map(),questionTotals=new Map();
      gg.forEach(x=>votes.set(x.artwork_id,(votes.get(x.artwork_id)||0)+1));
      aa.forEach(x=>(Array.isArray(x.answers)?x.answers:[]).forEach(answer=>{
        const id=String(answer.question_id);
        questionTotals.set(id,(questionTotals.get(id)||0)+1);
        new Set(answer.selections||[]).forEach(code=>{
          const key=String(answer.question_id)+"::"+code;
          options.set(key,(options.get(key)||0)+1);
        });
      }));
      return {stage:stage.stage,label:stageName(stage.stage),answers:aa.length,guesses:gg.length,hits,
        rate:gg.length&&correct?Math.round(hits/gg.length*100):null,votes,options,questionTotals};
    });
  }
  function statusText(){return data.stages.every(x=>x.active)?"Publicada":"Em preparação";}
  function dataBadge(ok,yes,no){return '<span class="admin-status '+(ok?"published":"")+'">'+(ok?yes:no)+'</span>';}
  function configured(){return data.stages.length===3&&data.questions.some(q=>q.active)&&data.artworks.some(w=>w.active);}
  function settingsHtml(){
    const locked=data.sessions.length>0,settings=data.settings,targetLocked=locked&&Boolean(settings.correct_artwork_id);
    const options=data.artworks.filter(w=>w.active||w.id===settings.correct_artwork_id).map(w=>
      '<option value="'+esc(w.id)+'" '+(w.id===settings.correct_artwork_id?'selected':'')+'>'+esc(w.title)+' — '+esc(w.artist||"")+'</option>').join("");
    const activeQuestions=data.questions.filter(x=>x.active);
    return '<section class="admin-card presenter-setup"><h2>Preparação da oficina</h2>'+
      '<p>A oficina utiliza o questionário de percepção e o conjunto de obras cadastradas. As descrições são realizadas presencialmente. O gabarito só é visível nesta página e pode ser informado depois, se ainda não estiver definido.</p>'+
      (locked?'<div class="museum-note">Já existem participantes registrados. O questionário e as descrições estão preservados. Se o gabarito ainda não foi definido, você pode cadastrá-lo uma única vez.</div>':'')+
      '<form id="workshop-target-form" class="admin-form"><div class="field"><label for="workshop-target">Qual é a obra correta da oficina?</label>'+
      '<select id="workshop-target" required '+(targetLocked?'disabled':'')+'><option value="">Selecione a obra correta…</option>'+options+'</select></div>'+
      (!targetLocked?'<button type="submit" class="museum-btn small">Salvar obra correta</button>':'')+'</form>'+
      '<h3>Etapas da oficina</h3><div class="presenter-media-grid">'+data.stages.filter(x=>visibleStage(x.stage)).map((x,i)=>
        '<article class="admin-card presenter-media-item"><h4>'+esc(stageName(x.stage))+'</h4><p>Escuta '+(i+1)+'</p></article>'
      ).join("")+'</div>'+
      '<h3>Questionário de percepção ('+activeQuestions.length+' questões)</h3>'+
      '<p class="field-help">As respostas anteriores são preservadas na versão que cada participante recebeu.</p>'+
      activeQuestions.map((q,i)=>'<form data-question-form="'+esc(q.id)+'" class="admin-form">'+
        '<div class="field"><label>Questão '+(i+1)+'</label><textarea name="prompt" maxlength="1000" required '+(locked?'disabled':'')+'>'+esc(q.prompt)+'</textarea></div>'+
        '<div class="field"><label>Alternativas: código|texto</label><textarea name="options" rows="6" required '+(locked?'disabled':'')+'>'+esc((q.options||[]).map(o=>(o.exclusive?"!":"")+o.code+"|"+o.text).join("\n"))+'</textarea></div>'+
        (!locked?'<button class="museum-btn small" type="submit">Salvar questão</button>':'')+'</form>').join("")+
      '<div class="admin-divider"></div><h3>Liberação</h3>'+
      '<p>'+dataBadge(data.stages.every(x=>x.active),"Oficina publicada","Oficina não publicada")+'</p>'+
      (!locked?'<button type="button" id="workshop-publish" class="museum-btn" '+(!configured()?'disabled':'')+'>'+
        (data.stages.every(x=>x.active)?"Oficina já liberada":"Liberar oficina para participantes")+'</button>':'')+
      '<p class="field-help">A oficina pode ser liberada antes da definição do gabarito. A primeira participação preserva o questionário. A obra correta pode ser definida posteriormente, se ainda não cadastrada.</p></section>';
  }
  function anonymousLabel(sessionId){return "Participante "+(data.participantNumbers.get(sessionId)||"?");}
  function summaryHtml(){
    const sums=counts(),correct=data.settings.correct_artwork_id;
    const lookup=new Map(data.artworks.map(w=>[w.id,w]));
    const finished=data.sessions.filter(sess=>visibleStages.every(step=>data.guesses.some(g=>g.session_id===sess.id&&g.stage===step))).length;
    const visibleAnswers=data.answers.filter(x=>visibleStage(x.stage));
    return '<section class="admin-card presenter-report"><h2>Estatísticas do apresentador</h2>'+
      '<div class="presenter-metrics"><article><strong>'+data.sessions.length+'</strong><span>Participantes registrados</span></article>'+
      '<article><strong>'+finished+'</strong><span>Escolhas concluídas</span></article>'+
      '<article><strong>'+visibleAnswers.length+'</strong><span>Questionários preenchidos</span></article></div>'+
      '<p class="field-help">Percentuais de acerto consideram apenas quem concluiu a escolha da audiodescrição exibida; seleções de percepção podem ser múltiplas.</p>'+
      (statisticsPage?comparisonHtml(sums):"")+
      '<div class="presenter-report-grid stats-single">'+sums.map(item=>
        '<article class="presenter-result" data-result-stage="'+esc(item.stage)+'"><h3>'+esc(item.label)+'</h3>'+
        '<p><strong>'+item.answers+'</strong> questionários · <strong>'+item.guesses+'</strong> escolhas</p>'+

        '<p class="presenter-hit">'+(item.rate===null?(correct?'Nenhuma escolha registrada':'Gabarito ainda não definido'):item.rate+'% de identificação correta ('+item.hits+'/'+item.guesses+')')+'</p>'+
        '<h4>Obras escolhidas</h4>'+
        (item.votes.size?Array.from(item.votes.entries()).sort((a,b)=>b[1]-a[1]).map(([id,n])=>
          '<div class="presenter-bar-row"><span>'+esc(lookup.get(id)?.title||id)+'</span><strong>'+n+'</strong>'+
          '<div class="presenter-track"><i style="width:'+Math.round(n/item.guesses*100)+'%"></i></div></div>').join(""):'<p>Nenhuma escolha registrada.</p>')+
        '<h4>Alternativas de percepção</h4>'+
        data.questions.filter(q=>q.active||item.questionTotals.has(String(q.id))).map(q=>'<div class="presenter-question-stats"><p>'+esc(q.prompt)+(q.active?'':' (versão anterior)')+' · '+(item.questionTotals.get(String(q.id))||0)+' respostas</p>'+
          (q.options||[]).map(o=>{
            const n=item.options.get(String(q.id)+"::"+o.code)||0;
            const total=item.questionTotals.get(String(q.id))||0, pct=total?Math.round(n/total*100):0;
            return '<div class="presenter-bar-row"><span>'+esc(o.code)+' — '+esc(o.text)+'</span><strong>'+n+' · '+(total?pct+'%':'—')+'</strong>'+
              '<div class="presenter-track" aria-hidden="true"><i style="width:'+pct+'%"></i></div></div>';
          }).join("")+'</div>').join("")+'</article>'
      ).join("")+'</div>'+
      '<div class="museum-actions"><button type="button" id="presenter-csv" class="museum-btn secondary">Exportar respostas em CSV</button></div>'+
      '<h3>Participações individuais</h3><div class="presenter-table-wrap"><table class="presenter-table"><thead><tr><th>Participante</th>'+
      data.stages.filter(st=>visibleStage(st.stage)).map(st=>'<th>'+esc(stageName(st.stage))+'</th>').join("")+'</tr></thead><tbody>'+
      data.sessions.map(sess=>'<tr><th>'+esc(anonymousLabel(sess.id))+'</th>'+
        visibleStages.map(step=>{
          const guess=data.guesses.find(g=>g.session_id===sess.id&&g.stage===step);
          const answer=data.answers.find(a=>a.session_id===sess.id&&a.stage===step);
          const codes=answer?(answer.answers||[]).map((q,i)=>"Q"+(i+1)+": "+(q.selections||[]).join(", ")).join(" | "):"";
          return '<td>'+(guess?esc(lookup.get(guess.artwork_id)?.title||guess.artwork_id)+
            (correct?'<small class="presenter-choice-status">'+(guess.artwork_id===correct?"Acertou":"Não acertou")+'</small>':'')+
            '<small>Percepção: '+esc(codes)+'</small>':answer?'Percepção registrada · aguardando escolha':'Pendente')+'</td>';
        }).join("")+'</tr>').join("")+'</tbody></table></div>'+
      (data.sessions.length?'':'<p>Nenhum participante registrado até agora.</p>')+'</section>';
  }

  function comparisonHtml(sums){
    const active=data.questions.filter(q=>q.active);
    const colors=["#317353","#476da5","#a46a35"];
    return '<section class="stats-compare"><h3>Visão geral da audiodescrição</h3><p class="field-help">Questões da versão atual. Cada barra representa a proporção de participantes que marcou a alternativa entre os que responderam àquela pergunta. As opções são cumulativas e podem somar mais de 100%. Sem respostas, a porcentagem não é calculada.</p>'+
      '<div class="stats-overview stats-single">'+sums.map((item,i)=>'<article><span style="color:'+colors[i]+'">'+esc(item.label)+'</span><strong>'+item.answers+'</strong><small>questionários · '+item.guesses+' escolhas</small><small>'+ (item.rate===null?'Identificação: sem dados ou gabarito':'Identificação correta: '+item.rate+'%')+'</small></article>').join("")+'</div>'+
      active.map((q,i)=>'<details class="stats-question" '+(i===0?'open':'')+'><summary>Questão '+(i+1)+' · '+esc(q.prompt)+'</summary><div class="stats-question-body">'+(q.options||[]).map(o=>
        '<div class="stats-option"><strong>'+esc(o.code)+' — '+esc(o.text)+'</strong>'+
        sums.map((item,j)=>{const total=item.questionTotals.get(String(q.id))||0,n=item.options.get(String(q.id)+"::"+o.code)||0,pct=total?Math.round(n/total*100):0;
          return '<div class="stats-series"><span>'+esc(item.label)+'</span><div class="presenter-track" aria-hidden="true"><i style="width:'+pct+'%;background:'+colors[j]+'"></i></div><strong>'+(total?pct+'% ('+n+'/'+total+')':'Sem respostas')+'</strong></div>';}).join("")+'</div>').join("")+'</div></details>').join("")+
      '</section><h3>Detalhamento da audiodescrição</h3><p class="field-help">Inclui versões anteriores separadas por pergunta, sem misturar alternativas de versões distintas.</p>';
  }
  function parseOptions(raw){
    const lines=raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean),seen=new Set();
    if(lines.length<2||lines.length>12)throw Error("Informe entre 2 e 12 alternativas.");
    return lines.map(line=>{
      const m=line.match(/^(!?)([A-Z0-9]{1,3})\s*\|\s*(.+)$/i);
      if(!m)throw Error("Use A|Texto ou !H|Texto.");
      const code=m[2].toUpperCase();if(seen.has(code))throw Error("Código de alternativa repetido.");
      seen.add(code);return {code,text:m[3].trim(),exclusive:m[1]==="!"};
    });
  }
  function csvExport(){
    const lookup=new Map(data.artworks.map(w=>[w.id,w.title])),line=[["participante_anonimo","etapa","questionario","escolha","acertou"]];
    data.sessions.forEach(sess=>visibleStages.forEach(step=>{
      const a=data.answers.find(x=>x.session_id===sess.id&&x.stage===step);
      const g=data.guesses.find(x=>x.session_id===sess.id&&x.stage===step);
      if(!a&&!g)return;
      line.push([anonymousLabel(sess.id),step,
        (a?.answers||[]).map(q=>q.prompt+": "+q.selections.join("|")).join(" / "),
        g?lookup.get(g.artwork_id)||g.artwork_id:"",
        g&&data.settings.correct_artwork_id?(g.artwork_id===data.settings.correct_artwork_id?"sim":"não"):""]);
    }));
    const content="\ufeff"+line.map(row=>row.map(x=>'"'+String(x||"").replace(/"/g,'""')+'"').join(";")).join("\r\n");
    const url=URL.createObjectURL(new Blob([content],{type:"text/csv;charset=utf-8"}));
    const link=document.createElement("a");link.href=url;link.download="tics-oficina-resultados.csv";link.click();
    window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function render(){
    root.innerHTML='<div class="admin-heading"><div><h1>'+ (statisticsPage?'Estatísticas · Questionário de percepção':'Oficina · Painel do apresentador')+'</h1>'+
      '<p>'+ (statisticsPage?'Resultados do questionário de percepção da audiodescrição.':'Configuração da oficina e resultados da audiodescrição.')+'</p></div>'+
      '<div class="museum-actions"><a class="museum-btn secondary small" href="'+(statisticsPage?'apresentador.html':'estatisticas.html')+'">'+(statisticsPage?'Configuração':'Abrir estatísticas')+'</a><button type="button" id="presenter-refresh" class="museum-btn secondary small">Atualizar estatísticas</button>'+
      '<button type="button" id="presenter-logout" class="museum-btn secondary small">Sair</button></div></div>'+
      '<p id="presenter-notice" role="status" hidden></p>'+
      '<div class="presenter-layout">'+(statisticsPage?'':settingsHtml())+summaryHtml()+'</div>';
    root.querySelector("#presenter-refresh").onclick=refresh;
    root.querySelector("#presenter-logout").onclick=async()=>{await db.auth.signOut();login();};
    root.querySelector("#presenter-csv").onclick=csvExport;
    if(statisticsPage)return;
    root.querySelector("#workshop-target-form").addEventListener("submit",async ev=>{
      ev.preventDefault();await action(async()=>{
        const id=root.querySelector("#workshop-target").value;if(!id)throw Error("Escolha uma obra.");
        const r=await db.from("workshop_settings").update({correct_artwork_id:id,updated_at:new Date().toISOString()}).eq("singleton",1);
        if(r.error)throw r.error;
      });
    });
    if(data.sessions.length)return;
    root.querySelectorAll("[data-question-form]").forEach(form=>form.addEventListener("submit",async ev=>{
      ev.preventDefault();await action(async()=>{
        const payload={prompt:form.querySelector('[name="prompt"]').value.trim(),
          options:parseOptions(form.querySelector('[name="options"]').value).map(o=>({code:o.code,text:o.text})),
          multiple:true};
        const r=await db.from("workshop_questions").update(payload).eq("id",form.dataset.questionForm);
        if(r.error)throw r.error;
      });
    }));
    root.querySelector("#workshop-publish")?.addEventListener("click",async()=>{
      if(!configured())return;
      await action(async()=>{
        for(const stage of data.stages){
          const r=await db.from("workshop_stages").update({active:true}).eq("stage",stage.stage);
          if(r.error)throw r.error;
        }
      });
    });
  }
  async function action(callback){
    if(working)return;working=true;
    root.querySelectorAll(".presenter-setup button").forEach(b=>b.disabled=true);
    try{await callback();await refresh();showSuccess("Configuração salva com sucesso.");}
    catch(error){showError(err(error));root.querySelectorAll(".presenter-setup button").forEach(b=>b.disabled=false);}
    finally{working=false;}
  }
  init();
}());