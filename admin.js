(function () {
  "use strict";
  var root=document.getElementById("admin-root"),api=window.MUSEUM_API;
  if(!root||!api)return;
  var db=api.client,esc=api.escape;
  var st={user:null,exhibitions:[],selected:"",tab:"gallery-works",editingQuestion:null,busy:false};
  function errorBox(text){return '<div class="museum-error" role="alert">'+esc(text)+'</div>';}
  function successBox(text){return '<div class="museum-success" role="status">'+esc(text)+'</div>';}
  function showNotice(text,bad){
    var el=root.querySelector("#admin-notice");
    if(el){el.innerHTML=bad?errorBox(text):successBox(text);el.hidden=false;el.scrollIntoView({block:"nearest"});}
  }
  function msg(e){return api.errorMessage(e);}
  function showLoading(label){
    root.innerHTML='<div class="admin-heading"><h1>'+esc(label||"Preparando administração…")+'</h1></div>';
  }
  async function init(){
    if(!api.configured){
      root.innerHTML='<div class="admin-login"><h1>Painel do pesquisador</h1><div class="admin-card">'+
        errorBox("O banco de dados ainda não foi configurado. Preencha public-config.js com a URL e a chave pública após criar o projeto e aplicar a migração.")+
        '<p>Por segurança, o painel administrativo não possui contas fictícias nem senha padrão.</p></div></div>';return;
    }
    showLoading("Verificando acesso…");
    var result=await db.auth.getUser();
    if(result.data && result.data.user){
      try{await confirmAdmin(result.data.user);return;}catch(e){renderActivation(result.data.user,msg(e));return;}
    }
    renderLogin();
  }
  function renderLogin(message){
    st.user=null;
    root.innerHTML='<section class="admin-login"><h1>Área do pesquisador</h1><div class="admin-card">'+
      '<h2>Entrar na administração</h2><p>Esta área é reservada a contas explicitamente autorizadas no banco de dados.</p>'+
      '<form id="login-form" class="admin-form">'+
      '<div class="field"><label for="login-email">E-mail</label><input id="login-email" type="email" autocomplete="username" required></div>'+
      '<div class="field"><label for="login-password">Senha</label><input id="login-password" type="password" autocomplete="current-password" required></div>'+
      '<button type="submit" class="museum-btn">Entrar</button><div id="login-error" class="museum-error" role="alert" '+(message?'':'hidden')+'>'+esc(message||"")+'</div>'+
      '</form><div class="admin-divider"></div>'+
      '<h3>Primeiro acesso</h3><p>Se ainda não tem conta, cadastre seu e-mail e escolha uma senha forte. Confirme o e-mail, caso receba a mensagem de verificação. Depois entre e informe o código de ativação.</p>'+
      '<form id="admin-signup-form" class="admin-form"><div class="field"><label for="signup-email">E-mail</label><input id="signup-email" type="email" autocomplete="email" required></div>'+
      '<div class="field"><label for="signup-password">Crie uma senha com 12 caracteres ou mais</label><input id="signup-password" type="password" autocomplete="new-password" minlength="12" required></div>'+
      '<button class="museum-btn secondary" type="submit">Criar conta</button></form>'+
      '<div id="signup-feedback" role="status" aria-live="polite"></div></div></section>';
    root.querySelector("#login-form").addEventListener("submit",async function(e){
      e.preventDefault();
      var submit=this.querySelector("button");submit.disabled=true;
      try{
        var email=root.querySelector("#login-email").value.trim(),password=root.querySelector("#login-password").value;
        var result=await db.auth.signInWithPassword({email:email,password:password});
        if(result.error)throw result.error;
        try{await confirmAdmin(result.data.user);}catch(deny){renderActivation(result.data.user,msg(deny));}
      }catch(error){
        await db.auth.signOut();
        renderLogin("Não foi possível autenticar: "+msg(error));
      }finally{submit.disabled=false;}
    });

    root.querySelector("#admin-signup-form").addEventListener("submit",async function(ev){
      ev.preventDefault();
      var btn=this.querySelector("button");btn.disabled=true;
      var feedback=root.querySelector("#signup-feedback");
      try{
        var email=root.querySelector("#signup-email").value.trim();
        var password=root.querySelector("#signup-password").value;
        var created=await db.auth.signUp({email:email,password:password});
        if(created.error)throw created.error;
        if(created.data.session&&created.data.user){
          renderActivation(created.data.user,"Conta criada. Informe seu código de ativação.");
        }else{
          feedback.className="museum-success";
          feedback.textContent="Solicitação recebida. Confirme o endereço se receber um e-mail e depois entre com sua senha.";
        }
      }catch(err){feedback.className="museum-error";feedback.textContent="Não foi possível criar a conta: "+msg(err);}
      finally{if(btn.isConnected)btn.disabled=false;}
    });
  }

  function renderActivation(user,message){
    if(!user||!user.id){renderLogin("Entre antes de ativar o acesso.");return;}
    root.innerHTML='<section class="admin-login"><h1>Ativação do pesquisador</h1><div class="admin-card">'+
      '<p>Conta autenticada: <strong>'+esc(user.email||"")+'</strong></p>'+
      '<p>O perfil administrativo ainda não está liberado. Informe o código de uso único, fornecido pelo responsável. A conta precisa ter o e-mail confirmado e corresponder ao endereço previamente autorizado.</p>'+
      '<form id="admin-activate-form" class="admin-form">'+
      '<div class="field"><label for="admin-activation-code">Código de ativação</label><input id="admin-activation-code" type="password" minlength="30" maxlength="128" autocomplete="off" required></div>'+
      '<button type="submit" class="museum-btn">Ativar administração</button></form>'+
      '<div id="activation-error" class="museum-error" role="alert" '+(message?'':'hidden')+'>'+esc(message||"")+'</div>'+
      '<button type="button" id="activation-signout" class="museum-btn secondary">Sair e trocar de conta</button>'+
      '</div></section>';
    root.querySelector("#activation-signout").addEventListener("click",async function(){await db.auth.signOut();renderLogin();});
    root.querySelector("#admin-activate-form").addEventListener("submit",async function(ev){
      ev.preventDefault();
      var btn=this.querySelector("button");btn.disabled=true;
      var code=root.querySelector("#admin-activation-code").value.trim();
      try{
        var result=await db.rpc("activate_museum_admin",{one_time_code:code});
        if(result.error)throw result.error;
        if(!result.data)throw new Error("Ativação não concluída.");
        await confirmAdmin(user);
      }catch(err){
        var output=root.querySelector("#activation-error");
        output.textContent="Não foi possível ativar: "+msg(err);
        output.hidden=false;
        btn.disabled=false;
      }
    });
  }
  async function confirmAdmin(user){
    if(!user||user.is_anonymous)throw new Error("Uma conta administrativa não pode ser anônima.");
    var result=await db.from("admins").select("user_id").eq("user_id",user.id).maybeSingle();
    if(result.error)throw result.error;
    if(!result.data)throw new Error("Este usuário não possui permissão de administrador.");
    st.user=user;
    await refresh();
    renderApp();
  }
  async function refresh(){
    var result=await db.from("exhibitions").select("*").order("created_at",{ascending:false});
    if(result.error)throw result.error;
    st.exhibitions=result.data||[];
    if(!st.exhibitions.some(function(e){return e.id===st.selected;}))st.selected=st.exhibitions[0]&&st.exhibitions[0].id||"";
  }
  function selected(){return st.exhibitions.find(function(e){return e.id===st.selected;})||null;}
  function selectionBar(){
    var options=st.exhibitions.map(function(e){return '<option value="'+esc(e.id)+'" '+(e.id===st.selected?'selected':'')+'>'+esc(e.title)+'</option>';}).join("");
    return '<div class="admin-tools"><label for="current-exhibition">Exposição em edição</label>'+
      '<select id="current-exhibition"><option value="">Selecione…</option>'+options+'</select>'+
      (selected()?'<span class="admin-status '+(selected().status==="published"?"published":selected().status==="closed"?"closed":"")+'">'+(selected().status==="published"?"Publicada":selected().status==="closed"?"Encerrada":"Rascunho")+'</span>':"")+'</div>';
  }
  function renderApp(){
    root.innerHTML='<div class="admin-heading"><div><h1>Curadoria da pesquisa</h1><p>Gerencie exposições, obras, audiodescrições, perguntas e respostas registradas.</p></div>'+
      '<button class="museum-btn secondary small" type="button" id="logout">Sair da conta</button></div>'+
      '<nav class="admin-nav" aria-label="Administração">'+
      [["gallery-works","Acervo do museu"],["gallery-results","Respostas do museu"],["exhibitions","Pesquisa formal"],["artworks","Obras formais"],["questions","Perguntas formais"],["results","Resultados formais"]].map(function(pair){
        return '<button type="button" class="admin-tab" data-tab="'+pair[0]+'" '+(pair[0]===st.tab?'aria-current="page"':'')+'>'+pair[1]+'</button>';
      }).join("")+'</nav><div id="admin-notice" hidden></div><section id="admin-content"></section>';
    root.querySelector("#logout").addEventListener("click",async function(){await db.auth.signOut();renderLogin();});
    root.querySelectorAll("[data-tab]").forEach(function(b){b.addEventListener("click",function(){st.tab=b.dataset.tab;st.editingQuestion=null;renderApp();});});
    renderContent();
  }
  function renderContent(){
    var content=root.querySelector("#admin-content");
    if(!content)return;
    content.innerHTML=(st.tab.startsWith("gallery-")?"":selectionBar())+'<div id="admin-tab-body" class="admin-card">Carregando…</div>';
    var picker=content.querySelector("#current-exhibition");
    if(picker)picker.addEventListener("change",function(){st.selected=this.value;st.editingQuestion=null;renderContent();});
    var renderers={exhibitions:renderExhibitions,artworks:renderArtworks,questions:renderQuestions,results:renderResults,
      "gallery-works":function(){return window.TICS_GALLERY_ADMIN.renderWorks({db:db,root:root,esc:esc,showNotice:showNotice,api:api});},
      "gallery-results":function(){return window.TICS_GALLERY_ADMIN.renderResults({db:db,root:root,esc:esc,showNotice:showNotice,api:api});}};
    Promise.resolve(renderers[st.tab]()).catch(function(e){
      var container=root.querySelector("#admin-tab-body");
      if(container)container.innerHTML=errorBox("Não foi possível carregar os dados: "+msg(e));
      else content.insertAdjacentHTML("beforeend",errorBox(msg(e)));
    });
  }
  function tabBody(){
    var content=root.querySelector("#admin-content");
    var existing=content.querySelector("#admin-tab-body");
    if(existing)existing.remove();
    var div=document.createElement("div");div.id="admin-tab-body";content.appendChild(div);return div;
  }
  function setBody(html){tabBody().innerHTML=html;}
  async function renderExhibitions(){
    var e=selected();
    var rows=st.exhibitions.map(function(x){
      return '<tr><td><strong>'+esc(x.title)+'</strong><small>'+esc(x.slug)+'</small></td>'+
        '<td><span class="admin-status '+(x.status==="published"?"published":x.status==="closed"?"closed":"")+'">'+(x.status==="published"?"Publicada":x.status==="closed"?"Encerrada":"Rascunho")+'</span></td>'+
        '<td><button class="museum-btn secondary small" data-open="'+esc(x.id)+'">Editar</button></td></tr>';
    }).join("");
    setBody('<div class="admin-grid"><div class="admin-card"><h2>Criar exposição</h2>'+
      '<form id="exhibition-create" class="admin-form"><div class="field"><label for="new-title">Título da exposição</label><input id="new-title" maxlength="120" required placeholder="Um olhar, muitas interpretações"></div>'+
      '<div class="field"><label for="new-intro">Apresentação ao visitante</label><textarea id="new-intro" placeholder="Apresente o percurso da exposição"></textarea></div>'+
      '<button class="museum-btn" type="submit">Criar rascunho</button></form>'+
      '<div class="admin-divider"></div><h3>Exposições cadastradas</h3>'+
      (rows?'<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Exposição</th><th>Situação</th><th></th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<p class="admin-empty">Nenhuma exposição cadastrada.</p>')+'</div>'+
      '<div class="admin-card"><h2>Configuração e publicação</h2>'+
      (!e?'<p>Crie ou selecione uma exposição para editar.</p>':
      '<form id="exhibition-update" class="admin-form">'+
      '<div class="field"><label for="edit-title">Título</label><input id="edit-title" maxlength="120" required value="'+esc(e.title)+'"></div>'+
      '<div class="field"><label for="edit-intro">Apresentação</label><textarea id="edit-intro">'+esc(e.intro||"")+'</textarea></div>'+
      '<div class="field"><label for="edit-consent">Aviso de consentimento e tratamento de dados</label><textarea id="edit-consent" rows="8" required placeholder="Descreva finalidade, dados coletados, responsável, contato, retenção e direitos dos participantes.">'+esc(e.consent_text||"")+'</textarea></div>'+
      '<div class="field"><label for="edit-version">Versão do termo de consentimento</label><input id="edit-version" maxlength="30" value="'+esc(e.consent_version)+'"></div>'+
      '<p class="field-help">Inclua responsável e canal de contato, finalidade, prazos de retenção e direitos dos titulares. Verifique a análise ética aplicável antes de publicar.</p>'+
      '<div class="museum-actions"><button class="museum-btn" type="submit">Salvar informações</button></div></form>'+
      '<div class="admin-divider"></div>'+
      '<p><strong>Estado:</strong> '+(e.status==="published"?"Exposição publicada e recebendo participantes.":e.status==="closed"?"Coleta encerrada. Não recebe novos participantes; visitas iniciadas podem terminar.":"Rascunho, invisível para os participantes.")+'</p>'+
      '<p>Uma publicação exige ao menos uma obra com imagem e áudio, perguntas para os dois momentos e termo de consentimento preenchido. Depois que houver participantes, o conteúdo da exposição fica bloqueado para preservar a pesquisa.</p>'+
      '<div class="museum-actions">'+(e.status==="closed"?
        '<span class="admin-status closed">Encerrada definitivamente</span>':
        '<button class="museum-btn '+(e.status==="published"?"danger":"")+'" id="toggle-publish" type="button">'+
        (e.status==="published"?"Encerrar coleta":"Publicar exposição")+'</button>')+
        '</div>')+
      '</div></div>');
    root.querySelectorAll("[data-open]").forEach(function(b){b.addEventListener("click",function(){st.selected=b.dataset.open;renderContent();});});
    root.querySelector("#exhibition-create").addEventListener("submit",async function(ev){
      ev.preventDefault();var title=root.querySelector("#new-title").value.trim(),intro=root.querySelector("#new-intro").value.trim();
      var slug=title.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,65)+"-"+Date.now().toString(36);
      var r=await db.from("exhibitions").insert({title:title,slug:slug,intro:intro,status:"draft",consent_text:"",consent_version:"v1"}).select("id").single();
      if(r.error){showNotice(msg(r.error),true);return;}
      st.selected=r.data.id;await refresh();renderContent();showNotice("Exposição criada como rascunho.");
    });
    if(!e)return;
    if(e.status==="closed"){
      var updateForm=root.querySelector("#exhibition-update");
      if(updateForm)Array.from(updateForm.elements).forEach(function(el){el.disabled=true;});
    }
    root.querySelector("#exhibition-update").addEventListener("submit",async function(ev){
      ev.preventDefault();
      var title=root.querySelector("#edit-title").value.trim(),intro=root.querySelector("#edit-intro").value.trim(),consent=root.querySelector("#edit-consent").value.trim(),version=root.querySelector("#edit-version").value.trim();
      if(!version){showNotice("Informe uma versão do termo de consentimento.",true);return;}
      var r=await db.from("exhibitions").update({title:title,intro:intro,consent_text:consent,consent_version:version}).eq("id",e.id);
      if(r.error){showNotice(msg(r.error),true);return;}
      await refresh();renderContent();showNotice("Dados da exposição salvos.");
    });
    var publishButton=root.querySelector("#toggle-publish");
    if(publishButton)publishButton.addEventListener("click",async function(){
      if(!window.confirm(e.status==="published"?
        "Encerrar definitivamente esta exposição? Novas participações serão bloqueadas e as respostas anteriores serão preservadas. Esta ação não pode ser desfeita.":
        "Publicar esta exposição e permitir a coleta de respostas?"))return;
      var status=e.status==="published"?"closed":"published";
      var r=await db.from("exhibitions").update({status:status}).eq("id",e.id);
      if(r.error){showNotice(msg(r.error),true);return;}
      await refresh();renderContent();showNotice(status==="published"?"Exposição publicada.":"Coleta encerrada; dados preservados.");
    });
  }
  function validateFile(file,kind){
    if(!file)throw new Error("Selecione o arquivo de "+kind+".");
    var allowed=kind==="imagem"?["image/jpeg","image/png","image/webp"]:["audio/mpeg","audio/mp4","audio/ogg","audio/wav","audio/x-wav","audio/webm"];
    var max=kind==="imagem"?15*1024*1024:40*1024*1024;
    if(!allowed.includes(file.type))throw new Error("Formato de "+kind+" não suportado. Use JPG/PNG/WebP para imagem e MP3/M4A/OGG/WAV/WebM para áudio.");
    if(file.size>max)throw new Error("Arquivo muito grande para "+kind+". Limite: "+(max/1024/1024)+" MB.");
  }
  function extFor(file){
    var extensions={"image/jpeg":"jpg","image/png":"png","image/webp":"webp","audio/mpeg":"mp3","audio/mp4":"m4a","audio/ogg":"ogg","audio/wav":"wav","audio/x-wav":"wav","audio/webm":"webm"};
    return extensions[file.type];
  }
  function uniquePath(exhibitionId,file){
    return exhibitionId+"/"+(window.crypto&&window.crypto.randomUUID?window.crypto.randomUUID():Date.now()+"-"+Math.random().toString(36).slice(2))+"."+extFor(file);
  }
  async function renderArtworks(){
    var e=selected();
    if(!e){setBody('<div class="admin-card">Selecione uma exposição antes de cadastrar obras.</div>');return;}
    var [works,audios]=await Promise.all([
      db.from("artworks").select("*").eq("exhibition_id",e.id).order("position"),
      db.from("artwork_audio").select("artwork_id,audio_path,transcript")
    ]);
    if(works.error)throw works.error;if(audios.error)throw audios.error;
    var map=new Map((audios.data||[]).map(function(a){return[a.artwork_id,a];}));
    var entries=await Promise.all((works.data||[]).map(async function(w){
      var a=map.get(w.id)||{},url="";
      if(a.audio_path){var signed=await db.storage.from("museum-audio").createSignedUrl(a.audio_path,3600);if(!signed.error)url=signed.data.signedUrl;}
      return '<tr><td><strong>'+esc(w.title)+'</strong><small>Ordem '+w.position+'</small></td>'+
        '<td>'+(w.image_path?'<img class="admin-preview" src="'+esc(api.imageUrl(w.image_path))+'" alt="Prévia de '+esc(w.title)+'">':"Sem imagem")+'</td>'+
        '<td>'+(url?'<audio class="admin-audio" controls preload="none" src="'+esc(url)+'"></audio>':"Sem áudio")+
        (a.transcript?'<small>Transcrição cadastrada</small>':"")+'</td>'+
        '<td><button class="museum-btn danger small" type="button" data-remove-art="'+esc(w.id)+'">Excluir</button></td></tr>';
    }));
    setBody('<div class="admin-grid"><div class="admin-card"><h2>Adicionar obra</h2>'+
      '<p>Organize as imagens na ordem do percurso. Cada sala deve ter uma imagem e sua audiodescrição.</p>'+
      '<form id="artwork-create" class="admin-form" enctype="multipart/form-data">'+
      '<div class="field"><label for="art-title">Nome da obra</label><input id="art-title" maxlength="140" required></div>'+
      '<div class="field"><label for="art-position">Ordem na galeria</label><input id="art-position" type="number" min="1" max="999" value="'+((works.data||[]).length+1)+'" required></div>'+
      '<div class="field"><label for="art-image">Imagem (JPG, PNG ou WebP · até 15 MB)</label><input id="art-image" type="file" accept="image/jpeg,image/png,image/webp" required></div>'+
      '<div class="field"><label for="art-audio">Audiodescrição (MP3, M4A, OGG, WAV ou WebM · até 40 MB)</label><input id="art-audio" type="file" accept="audio/mpeg,audio/mp4,audio/ogg,audio/wav,audio/webm" required></div>'+
      '<div class="field"><label for="art-transcript">Transcrição acessível (recomendado)</label><textarea id="art-transcript" placeholder="Digite a transcrição textual da audiodescrição"></textarea></div>'+
      '<div class="museum-actions"><button class="museum-btn" type="submit">Enviar e cadastrar obra</button></div></form></div>'+
      '<div class="admin-card"><h2>Obras da exposição</h2>'+
      (entries.length?'<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Obra</th><th>Imagem</th><th>Áudio</th><th></th></tr></thead><tbody>'+entries.join("")+'</tbody></table></div>':'<p class="admin-empty">Nenhuma obra adicionada. Cadastre a primeira imagem para montar a galeria.</p>')+
      '<p class="field-help">Os arquivos de áudio permanecem privados até o visitante registrar a primeira avaliação. As imagens estão disponíveis na exposição publicada.</p></div></div>');
    root.querySelector("#artwork-create").addEventListener("submit",async function(ev){
      ev.preventDefault();if(st.busy)return;st.busy=true;
      var button=this.querySelector('button[type="submit"]');button.disabled=true;button.textContent="Enviando arquivos…";
      var imageFile=root.querySelector("#art-image").files[0],audioFile=root.querySelector("#art-audio").files[0];
      var files=[];
      try{
        validateFile(imageFile,"imagem");validateFile(audioFile,"áudio");
        var title=root.querySelector("#art-title").value.trim(),position=Number(root.querySelector("#art-position").value),transcript=root.querySelector("#art-transcript").value.trim();
        if(!title||!Number.isInteger(position)||position<1)throw new Error("Preencha título e posição válidos.");
        var imagePath=uniquePath(e.id,imageFile),audioPath=uniquePath(e.id,audioFile);
        var first=await db.storage.from("museum-images").upload(imagePath,imageFile,{contentType:imageFile.type,upsert:false});
        if(first.error)throw first.error;files.push({bucket:"museum-images",path:imagePath});
        var second=await db.storage.from("museum-audio").upload(audioPath,audioFile,{contentType:audioFile.type,upsert:false});
        if(second.error)throw second.error;files.push({bucket:"museum-audio",path:audioPath});
        var added=await db.from("artworks").insert({exhibition_id:e.id,title:title,position:position,image_path:imagePath}).select("id").single();
        if(added.error)throw added.error;
        var audio=await db.from("artwork_audio").insert({artwork_id:added.data.id,audio_path:audioPath,transcript:transcript});
        if(audio.error){
          await db.from("artworks").delete().eq("id",added.data.id);
          throw audio.error;
        }
        renderContent();showNotice("Obra e audiodescrição cadastradas.");
      }catch(error){
        await Promise.all(files.map(function(f){return db.storage.from(f.bucket).remove([f.path]);}));
        showNotice("Erro no cadastro: "+msg(error),true);
        button.disabled=false;button.textContent="Enviar e cadastrar obra";
      }finally{st.busy=false;}
    });
    root.querySelectorAll("[data-remove-art]").forEach(function(b){b.addEventListener("click",async function(){
      var id=b.dataset.removeArt,w=(works.data||[]).find(function(x){return x.id===id;}),a=map.get(id);
      if(!window.confirm("Excluir esta obra da exposição? Esta ação não poderá ser desfeita."))return;
      var removed=await db.from("artworks").delete().eq("id",id);
      if(removed.error){showNotice(msg(removed.error),true);return;}
      var tasks=[];
      if(w&&w.image_path)tasks.push(db.storage.from("museum-images").remove([w.image_path]));
      if(a&&a.audio_path)tasks.push(db.storage.from("museum-audio").remove([a.audio_path]));
      var cleanup=await Promise.all(tasks);
      renderContent();
      showNotice(cleanup.some(function(r){return r.error;})?"Obra excluída; alguns arquivos precisam de limpeza manual.":"Obra excluída.");
    });});
  }
  function parseOptions(text){
    var lines=text.split(/\r?\n/).map(function(x){return x.trim();}).filter(Boolean);
    if(lines.length<2||lines.length>12)throw new Error("Cadastre entre 2 e 12 alternativas.");
    var seen=new Set();
    return lines.map(function(line){
      var parts=line.match(/^(!?)([A-Z0-9]{1,3})\s*\|\s*(.+)$/i);
      if(!parts)throw new Error("Cada alternativa deve seguir o formato A|Texto ou !H|Texto para opção exclusiva.");
      var code=parts[2].toUpperCase(),value=parts[3].trim();
      if(seen.has(code))throw new Error("Código de alternativa repetido: "+code);
      seen.add(code);
      return {code:code,text:value,exclusive:parts[1]==="!"};
    });
  }
  async function renderQuestions(){
    var e=selected();
    if(!e){setBody('<div class="admin-card">Selecione uma exposição.</div>');return;}
    var result=await db.from("questions").select("*").eq("exhibition_id",e.id).order("position");
    if(result.error)throw result.error;
    var data=result.data||[];
    var edit=data.find(function(q){return q.id===st.editingQuestion;})||null;
    var optionsText=edit?(edit.options||[]).map(function(o){return (o.exclusive?"!":"")+o.code+"|"+o.text;}).join("\n"):"";
    var rows=data.map(function(q){
      return '<tr><td><strong>'+esc(q.prompt)+'</strong><small>'+esc((q.options||[]).map(function(o){return o.code+") "+o.text;}).join(" · "))+'</small></td>'+
        '<td>'+(q.phase==="before"?"Antes do áudio":"Depois do áudio")+'</td><td>'+q.position+'</td>'+
        '<td><button type="button" class="museum-btn secondary small" data-edit-question="'+esc(q.id)+'">Editar</button> '+
        '<button type="button" class="museum-btn danger small" data-delete-question="'+esc(q.id)+'">Excluir</button></td></tr>';
    }).join("");
    setBody('<div class="admin-grid"><div class="admin-card"><h2>'+(edit?"Editar pergunta":"Nova pergunta")+'</h2>'+
      '<form id="question-form" class="admin-form">'+
      '<div class="field"><label for="q-phase">Momento da pesquisa</label><select id="q-phase"><option value="before" '+(edit&&edit.phase==="before"?"selected":"")+'>Antes da audiodescrição</option><option value="after" '+(edit&&edit.phase==="after"?"selected":"")+'>Depois da audiodescrição</option></select></div>'+
      '<div class="field"><label for="q-prompt">Enunciado</label><textarea id="q-prompt" required>'+esc(edit?edit.prompt:"")+'</textarea></div>'+
      '<div class="field"><label for="q-options">Alternativas (uma por linha)</label><textarea id="q-options" rows="9" required placeholder="A|Primeira alternativa&#10;B|Segunda alternativa&#10;!H|Nenhuma das opções">'+esc(optionsText)+'</textarea></div>'+
      '<p class="field-help">Use A|Texto. Um ponto de exclamação antes do código, como !H|Texto, indica resposta mutuamente exclusiva em perguntas de seleção múltipla.</p>'+
      '<div class="field"><label for="q-position">Ordem da pergunta</label><input id="q-position" type="number" min="1" max="999" value="'+(edit?edit.position:data.length+1)+'"></div>'+
      '<div class="field check"><input id="q-multiple" type="checkbox" '+(!edit||edit.multiple?"checked":"")+'><label for="q-multiple">Permitir múltiplas alternativas</label></div>'+
      '<div class="museum-actions"><button class="museum-btn" type="submit">'+(edit?"Salvar alteração":"Adicionar pergunta")+'</button>'+
      (edit?'<button class="museum-btn secondary" type="button" id="q-cancel">Cancelar edição</button>':"")+'</div></form>'+
      '<div class="admin-divider"></div><p>Para comparar o primeiro e o segundo olhar, use as mesmas perguntas nos dois momentos, mantendo os mesmos códigos das alternativas.</p>'+
      '<button type="button" class="museum-btn secondary small" id="import-original">Completar roteiro com perguntas originais</button></div>'+
      '<div class="admin-card"><h2>Roteiro de perguntas</h2>'+
      (rows?'<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Pergunta</th><th>Momento</th><th>Ordem</th><th>Ações</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<p class="admin-empty">Ainda não há perguntas nesta exposição.</p>')+
      '</div></div>');
    root.querySelector("#question-form").addEventListener("submit",async function(ev){
      ev.preventDefault();var payload;
      try{
        payload={
          exhibition_id:e.id,
          phase:root.querySelector("#q-phase").value,
          prompt:root.querySelector("#q-prompt").value.trim(),
          options:parseOptions(root.querySelector("#q-options").value),
          position:Number(root.querySelector("#q-position").value),
          multiple:root.querySelector("#q-multiple").checked
        };
        if(!payload.prompt||!Number.isInteger(payload.position)||payload.position<1)throw new Error("Preencha o enunciado e a ordem da pergunta.");
      }catch(ex){showNotice(msg(ex),true);return;}
      var result=edit?await db.from("questions").update(payload).eq("id",edit.id):await db.from("questions").insert(payload);
      if(result.error){showNotice(msg(result.error),true);return;}
      st.editingQuestion=null;renderContent();showNotice(edit?"Pergunta alterada.":"Pergunta cadastrada.");
    });
    root.querySelectorAll("[data-edit-question]").forEach(function(b){b.addEventListener("click",function(){st.editingQuestion=b.dataset.editQuestion;renderContent();});});
    root.querySelectorAll("[data-delete-question]").forEach(function(b){b.addEventListener("click",async function(){
      if(!window.confirm("Excluir esta pergunta?"))return;
      var result=await db.from("questions").delete().eq("id",b.dataset.deleteQuestion);
      if(result.error){showNotice(msg(result.error),true);return;}
      st.editingQuestion=null;renderContent();showNotice("Pergunta excluída.");
    });});
    var cancel=root.querySelector("#q-cancel");
    if(cancel)cancel.addEventListener("click",function(){st.editingQuestion=null;renderContent();});
    root.querySelector("#import-original").addEventListener("click",async function(){
      var cfg=window.TICS_QUIZ_CONFIG;
      if(!cfg||!cfg.artworks||!cfg.artworks[0]||!cfg.artworks[0].questions){showNotice("Perguntas originais indisponíveis.",true);return;}
      if(!window.confirm("Completar o roteiro com perguntas originais ainda ausentes? A pergunta sobre a descrição ficará somente após o áudio."))return;
      var original=cfg.artworks[0].questions, rows=[];
      original.forEach(function(q,i){
        var phases=i===0 ? ["before","after"] : ["after"];
        phases.forEach(function(phase){
          if(!data.some(function(existing){return existing.phase===phase && existing.prompt.trim()===q.title.trim();})){
            rows.push({exhibition_id:e.id,phase:phase,prompt:q.title,options:q.options,multiple:true,position:i+1});
          }
        });
      });
      if(!rows.length){showNotice("O roteiro já contém as perguntas originais.");return;}
      var result=await db.from("questions").insert(rows);
      if(result.error){showNotice(msg(result.error),true);return;}
      renderContent();showNotice(rows.length+" pergunta(s) original(is) adicionada(s).");
    });
  }
  async function fetchAll(table,setup){
    var records=[],start=0,size=500;
    while(true){
      var query=db.from(table).select("*").range(start,start+size-1);
      query=setup(query);
      var r=await query;
      if(r.error)throw r.error;
      records.push.apply(records,r.data||[]);
      if(!r.data||r.data.length<size)break;
      start+=size;
    }
    return records;
  }
  function exportFile(body,name,type){
    var blob=new Blob([body],{type:type}),url=URL.createObjectURL(blob),link=document.createElement("a");
    link.href=url;link.download=name;document.body.appendChild(link);link.click();link.remove();
    window.setTimeout(function(){URL.revokeObjectURL(url);},1500);
  }
  function csvField(value){
    var v=String(value==null?"":value);
    if(/^[\s]*[=+\-@]/.test(v))v="'"+v;
    return '"'+v.replace(/"/g,'""')+'"';
  }
  async function renderResults(){
    var e=selected();
    if(!e){setBody('<div class="admin-card">Selecione uma exposição para consultar resultados.</div>');return;}
    var sessions=await fetchAll("participant_sessions",function(q){return q.eq("exhibition_id",e.id).order("created_at",{ascending:false});});
    var responses=[];
    for(var i=0;i<sessions.length;i+=80){
      var ids=sessions.slice(i,i+80).map(function(s){return s.id;});
      var batch=await fetchAll("responses",function(q){return q.in("session_id",ids).order("created_at",{ascending:false});});
      responses.push.apply(responses,batch);
    }
    var countBefore=responses.filter(function(r){return r.phase==="before";}).length;
    var countAfter=responses.filter(function(r){return r.phase==="after";}).length;
    var countAudio=responses.filter(function(r){return r.media_mode==="audio";}).length;
    var countText=responses.filter(function(r){return r.media_mode==="transcript";}).length;
    var grouped=new Map();
    responses.forEach(function(r){
      (r.answers||[]).forEach(function(a){
        var key=r.phase+"::"+a.question_id;
        if(!grouped.has(key))grouped.set(key,{phase:r.phase,id:a.question_id,counts:{}});
        (a.selections||[]).forEach(function(code){var item=grouped.get(key);item.counts[code]=(item.counts[code]||0)+1;});
      });
    });
    var questions=await db.from("questions").select("id,prompt,phase,options,multiple").eq("exhibition_id",e.id);
    if(questions.error)throw questions.error;
    var labels=new Map((questions.data||[]).map(function(q){return[q.id,q.prompt];}));
    var engine=window.TICS_RESEARCH_ANALYSIS;
    if(!engine)throw new Error("O módulo de comparação pareada não foi carregado.");
    var paired=engine.buildPairedAnalysis(sessions,responses,questions.data||[]);
    var pairedRows=paired.summaries.map(function(item){
      var pct=item.total?Math.round(100*item.changed/item.total):0;
      return '<tr><td>'+esc(item.prompt)+'</td><td>'+item.total+'</td><td>'+item.changed+
        '</td><td>'+item.maintained+'</td><td>'+pct+'%</td></tr>';
    }).join("");

    var breakdown=Array.from(grouped.values()).map(function(item){
      return '<tr><td>'+esc(item.phase==="before"?"Antes":"Depois")+'</td><td>'+esc(labels.get(item.id)||item.id)+'</td>'+
        '<td>'+esc(Object.entries(item.counts).map(function(p){return p[0]+": "+p[1];}).join(" · "))+'</td></tr>';
    }).join("");
    var participantRows=sessions.map(function(s){
      var mine=responses.filter(function(r){return r.session_id===s.id;});
      return '<tr><td><code>'+esc(s.id.slice(0,8))+'</code></td><td>'+esc(s.display_name||"Sem nome")+'</td>'+
        '<td>'+esc(new Date(s.created_at).toLocaleString("pt-BR"))+'</td>'+
        '<td>'+mine.filter(function(r){return r.phase==="before";}).length+'</td>'+
        '<td>'+mine.filter(function(r){return r.phase==="after";}).length+'</td>' +
        '<td><button class="museum-btn danger small" type="button" data-delete-session="'+esc(s.id)+'">Excluir</button></td></tr>';
    }).join("");
    setBody('<div class="admin-grid"><div class="admin-card"><h2>Resumo da coleta</h2>'+
      '<p><strong>'+sessions.length+'</strong> participações iniciadas</p>'+
      '<p><strong>'+countBefore+'</strong> avaliações antes do áudio</p>'+
      '<p><strong>'+countAfter+'</strong> avaliações depois do áudio</p>'+
      '<p><strong>'+countAudio+'</strong> audiodescrições ouvidas até o fim · <strong>'+countText+'</strong> transcrições consultadas</p>'+
      '<div class="museum-actions"><button type="button" class="museum-btn" id="export-paired-csv">Exportar comparação (sem nomes)</button>'+
      '<button type="button" class="museum-btn secondary" id="export-csv">Exportar CSV completo</button>'+
      '<button type="button" class="museum-btn secondary" id="export-json">Exportar JSON completo</button></div>'+
      '<p class="field-help">A comparação usa códigos P0001... sem nomes, mas continua pseudonimizada (não totalmente anônima). As exportações completas podem conter nomes; guarde-as apenas em local institucional restrito, nunca no GitHub.</p></div>'+
      '<div class="admin-card"><h2>Distribuição por alternativa</h2>'+
      (breakdown?'<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Etapa</th><th>Pergunta</th><th>Alternativas marcadas</th></tr></thead><tbody>'+breakdown+'</tbody></table></div>':'<p class="admin-empty">Nenhuma resposta para analisar.</p>')+'</div>'+
      '<div class="admin-card full-span"><h2>Comparação pareada — antes e depois</h2>'+
      '<p>Compara somente as escolhas feitas pela mesma pessoa na mesma obra, quando enunciado, alternativas e multiplicidade são equivalentes nos dois momentos. Mudança não significa melhora ou piora.</p>'+
      (pairedRows?'<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Pergunta comparável</th><th>Pares</th><th>Mudaram</th><th>Mantiveram</th><th>Mudança</th></tr></thead><tbody>'+pairedRows+'</tbody></table></div>':'<p class="admin-empty">Não há questões equivalentes nos dois momentos para comparação.</p>')+
      '</div>'+
      '<div class="admin-card full-span"><h2>Participantes e etapas concluídas</h2>'+
      (participantRows?'<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Código</th><th>Nome</th><th>Início</th><th>Antes</th><th>Depois</th><th>Exclusão</th></tr></thead><tbody>'+participantRows+'</tbody></table></div>':'<p class="admin-empty">Nenhum participante ainda.</p>')+'</div></div>');
    root.querySelectorAll("[data-delete-session]").forEach(function(button){
      button.addEventListener("click",async function(){
        var sessionId=button.dataset.deleteSession;
        if(!window.confirm("Excluir definitivamente esta participação e todas as respostas vinculadas?"))return;
        button.disabled=true;
        var removed=await db.from("participant_sessions").delete().eq("id",sessionId);
        if(removed.error){button.disabled=false;showNotice("Falha ao excluir: "+msg(removed.error),true);return;}
        await renderResults();showNotice("Participação excluída do banco de dados.");
      });
    });
    root.querySelector("#export-paired-csv").addEventListener("click",function(){
      var rows=[["codigo_participante","obra_id","pergunta","antes","depois","mudou","modo_audiodescricao"]];
      paired.rows.forEach(function(item){
        rows.push([item.participant_code,item.artwork_id,item.question,
          item.before_codes,item.after_codes,item.changed,item.media_mode]);
      });
      var body="\uFEFF"+rows.map(function(row){return row.map(csvField).join(";");}).join("\r\n");
      exportFile(body,"tics-comparacao-pareada-"+e.slug+".csv","text/csv;charset=utf-8");
    });
    root.querySelector("#export-json").addEventListener("click",function(){
      exportFile(JSON.stringify({exhibition:e,sessions:sessions,responses:responses},null,2),
      "tics-pesquisa-"+e.slug+".json","application/json;charset=utf-8");
    });
    root.querySelector("#export-csv").addEventListener("click",function(){
      var names=new Map(sessions.map(function(s){return[s.id,s.display_name||""];}));
      var rows=[["sessao_id","participante_nome","obra_id","fase","pergunta_id","alternativa","modo_audio","respondido_em"]];
      responses.forEach(function(r){(r.answers||[]).forEach(function(a){
        (a.selections||[]).forEach(function(code){rows.push([r.session_id,names.get(r.session_id),r.artwork_id,r.phase,a.question_id,code,r.media_mode||"",r.created_at]);});
      });});
      var body="\uFEFF"+rows.map(function(row){return row.map(csvField).join(";");}).join("\r\n");
      exportFile(body,"tics-pesquisa-"+e.slug+".csv","text/csv;charset=utf-8");
    });
  }
  init();
}());
