(function(){
  "use strict";
  const root=document.getElementById("admin-root"),api=window.MUSEUM_API;
  if(!root||!api)return;
  const db=api.client,esc=api.escape,order=["colega","chatgpt","museologica"];
  let data=null,logged=false,working=false;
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
    logged=true;await refresh();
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
    logged=false;
    root.innerHTML='<section class="admin-login"><h1>Painel do apresentador</h1><div class="admin-card">'+
      '<p>Entre com uma conta administrativa autorizada para configurar os áudios e consultar os resultados da oficina.</p>'+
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
  async function refresh(){
    if(!logged)return;
    loading("Atualizando dados da oficina…");
    try{
      const [settings,stages,questions,artworks,sessions,answers,guesses]=await Promise.all([
        db.from("workshop_settings").select("*").eq("singleton",1).single(),
        every("workshop_stages"),every("workshop_questions"),every("gallery_artworks"),
        every("workshop_sessions"),every("workshop_answers"),every("workshop_guesses")
      ]);
      if(settings.error)throw settings.error;
      data={settings:settings.data,stages:stages.sort((a,b)=>a.position-b.position),
        questions:questions.sort((a,b)=>a.position-b.position),artworks:artworks.sort((a,b)=>a.position-b.position),
        sessions:sessions.sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at))),
        answers,guesses};
      data.participantNumbers=new Map(data.sessions.slice().sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at))||String(a.id).localeCompare(String(b.id))).map((session,i)=>[session.id,i+1]));
      render();
    }catch(error){root.innerHTML='<div class="admin-card">'+eText("Não foi possível carregar: "+err(error))+
      '<button type="button" id="reload" class="museum-btn">Tentar novamente</button></div>';
      root.querySelector("#reload").onclick=refresh;}
  }
  function counts(){
    const a=data.answers,g=data.guesses,correct=data.settings.correct_artwork_id;
    return data.stages.map(stage=>{
      const aa=a.filter(x=>x.stage===stage.stage);
      const gg=g.filter(x=>x.stage===stage.stage);
      const hits=correct?gg.filter(x=>x.artwork_id===correct).length:0;
      const votes=new Map(),options=new Map(),questionTotals=new Map();
      gg.forEach(x=>votes.set(x.artwork_id,(votes.get(x.artwork_id)||0)+1));
      aa.forEach(x=>(Array.isArray(x.answers)?x.answers:[]).forEach(answer=>{
        const id=String(answer.question_id);
        questionTotals.set(id,(questionTotals.get(id)||0)+1);
        (answer.selections||[]).forEach(code=>{
          const key=String(answer.question_id)+"::"+code;
          options.set(key,(options.get(key)||0)+1);
        });
      }));
      return {stage:stage.stage,label:stage.label,answers:aa.length,guesses:gg.length,hits,
        rate:gg.length&&correct?Math.round(hits/gg.length*100):null,votes,options,questionTotals,live:aa.filter(x=>x.media_mode==="live").length,audio:aa.filter(x=>x.media_mode==="audio").length,transcript:aa.filter(x=>x.media_mode==="transcript").length};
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
      '<p>As três rodadas usam o mesmo questionário e o mesmo conjunto de obras para que as respostas sejam comparáveis. Os áudios são opcionais: a descrição pode ser feita presencialmente. O gabarito só é visível nesta página e pode ser informado depois, se ainda não estiver definido.</p>'+
      (locked?'<div class="museum-note">Já existem participantes registrados. O questionário e as descrições estão preservados. Se o gabarito ainda não foi definido, você pode cadastrá-lo uma única vez.</div>':'')+
      '<form id="workshop-target-form" class="admin-form"><div class="field"><label for="workshop-target">Qual é a obra correta nas três rodadas?</label>'+
      '<select id="workshop-target" required '+(targetLocked?'disabled':'')+'><option value="">Selecione a obra correta…</option>'+options+'</select></div>'+
      (!targetLocked?'<button type="submit" class="museum-btn small">Salvar obra correta</button>':'')+'</form>'+
      '<h3>Audiodescrições: presenciais ou gravadas</h3><div class="presenter-media-grid">'+data.stages.map(x=>
        '<form class="admin-form presenter-media-item" data-stage-form="'+esc(x.stage)+'"><h4>'+esc(x.label)+'</h4>'+
        dataBadge(Boolean(x.audio_path), "Áudio cadastrado","Descrição presencial (sem áudio)")+
        (x.audio_path?'<audio controls preload="none" src="'+esc(db.storage.from("workshop-audio").getPublicUrl(x.audio_path).data.publicUrl)+'"></audio>':'')+
        (!locked?'<div class="field"><label for="audio-'+esc(x.stage)+'">Enviar áudio opcional (MP3/M4A/OGG/WAV/WebM, até 40 MB)</label>'+
          '<input type="file" id="audio-'+esc(x.stage)+'" accept="audio/mpeg,audio/mp4,audio/ogg,audio/wav,audio/x-wav,audio/webm"></div>'+
          '<div class="field"><label for="transcript-'+esc(x.stage)+'">Transcrição acessível (opcional)</label>'+
          '<textarea id="transcript-'+esc(x.stage)+'" rows="4" maxlength="30000">'+esc(x.transcript||"")+'</textarea></div>'+
          '<button class="museum-btn small" type="submit">Salvar esta audiodescrição</button>':
          '<p class="field-help">Transcrição preservada após a primeira participação.</p>')+'</form>'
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
        (data.stages.every(x=>x.active)?"Oficina já liberada":"Liberar três rodadas para participantes")+'</button>':'')+
      '<p class="field-help">A oficina pode ser liberada sem arquivos de áudio ou gabarito. A primeira participação preserva as descrições e o questionário. A obra correta pode ser definida posteriormente, se ainda não cadastrada.</p></section>';
  }
  function anonymousLabel(sessionId){return "Participante "+(data.participantNumbers.get(sessionId)||"?");}
  function summaryHtml(){
    const sums=counts(),correct=data.settings.correct_artwork_id;
    const lookup=new Map(data.artworks.map(w=>[w.id,w]));
    const finished=data.sessions.filter(sess=>order.every(step=>data.guesses.some(g=>g.session_id===sess.id&&g.stage===step))).length;
    return '<section class="admin-card presenter-report"><h2>Estatísticas do apresentador</h2>'+
      '<div class="presenter-metrics"><article><strong>'+data.sessions.length+'</strong><span>Participantes registrados</span></article>'+
      '<article><strong>'+finished+'</strong><span>Participações concluídas</span></article>'+
      '<article><strong>'+data.answers.length+'</strong><span>Questionários preenchidos</span></article></div>'+
      '<p class="field-help">Percentuais de acerto consideram apenas quem concluiu a escolha daquela rodada; seleções de percepção podem ser múltiplas.</p>'+
      '<div class="presenter-report-grid">'+sums.map(item=>
        '<article class="presenter-result"><h3>'+esc(item.label)+'</h3>'+
        '<p><strong>'+item.answers+'</strong> questionários · <strong>'+item.guesses+'</strong> escolhas</p>'+
        '<p class="field-help">Presencial: '+item.live+' · Áudio: '+item.audio+' · Transcrição: '+item.transcript+'</p>'+
        '<p class="presenter-hit">'+(item.rate===null?(correct?'Nenhuma escolha registrada':'Gabarito ainda não definido'):item.rate+'% de identificação correta ('+item.hits+'/'+item.guesses+')')+'</p>'+
        '<h4>Obras escolhidas</h4>'+
        (item.votes.size?Array.from(item.votes.entries()).sort((a,b)=>b[1]-a[1]).map(([id,n])=>
          '<div class="presenter-bar-row"><span>'+esc(lookup.get(id)?.title||id)+'</span><strong>'+n+'</strong>'+
          '<div class="presenter-track"><i style="width:'+Math.round(n/item.guesses*100)+'%"></i></div></div>').join(""):'<p>Nenhuma escolha registrada.</p>')+
        '<h4>Alternativas de percepção</h4>'+
        data.questions.filter(q=>q.active||item.questionTotals.has(String(q.id))).map(q=>'<div class="presenter-question-stats"><p>'+esc(q.prompt)+(q.active?'':' (versão anterior)')+' · '+(item.questionTotals.get(String(q.id))||0)+' respostas</p>'+
          (q.options||[]).map(o=>{
            const n=item.options.get(String(q.id)+"::"+o.code)||0;
            return '<div class="presenter-bar-row"><span>'+esc(o.code)+' — '+esc(o.text)+'</span><strong>'+n+'</strong>'+
              '<div class="presenter-track"><i style="width:'+(item.questionTotals.get(String(q.id))?Math.round(n/item.questionTotals.get(String(q.id))*100):0)+'%"></i></div></div>';
          }).join("")+'</div>').join("")+'</article>'
      ).join("")+'</div>'+
      '<div class="museum-actions"><button type="button" id="presenter-csv" class="museum-btn secondary">Exportar respostas em CSV</button></div>'+
      '<h3>Participações individuais</h3><div class="presenter-table-wrap"><table class="presenter-table"><thead><tr><th>Participante</th>'+
      data.stages.map(st=>'<th>'+esc(st.label)+'</th>').join("")+'</tr></thead><tbody>'+
      data.sessions.map(sess=>'<tr><th>'+esc(anonymousLabel(sess.id))+'</th>'+
        order.map(step=>{
          const guess=data.guesses.find(g=>g.session_id===sess.id&&g.stage===step);
          const answer=data.answers.find(a=>a.session_id===sess.id&&a.stage===step);
          const codes=answer?(answer.answers||[]).map((q,i)=>"Q"+(i+1)+": "+(q.selections||[]).join(", ")).join(" | "):"";
          return '<td>'+(guess?esc(lookup.get(guess.artwork_id)?.title||guess.artwork_id)+
            (correct?'<small class="presenter-choice-status">'+(guess.artwork_id===correct?"Acertou":"Não acertou")+'</small>':'')+
            '<small>Percepção: '+esc(codes)+'</small>':answer?'Percepção registrada · aguardando escolha':'Pendente')+'</td>';
        }).join("")+'</tr>').join("")+'</tbody></table></div>'+
      (data.sessions.length?'':'<p>Nenhum participante registrado até agora.</p>')+'</section>';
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
    const lookup=new Map(data.artworks.map(w=>[w.id,w.title])),line=[["participante_anonimo","etapa","questionario","escolha","acertou","modo_escuta"]];
    data.sessions.forEach(sess=>order.forEach(step=>{
      const a=data.answers.find(x=>x.session_id===sess.id&&x.stage===step);
      const g=data.guesses.find(x=>x.session_id===sess.id&&x.stage===step);
      if(!a&&!g)return;
      line.push([anonymousLabel(sess.id),step,
        (a?.answers||[]).map(q=>q.prompt+": "+q.selections.join("|")).join(" / "),
        g?lookup.get(g.artwork_id)||g.artwork_id:"",
        g&&data.settings.correct_artwork_id?(g.artwork_id===data.settings.correct_artwork_id?"sim":"não"):"",
        a?.media_mode||""]);
    }));
    const content="\ufeff"+line.map(row=>row.map(x=>'"'+String(x||"").replace(/"/g,'""')+'"').join(";")).join("\r\n");
    const url=URL.createObjectURL(new Blob([content],{type:"text/csv;charset=utf-8"}));
    const link=document.createElement("a");link.href=url;link.download="tics-oficina-resultados.csv";link.click();
    window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function render(){
    root.innerHTML='<div class="admin-heading"><div><h1>Oficina · Painel do apresentador</h1>'+
      '<p>Configuração dos áudios e comparação das respostas do colega, ChatGPT e audiodescrição museológica.</p></div>'+
      '<div class="museum-actions"><button type="button" id="presenter-refresh" class="museum-btn secondary small">Atualizar estatísticas</button>'+
      '<button type="button" id="presenter-logout" class="museum-btn secondary small">Sair</button></div></div>'+
      '<p id="presenter-notice" role="status" hidden></p>'+
      '<div class="presenter-layout">'+settingsHtml()+summaryHtml()+'</div>';
    root.querySelector("#presenter-refresh").onclick=refresh;
    root.querySelector("#presenter-logout").onclick=async()=>{await db.auth.signOut();login();};
    root.querySelector("#presenter-csv").onclick=csvExport;
    root.querySelector("#workshop-target-form").addEventListener("submit",async ev=>{
      ev.preventDefault();await action(async()=>{
        const id=root.querySelector("#workshop-target").value;if(!id)throw Error("Escolha uma obra.");
        const r=await db.from("workshop_settings").update({correct_artwork_id:id,updated_at:new Date().toISOString()}).eq("singleton",1);
        if(r.error)throw r.error;
      });
    });
    if(data.sessions.length)return;
    root.querySelectorAll("[data-stage-form]").forEach(form=>form.addEventListener("submit",async ev=>{
      ev.preventDefault();await action(async()=>{
        const stage=form.dataset.stage,file=form.querySelector('input[type="file"]').files[0];
        const current=data.stages.find(x=>x.stage===stage),payload={transcript:form.querySelector("textarea").value.trim(),updated_at:new Date().toISOString()};
        if(file){
          const ext={"audio/mpeg":"mp3","audio/mp4":"m4a","audio/ogg":"ogg","audio/wav":"wav","audio/x-wav":"wav","audio/webm":"webm"}[file.type];
          if(!ext||file.size>40*1024*1024)throw Error("Áudio inválido ou maior que 40 MB.");
          const path="oficina/"+crypto.randomUUID()+"."+ext;
          const uploaded=await db.storage.from("workshop-audio").upload(path,file,{contentType:file.type,upsert:false});
          if(uploaded.error)throw uploaded.error;
          payload.audio_path=path;
        }
        const saved=await db.from("workshop_stages").update(payload).eq("stage",stage);
        if(saved.error){
          if(payload.audio_path)await db.storage.from("workshop-audio").remove([payload.audio_path]);
          throw saved.error;
        }
        if(payload.audio_path&&current.audio_path)await db.storage.from("workshop-audio").remove([current.audio_path]);
      });
    }));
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