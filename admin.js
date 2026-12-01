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
      try{await confirmAdmin(result.data.user);return;}catch(e){await db.auth.signOut();renderLogin(msg(e));return;}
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
      '<h3>Primeiro acesso</h3><p>Se ainda não tem conta, cadastre seu e-mail e crie uma senha de no mínimo 6 caracteres. Confirme o e-mail recebido e depois entre. Somente os endereços previamente autorizados terão acesso administrativo.</p>'+
      '<form id="admin-signup-form" class="admin-form"><div class="field"><label for="signup-email">E-mail</label><input id="signup-email" type="email" autocomplete="email" required></div>'+
      '<div class="field"><label for="signup-password">Crie uma senha com 6 caracteres ou mais</label><input id="signup-password" type="password" autocomplete="new-password" minlength="6" required></div>'+
      '<button class="museum-btn secondary" type="submit">Criar conta</button></form>'+
      '<div id="signup-feedback" role="status" aria-live="polite"></div></div></section>';
    root.querySelector("#login-form").addEventListener("submit",async function(e){
      e.preventDefault();
      var submit=this.querySelector("button");submit.disabled=true;
      try{
        var email=root.querySelector("#login-email").value.trim(),password=root.querySelector("#login-password").value;
        var result=await db.auth.signInWithPassword({email:email,password:password});
        if(result.error)throw result.error;
        await confirmAdmin(result.data.user);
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
          try{await confirmAdmin(created.data.user);}
          catch(err){await db.auth.signOut();feedback.className="museum-error";feedback.textContent="Conta criada. Confirme seu e-mail e entre novamente. O acesso administrativo exige um e-mail autorizado."; }
        }else{
          feedback.className="museum-success";
          feedback.textContent="Cadastro solicitado. Verifique o e-mail de confirmação e depois entre com sua senha na área acima.";
        }
      }catch(err){feedback.className="museum-error";feedback.textContent="Não foi possível criar a conta: "+msg(err);}
      finally{if(btn.isConnected)btn.disabled=false;}
    });
  }

  async function confirmAdmin(user){
    if(!user||user.is_anonymous)throw new Error("Uma conta administrativa não pode ser anônima.");
    var result=await db.from("admins").select("user_id").eq("user_id",user.id).maybeSingle();
    if(result.error)throw result.error;
    if(!result.data){
      var grant=await db.rpc("ensure_museum_admin");
      if(grant.error)throw grant.error;
      if(!grant.data)throw new Error("Este e-mail não está autorizado como administrador ou ainda não foi confirmado.");
      var checked=await db.from("admins").select("user_id").eq("user_id",user.id).maybeSingle();
      if(checked.error)throw checked.error;
      if(!checked.data)throw new Error("Não foi possível confirmar o perfil de administrador.");
    }
    st.user=user;
    await refresh();
    renderApp();
  }
  async function refresh(){st.exhibitions=[];}
  function renderApp(){
    root.innerHTML='<div class="admin-heading"><div><h1>Curadoria da pesquisa</h1><p>Gerencie o acervo, as perguntas e as respostas registradas.</p></div>'+
      '<button class="museum-btn secondary small" type="button" id="logout">Sair da conta</button></div>'+
      '<nav class="admin-nav" aria-label="Administração">'+
      [["gallery-works","Acervo do museu"],["gallery-results","Respostas do museu"]].map(function(pair){
        return '<button type="button" class="admin-tab" data-tab="'+pair[0]+'" '+(pair[0]===st.tab?'aria-current="page"':'')+'>'+pair[1]+'</button>';
      }).join("")+'</nav><div id="admin-notice" hidden></div><section id="admin-content"></section>';
    root.querySelector("#logout").addEventListener("click",async function(){await db.auth.signOut();renderLogin();});
    root.querySelectorAll("[data-tab]").forEach(function(b){b.addEventListener("click",function(){st.tab=b.dataset.tab;st.editingQuestion=null;renderApp();});});
    renderContent();
  }
  function renderContent(){
    var content=root.querySelector("#admin-content");
    if(!content)return;
    content.innerHTML='<div id="admin-tab-body" class="admin-card">Carregando…</div>';
    var renderers={
      "gallery-works":function(){return window.TICS_GALLERY_ADMIN.renderWorks({db:db,root:root,esc:esc,showNotice:showNotice,api:api});},
      "gallery-results":function(){return window.TICS_GALLERY_ADMIN.renderResults({db:db,root:root,esc:esc,showNotice:showNotice,api:api});}};
    Promise.resolve(renderers[st.tab]()).catch(function(e){
      var container=root.querySelector("#admin-tab-body");
      if(container)container.innerHTML=errorBox("Não foi possível carregar os dados: "+msg(e));
      else content.insertAdjacentHTML("beforeend",errorBox(msg(e)));
    });
  }
  init();
}());
