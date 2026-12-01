(function () {
  "use strict";
  var root=document.getElementById("demo-root"),transition=document.getElementById("museum-transition");
  if(!root)return;
  // Obras de domínio público. Esta galeria é apenas uma demonstração.
  var artworks=[
    {
      id:"noite",title:"A Noite Estrelada",artist:"Vincent van Gogh · 1889",
      image:"https://upload.wikimedia.org/wikipedia/commons/6/66/VanGogh-starry_night_ballance1.jpg",
      source:"https://commons.wikimedia.org/wiki/File:VanGogh-starry_night.jpg",
      description:"Esta pintura apresenta uma paisagem noturna. Um grande cipreste escuro se ergue à esquerda. Na parte inferior, pequenas casas e a torre de uma igreja formam uma vila entre montanhas. Acima, o céu azul é tomado por linhas curvas, redemoinhos claros e estrelas amarelas luminosas. A pincelada cria uma sensação de movimento no céu, em contraste com a vila aparentemente tranquila."
    },
    {
      id:"onda",title:"A Grande Onda de Kanagawa",artist:"Katsushika Hokusai · cerca de 1831",
      image:"https://upload.wikimedia.org/wikipedia/commons/b/b9/%E3%80%8C%E5%AF%8C%E5%B6%BD%E4%B8%89%E5%8D%81%E5%85%AD%E6%99%AF_%E7%A5%9E%E5%A5%88%E5%B7%9D%E6%B2%96%E6%B5%AA%E8%A3%8F%E3%80%8D-Under_the_Wave_off_Kanagawa_%28Kanagawa_oki_nami_ura%29%2C_or_The_Great_Wave%2C_from_the_series_Thirty-six_Views_of_Mount_Fuji_%28Fugaku_sanj%C5%ABrokkei%29_MET_DP141042.jpg",
      source:"https://commons.wikimedia.org/wiki/File:%E3%80%8C%E5%AF%8C%E5%B6%BD%E4%B8%89%E5%8D%81%E5%85%AD%E6%99%AF_%E7%A5%9E%E5%A5%88%E5%B7%9D%E6%B2%96%E6%B5%AA%E8%A3%8F%E3%80%8D-Under_the_Wave_off_Kanagawa_(Kanagawa_oki_nami_ura),_or_The_Great_Wave,_from_the_series_Thirty-six_Views_of_Mount_Fuji_(Fugaku_sanj%C5%ABrokkei)_MET_DP141042.jpg",
      description:"Uma onda enorme e azul-escura se ergue no primeiro plano, curvando-se sobre o mar. A crista branca se divide em formas pontiagudas que lembram garras. Abaixo da onda aparecem barcos compridos com remadores. Outras ondas agitadas ocupam a parte inferior da imagem. Ao fundo, perto do centro, o monte Fuji é pequeno, com o cume claro. A diferença de tamanho entre a onda e a montanha reforça a força do mar."
    }
  ];
  var q1={id:"q1",prompt:"O que você conseguiu imaginar melhor na obra?",multiple:true,
    options:[
      ["A","A pessoa, o objeto ou a cena principal bem no centro da atenção"],
      ["B","O lugar ou o fundo onde a cena acontece"],
      ["C","As cores e o brilho da obra"],
      ["D","As formas, linhas, pinceladas e texturas"],
      ["E","As expressões, os gestos ou posições dos corpos"],
      ["F","O movimento ou a sensação de algo acontecendo"],
      ["G","Imaginei partes soltas, mas foi difícil juntar tudo"],
      ["H","Não consegui imaginar bem a obra"]
    ]};
  var q2={id:"q2",prompt:"O que mais chamou sua atenção na descrição da obra?",multiple:true,
    options:[
      ["A","Um detalhe pequeno com significado especial"],
      ["B","O contraste de luz, sombra e cores"],
      ["C","A distância entre pessoas, objetos e planos"],
      ["D","O clima do ambiente representado"],
      ["E","A postura, o gesto ou o sentimento das figuras"]
    ]};
  var state={index:0,phase:"intro",answers:{},played:false,readTranscript:false,voice:null};
  var escape=function(value){return String(value==null?"":value).replace(/[&<>"']/g,function(c){
    return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
  });};
  function stopVoice(){
    if("speechSynthesis" in window){window.speechSynthesis.cancel();}
    state.voice=null;
  }
  function transitionTo(callback){
    stopVoice();
    if(!transition || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)){
      callback();window.scrollTo(0,0);return;
    }
    transition.classList.remove("active");void transition.offsetWidth;transition.classList.add("active");
    window.setTimeout(function(){callback();window.scrollTo(0,0);
      window.setTimeout(function(){transition.classList.remove("active");},270);
    },1780);
  }
  function current(){return artworks[state.index];}
  function intro(){
    state.phase="intro";
    root.innerHTML='<section class="museum-hero"><div class="museum-hero-content">'+
      '<span class="museum-kicker">Museu de Percepções · Visita de demonstração</span>'+
      '<div class="hero-motif" aria-hidden="true">✧ ─── ✧ ─── ✧</div>'+
      '<h1>Entre. Observe. <em>Escute.</em></h1>'+
      '<p>Uma visita experimental por duas salas de arte. Observe cada obra, registre suas impressões, ouça uma audiodescrição de teste e perceba o que mudou no seu olhar.</p>'+
      '<div class="museum-note"><strong>Modo demonstração:</strong> suas respostas ficam apenas na memória desta página, não são enviadas ao banco de pesquisa e desaparecem ao recarregar ou sair. A voz usada é sintetizada pelo navegador e pode variar conforme o dispositivo.</div>'+
      '<div class="museum-actions"><button class="museum-btn" type="button" id="start-demo">Entrar no museu →</button>'+
      '<a class="museum-btn secondary demo-link" href="./">Voltar à página inicial</a></div>'+
      '<p class="demo-muted">Duas obras em domínio público · Navegação por teclado e opção de movimento reduzido</p>'+
      '</div></section>';
    root.querySelector("#start-demo").addEventListener("click",function(){
      state.index=0;state.answers={};state.phase="before";transitionTo(room);
    });
  }
  function questions(phase){return phase==="before"?[q1]:[q1,q2];}
  function choiceMarkup(q){
    return '<fieldset class="form-question" data-question="'+q.id+'"><legend>'+escape(q.prompt)+'</legend>'+
      '<p class="form-question-hint">Marque uma ou mais opções</p>'+
      q.options.map(function(option){
        return '<label class="quiz-option"><input type="checkbox" name="'+q.id+'" value="'+option[0]+'" data-exclusive="'+(option[0]==="H"?"1":"0")+'">'+
        '<span><strong>'+option[0]+')</strong> '+escape(option[1])+'</span></label>';
      }).join("")+'</fieldset>';
  }
  function galleryShell(right){
    var art=current();
    root.innerHTML='<section class="gallery-stage">'+
      '<div class="gallery-top"><span class="room-label">Galeria de demonstração · Sala '+String(state.index+1).padStart(2,"0")+
      '</span><span class="room-progress"><span class="room-progress-track"><span style="width:'+Math.round(state.index/artworks.length*100)+'%"></span></span>'+(state.index+1)+' de '+artworks.length+'</span></div>'+
      '<div class="gallery-layout"><div class="exhibit-display"><div class="spotlight"></div>'+
      '<div class="art-frame"><img id="work-image" src="'+escape(art.image)+'" alt="Reprodução da obra '+escape(art.title)+'" loading="eager"></div>'+
      '<p class="wall-plaque">'+escape(art.title)+' · '+escape(art.artist)+'</p>'+
      '<p class="demo-source"><a href="'+escape(art.source)+'" target="_blank" rel="noopener noreferrer">Fonte: Wikimedia Commons · Obra em domínio público</a></p></div>'+
      '<section class="gallery-info-card" aria-label="Etapa da demonstração"><div class="card-molding"></div><div class="gallery-info-content">'+
      '<span class="demo-badge">Visita de teste · Sem coleta de dados</span>'+right+
      '</div></section></div></section>';
    var image=root.querySelector("#work-image");
    if(image)image.addEventListener("error",function(){
      if(!root.querySelector("#image-warning")){
        var note=document.createElement("p");note.id="image-warning";note.className="museum-error";
        note.textContent="Não foi possível carregar esta reprodução. Confira sua conexão e tente recarregar a página.";
        image.parentElement.insertAdjacentElement("afterend",note);
      }
    });
  }
  function room(){
    if(state.phase==="audio"){audioStep();return;}
    var first=state.phase==="before";
    var art=current();
    var earlier=state.answers[art.id]&&state.answers[art.id].before;
    galleryShell('<p class="overline">'+(first?"Momento 01 · Antes da audiodescrição":"Momento 02 · Depois da audiodescrição")+'</p>'+
      '<h1 class="gallery-title">'+(first?"Seu primeiro olhar":"Um segundo olhar")+'</h1>'+
      '<p class="gallery-description">'+(first?
        "Observe a obra por alguns instantes. O conteúdo da audiodescrição ainda está oculto.":
        "Agora, após a audiodescrição ou sua transcrição, observe novamente a mesma imagem. Suas escolhas anteriores permanecem preservadas nesta visita.")+'</p>'+
      '<form id="demo-form">'+questions(state.phase).map(choiceMarkup).join("")+
      '<p class="museum-error" id="demo-error" role="alert" hidden></p>'+
      '<div class="museum-actions"><button type="submit" class="museum-btn">'+
      (first?"Registrar meu primeiro olhar →":"Concluir esta sala →")+'</button></div></form>');
    root.querySelectorAll('fieldset[data-question]').forEach(function(fieldset){
      fieldset.addEventListener("change",function(event){
        if(event.target.type!=="checkbox"||!event.target.checked)return;
        var selected=Array.from(fieldset.querySelectorAll('input[type="checkbox"]'));
        if(event.target.dataset.exclusive==="1"){
          selected.forEach(function(x){if(x!==event.target)x.checked=false;});
        }else{
          selected.forEach(function(x){if(x.dataset.exclusive==="1")x.checked=false;});
        }
      });
    });
    root.querySelector("#demo-form").addEventListener("submit",function(ev){
      ev.preventDefault();
      var payload={};
      questions(state.phase).forEach(function(q){
        payload[q.id]=Array.from(root.querySelectorAll('input[name="'+q.id+'"]:checked')).map(function(el){return el.value;}).sort();
      });
      if(Object.values(payload).some(function(a){return a.length===0;})){
        var err=root.querySelector("#demo-error");err.hidden=false;err.textContent="Responda a todas as perguntas para continuar.";return;
      }
      if(!state.answers[art.id])state.answers[art.id]={};
      state.answers[art.id][state.phase]=payload;
      if(first){
        state.phase="audio";state.played=false;state.readTranscript=false;transitionTo(audioStep);
      }else if(state.index+1<artworks.length){
        state.index++;state.phase="before";transitionTo(room);
      }else{
        state.phase="done";transitionTo(finish);
      }
    });
  }
  function audioStep(){
    var art=current();
    galleryShell('<p class="overline">Momento de escuta · A obra ganha voz</p>'+
      '<h1 class="gallery-title">Escute outro olhar.</h1>'+
      '<p class="gallery-description">Sua primeira resposta foi preservada somente nesta página. A audiodescrição de teste não começa sozinha: aperte o botão para ouvir ou consulte a transcrição acessível.</p>'+
      '<div class="media-player"><p><strong>Audiodescrição de '+escape(art.title)+'</strong></p>'+
      '<div class="museum-actions demo-player-controls"><button class="museum-btn" type="button" id="demo-play">▶ Reproduzir audiodescrição</button>'+
      '<button class="museum-btn secondary" type="button" id="demo-stop">■ Parar</button></div>'+
      '<p class="media-hint">Narração de demonstração gerada por voz do navegador; a qualidade da voz depende do sistema.</p>'+
      '<details id="demo-transcript"><summary>Ler transcrição (alternativa acessível)</summary><p>'+escape(art.description)+'</p></details>'+
      '<div id="demo-listened" class="audio-complete" hidden>Escuta ou leitura concluída. Você pode seguir para a segunda avaliação.</div>'+
      '</div><div class="museum-actions"><button type="button" class="museum-btn" id="demo-next" disabled>Responder após a descrição →</button></div>');
    var play=root.querySelector("#demo-play"),stop=root.querySelector("#demo-stop"),
      next=root.querySelector("#demo-next"),notice=root.querySelector("#demo-listened");
    function unlock(){notice.hidden=false;next.disabled=false;}
    play.addEventListener("click",function(){
      if(!("speechSynthesis" in window)||!("SpeechSynthesisUtterance" in window)){
        notice.hidden=false;notice.textContent="Seu navegador não oferece narração por voz. Leia a transcrição para continuar.";return;
      }
      stopVoice();
      var utterance=new SpeechSynthesisUtterance(art.description);
      utterance.lang="pt-BR";utterance.rate=0.88;utterance.pitch=1;
      var candidates=window.speechSynthesis.getVoices();
      var chosen=candidates.find(function(v){return /^pt(-BR)?$/i.test(v.lang);}) ||
        candidates.find(function(v){return /^pt/i.test(v.lang);});
      if(chosen)utterance.voice=chosen;
      utterance.onend=function(){state.played=true;play.textContent="▶ Ouvir novamente";unlock();};
      utterance.onerror=function(){notice.hidden=false;notice.textContent="A narração não pôde ser reproduzida. Abra a transcrição como alternativa.";};
      state.voice=utterance;
      play.textContent="Reproduzindo…";
      window.speechSynthesis.speak(utterance);
    });
    stop.addEventListener("click",function(){stopVoice();play.textContent="▶ Reproduzir audiodescrição";});
    var transcript=root.querySelector("#demo-transcript");
    transcript.addEventListener("toggle",function(){if(transcript.open){state.readTranscript=true;unlock();}});
    next.addEventListener("click",function(){
      if(!state.played&&!state.readTranscript)return;
      stopVoice();state.phase="after";transitionTo(room);
    });
  }
  function finish(){
    stopVoice();
    var changed=0,comparable=0;
    artworks.forEach(function(art){
      var answers=state.answers[art.id];
      if(!answers||!answers.before||!answers.after)return;
      comparable++;
      if(answers.before.q1.join("|")!==answers.after.q1.join("|"))changed++;
    });
    root.innerHTML='<section class="completion-panel"><div class="completion-card">'+
      '<span class="museum-kicker">Você concluiu a visita demonstrativa</span>'+
      '<h1 class="finished-title">Cada olhar abre uma porta.</h1>'+
      '<p>Você percorreu '+comparable+' salas, avaliando obras antes e depois de uma audiodescrição experimental.</p>'+
      '<p><strong>Em '+changed+' de '+comparable+' obras</strong> suas escolhas sobre a percepção mudaram entre os dois momentos. Isso não mede acerto nem qualidade da percepção.</p>'+
      '<p class="museum-note">Nenhuma resposta foi enviada ao banco de pesquisa. Ao fechar ou recarregar esta página, estas respostas são descartadas.</p>'+
      '<div class="museum-actions"><button type="button" class="museum-btn" id="demo-restart">Visitar novamente</button>'+
      '<a class="museum-btn secondary demo-link" href="./">Voltar ao início</a></div></div></section>';
    root.querySelector("#demo-restart").addEventListener("click",intro);
  }
  window.addEventListener("pagehide",stopVoice);
  intro();
}());