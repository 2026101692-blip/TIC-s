(function () {
  "use strict";
  var root = document.getElementById("app");
  var api = window.MUSEUM_API;
  if (!root || !api) return;
  var db = api.client, esc = api.escape;
  var state = {
    exhibitions: [], exhibition: null, artworks: [], questions: [],
    sessionId: "", nickname: "", index: 0, phase: "before",
    audio: null, played: false, transcriptRead: false, mediaMode: null,
    busy: false
  };
  var transitionElement = document.getElementById("museum-transition");
  var savedSessionKey = "tics-museum-session-v1";
  function message(text) { return '<div class="museum-error" role="alert">' + esc(text) + '</div>'; }
  function busy(text) {
    root.innerHTML = '<section class="interlude"><div><span class="museum-kicker">Museu de Percepções</span>' +
      '<h1 class="interlude-title">' + esc(text || "Preparando a galeria…") + '</h1></div></section>';
  }
  function formatError(error) {
    return api.errorMessage(error).replace(/\b(?:password|token|jwt|key)\b/ig,"acesso");
  }
  function transitionTo(callback) {
    if (!transitionElement || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) {
      callback(); window.scrollTo(0, 0); return;
    }
    transitionElement.classList.remove("active");
    void transitionElement.offsetWidth;
    transitionElement.classList.add("active");
    window.setTimeout(function () {
      callback();
      window.scrollTo(0, 0);
      window.setTimeout(function () { transitionElement.classList.remove("active"); }, 260);
    }, 1810);
  }
  function failAt(id, error) {
    var target = root.querySelector("#" + id);
    if (target) {
      target.textContent = formatError(error);
      target.hidden = false;
      target.scrollIntoView({block:"nearest"});
    }
  }
  async function start() {
    if (!api.configured) {
      root.innerHTML = '<section class="museum-hero"><div class="museum-hero-content">' +
        '<span class="museum-kicker">Museu de Percepções · TIC-s</span>' +
        '<div class="hero-motif" aria-hidden="true">✧ ───── ✧</div>' +
        '<h1>Uma galeria de <em>novos olhares.</em></h1>' +
        '<p>O espaço expositivo está em preparação. A visita com registro de respostas será aberta após a configuração e a validação do banco de dados de pesquisa.</p>' +
        '<div class="museum-note">A coleta ainda não está habilitada. Nenhuma resposta é armazenada nesta página.</div>' +
        '</div></section>';
      return;
    }
    busy("Abrindo o museu…");
    try {
      var result = await db.from("exhibitions").select("id,title,intro,consent_text,consent_version").eq("status","published").order("created_at",{ascending:false});
      if (result.error) throw result.error;
      state.exhibitions = result.data || [];
      var resumed = await resume();
      if (!resumed) renderWelcome();
    } catch (error) {
      root.innerHTML = '<section class="museum-hero"><div class="museum-hero-content">' +
        '<h1>Galeria temporariamente indisponível</h1>' +
        message("Não foi possível carregar a pesquisa: " + formatError(error)) +
        '<button class="museum-btn" type="button" id="try-again">Tentar novamente</button></div></section>';
      root.querySelector("#try-again").addEventListener("click", start);
    }
  }
  function renderWelcome() {
    var choices = state.exhibitions.map(function (item, i) {
      return '<button class="exhibition-choice" type="button" data-exhibition="' + i +
        '"><strong>' + esc(item.title) + '</strong><span>' + esc(item.intro || "Percorra a exposição, observe e escute cada obra.") + '</span></button>';
    }).join("");
    root.innerHTML = '<section class="museum-hero"><div class="museum-hero-content">' +
      '<span class="museum-kicker">Bem-vindo ao Museu de Percepções</span>' +
      '<div class="hero-motif" aria-hidden="true">✧ ─── ✧ ─── ✧</div>' +
      '<h1>Há mais de uma forma <em>de ver.</em></h1>' +
      '<p>Entre em uma galeria de arte, observe cada imagem e registre o que percebeu. Em seguida, ouça sua audiodescrição e descubra se algo mudou em seu olhar.</p>' +
      '<div class="museum-note">Sua primeira resposta será registrada <strong>antes</strong> de a audiodescrição ficar disponível. Depois de ouvir, você poderá responder novamente.</div>' +
      '<div class="museum-actions"><a class="museum-btn demo-link" href="demo.html">Experimentar visita demonstrativa →</a></div>' +
      '<p class="demo-muted">Duas salas, obras de domínio público e audiodescrição de teste. Não registra respostas no banco.</p>' +
      (choices ? '<div class="exhibition-list"><span class="museum-kicker">Exposições de pesquisa disponíveis</span>' + choices + '</div>' :
      '<div class="museum-note">A coleta acadêmica ainda não está aberta. Você já pode testar o percurso demonstrativo acima.</div>') +
      '</div></section>';
    root.querySelectorAll("[data-exhibition]").forEach(function (button) {
      button.addEventListener("click", function () {
        state.exhibition = state.exhibitions[Number(button.dataset.exhibition)];
        renderIntake();
      });
    });
  }
  function renderIntake() {
    var e = state.exhibition;
    root.innerHTML = '<section class="museum-hero"><div class="museum-hero-content">' +
      '<span class="museum-kicker">Antes de começar sua visita</span>' +
      '<h1>' + esc(e.title) + '</h1>' +
      '<div class="intake-card"><h2>Registro de participação</h2><p>' + esc(e.intro || "Você percorrerá a galeria e registrará suas percepções em dois momentos.") + '</p>' +
      '<form id="participant-form">' +
      '<div class="field"><label for="participant-name">Seu nome (opcional)</label>' +
      '<input id="participant-name" name="displayName" maxlength="100" autocomplete="name" placeholder="Como prefere ser identificado?">' +
      '<span class="field-help">Deixe em branco para participar sem informar o nome.</span></div>' +
      '<div class="museum-note"><strong>Informações sobre a participação</strong><p>' +
      esc(e.consent_text || "As respostas serão armazenadas para análise acadêmica. A identificação por nome é opcional.") +
      '</p></div>' +
      '<div class="field check"><input id="consent" type="checkbox" required><label for="consent">Li as informações acima e concordo com o registro das minhas respostas para esta pesquisa.</label></div>' +
      '<div id="start-error" class="museum-error" role="alert" hidden></div>' +
      '<div class="museum-actions"><button type="button" class="museum-btn secondary" id="choose-another">Voltar</button><button class="museum-btn" id="begin" type="submit">Entrar na exposição ↗</button></div>' +
      '</form></div></div></section>';
    root.querySelector("#choose-another").addEventListener("click", renderWelcome);
    root.querySelector("#participant-form").addEventListener("submit", function (ev) {
      ev.preventDefault();
      if (!root.querySelector("#consent").checked) { failAt("start-error","É necessário concordar com o registro das respostas para participar."); return; }
      var name = root.querySelector("#participant-name").value.trim().replace(/\s+/g," ");
      beginVisit(name);
    });
  }
  async function ensureUser() {
    var auth = await db.auth.getUser();
    if (auth.error && auth.error.name !== "AuthSessionMissingError") throw auth.error;
    if (auth.data && auth.data.user) return auth.data.user;
    var created = await db.auth.signInAnonymously();
    if (created.error) throw created.error;
    return created.data.user;
  }
  async function loadExhibitionData(exhibitionId) {
    var result = await Promise.all([
      db.from("artworks").select("id,title,image_path,position").eq("exhibition_id",exhibitionId).order("position"),
      db.from("questions").select("id,phase,prompt,options,multiple,position").eq("exhibition_id",exhibitionId).order("position")
    ]);
    if (result[0].error) throw result[0].error;
    if (result[1].error) throw result[1].error;
    state.artworks = result[0].data || [];
    state.questions = result[1].data || [];
    if (!state.artworks.length || !state.questions.some(function(q){return q.phase==="before";}) ||
      !state.questions.some(function(q){return q.phase==="after";})) throw new Error("Esta exposição ainda não está pronta para receber respostas.");
  }
  async function beginVisit(name) {
    if (state.busy) return;
    state.busy = true;
    busy("Preparando a primeira sala…");
    try {
      var user = await ensureUser();
      await loadExhibitionData(state.exhibition.id);
      var created = await db.from("participant_sessions").insert({
        exhibition_id:state.exhibition.id,
        owner_id:user.id,
        display_name:name || null,
        consent_version:state.exhibition.consent_version,
        consented_at:new Date().toISOString()
      }).select("id").single();
      if (created.error) throw created.error;
      state.sessionId = created.data.id;
      state.nickname = name;
      state.index = 0; state.phase = "before";
      window.sessionStorage.setItem(savedSessionKey,state.sessionId);
      transitionTo(renderRoom);
    } catch (err) {
      renderIntake();
      failAt("start-error","A participação não foi iniciada: " + formatError(err));
    } finally { state.busy = false; }
  }
  async function resume() {
    var id = window.sessionStorage.getItem(savedSessionKey);
    if (!id) return false;
    try {
      var auth = await db.auth.getUser();
      if (!auth.data || !auth.data.user) return false;
      var found = await db.from("participant_sessions").select("id,display_name,exhibition_id").eq("id",id).maybeSingle();
      if (found.error || !found.data) { window.sessionStorage.removeItem(savedSessionKey); return false; }
      var exhibition = state.exhibitions.find(function (e) {return e.id === found.data.exhibition_id;});
      if (!exhibition) {
        // Uma exposição encerrada não recebe novas visitas, mas o participante
        // pode retomar sua sessão já iniciada e concluir suas respostas.
        var previous = await db.from("exhibitions")
          .select("id,title,intro,consent_text,consent_version,status")
          .eq("id",found.data.exhibition_id).maybeSingle();
        if (previous.error || !previous.data || previous.data.status !== "closed") {
          window.sessionStorage.removeItem(savedSessionKey); return false;
        }
        exhibition = previous.data;
      }
      state.exhibition = exhibition; state.sessionId=id; state.nickname=found.data.display_name || "";
      await loadExhibitionData(exhibition.id);
      var responses = await db.from("responses").select("artwork_id,phase").eq("session_id",id);
      if (responses.error) throw responses.error;
      var set = new Set((responses.data||[]).map(function(r){return r.artwork_id+"::"+r.phase;}));
      for (var i=0;i<state.artworks.length;i++) {
        var artId=state.artworks[i].id;
        if (!set.has(artId+"::before")) {state.index=i;state.phase="before";renderRoom();return true;}
        if (!set.has(artId+"::after")) {state.index=i;state.phase="audio";await prepareAudio();renderRoom();return true;}
      }
      renderFinished(); return true;
    } catch (error) {
      window.sessionStorage.removeItem(savedSessionKey); return false;
    }
  }
  function roomHeader() {
    var total = state.artworks.length, current = state.index + 1;
    return '<div class="gallery-top"><span class="room-label">Sala ' + String(current).padStart(2,"0") +
      ' · ' + esc(state.exhibition.title) + '</span><span class="room-progress"><span class="room-progress-track"><span style="width:' +
      Math.round((current-1) / total * 100) + '%"></span></span>' + current + ' / ' + total + ' obras</span></div>';
  }
  function questionHtml(phase) {
    return state.questions.filter(function(q){return q.phase===phase;}).map(function(q,i) {
      var opts=(Array.isArray(q.options)?q.options:[]).map(function(o) {
        return '<label class="quiz-option"><input type="' + (q.multiple ? "checkbox":"radio") +
        '" name="q-' + esc(q.id) + '" value="' + esc(o.code) + '" data-exclusive="' + (o.exclusive ? "1":"0") +
        '"><span><strong>' + esc(o.code) + ')</strong> ' + esc(o.text) + '</span></label>';
      }).join("");
      return '<fieldset class="form-question" data-question="' + esc(q.id) + '" data-multiple="' + (q.multiple ? "1":"0") +
        '"><legend>' + (i+1) + '. ' + esc(q.prompt) + '</legend>' +
        '<p class="form-question-hint">' + (q.multiple ? "Marque uma ou mais alternativas.":"Marque uma alternativa.") +
        '</p>' + opts + '</fieldset>';
    }).join("");
  }
  function galleryShell(inner) {
    var art = state.artworks[state.index];
    if (!art) {renderFinished();return;}
    var img = api.imageUrl(art.image_path);
    root.innerHTML = '<section class="gallery-stage">' + roomHeader() +
      '<div class="gallery-layout"><div class="exhibit-display"><div class="spotlight"></div>' +
      '<div class="art-frame">' + (img ? '<img src="' + esc(img) + '" alt="Obra em exibição: ' + esc(art.title) +
      '" loading="eager">' : '<div class="art-placeholder" role="img" aria-label="Imagem indisponível">Obra indisponível</div>') +
      '</div><p class="wall-plaque">' + esc(art.title) + '</p></div>' +
      '<section class="gallery-info-card" aria-label="Atividade da sala"><div class="card-molding"></div>' +
      '<div class="gallery-info-content">' + inner +
      '<div class="museum-actions"><button class="museum-btn secondary small" type="button" id="withdraw">Retirar participação e excluir minhas respostas</button></div>' +
      '</div></section></div></section>';
    root.querySelector("#withdraw").addEventListener("click",withdrawSession);
  }
  function renderRoom() {
    if (state.phase === "audio") {renderAudio();return;}
    var first = state.phase === "before";
    galleryShell('<p class="overline">' + (first ? "Primeiro olhar · Sem audiodescrição":"Segundo olhar · Após a audiodescrição") + '</p>' +
      '<h1 class="gallery-title">' + (first ? "O que você percebe?":"O que mudou no seu olhar?") + '</h1>' +
      '<p class="gallery-description">' + (first ?
        "Observe a obra com atenção. Registre sua própria percepção antes de ouvir qualquer audiodescrição.":
        "Agora que você ouviu ou leu a audiodescrição, observe a mesma imagem novamente. Registre sua percepção neste segundo momento.") +
      '</p><form id="answer-form">' + questionHtml(state.phase) +
      '<div class="museum-error" id="answer-error" role="alert" hidden></div>' +
      '<div class="museum-actions"><button class="museum-btn" id="submit-answer" type="submit">' +
      (first ? "Registrar primeiro olhar →":"Concluir esta sala →") + '</button></div></form>');
    root.querySelectorAll("fieldset[data-multiple='1']").forEach(function(fieldset) {
      fieldset.addEventListener("change",function(e) {
        var input=e.target;
        if (!input || input.type !== "checkbox" || !input.checked) return;
        var boxes=Array.from(fieldset.querySelectorAll('input[type="checkbox"]'));
        if (input.dataset.exclusive==="1") boxes.forEach(function(b){if(b!==input)b.checked=false;});
        else boxes.forEach(function(b){if(b.dataset.exclusive==="1")b.checked=false;});
      });
    });
    root.querySelector("#answer-form").addEventListener("submit",submitAnswer);
  }
  function collectAnswers(phase) {
    var qs = state.questions.filter(function(q){return q.phase===phase;});
    return qs.map(function(q){
      var fieldset = root.querySelector('[data-question="' + q.id + '"]');
      var selected = Array.from(fieldset.querySelectorAll("input:checked")).map(function(input){return input.value;});
      return {question_id:q.id,selections:selected};
    });
  }
  async function submitAnswer(event) {
    event.preventDefault();
    if (state.busy) return;
    var phase=state.phase, answer=collectAnswers(phase);
    if (answer.some(function(a){return !a.selections.length;})) {
      failAt("answer-error","Responda a todas as perguntas antes de continuar."); return;
    }
    state.busy=true;
    var button=root.querySelector("#submit-answer");
    button.disabled=true; button.textContent="Salvando respostas…";
    try {
      var auth=await db.auth.getUser();
      if (auth.error || !auth.data.user) throw auth.error || new Error("Sessão encerrada. Atualize a página para retomar.");
      var saved=await db.from("responses").insert({
        owner_id:auth.data.user.id,session_id:state.sessionId,
        artwork_id:state.artworks[state.index].id,phase:phase,
        answers:answer,media_mode:phase==="after" ? state.mediaMode : null
      });
      if (saved.error) throw saved.error;
      if (phase==="before") {
        state.phase="audio";state.played=false;state.transcriptRead=false;
        transitionTo(function () {prepareAudio().then(renderRoom).catch(function(error){
          galleryShell(message("Não foi possível carregar a audiodescrição: "+formatError(error)) +
            '<div class="museum-actions"><button class="museum-btn" id="retry-audio">Tentar novamente</button></div>');
          var retry=root.querySelector("#retry-audio");
          if(retry)retry.addEventListener("click",function(){prepareAudio().then(renderRoom);});
        });});
      } else {
        if (state.index+1 >= state.artworks.length) {
          window.sessionStorage.removeItem(savedSessionKey);
          transitionTo(renderFinished);
        } else {
          state.index++;state.phase="before";state.audio=null;state.mediaMode=null;
          transitionTo(renderRoom);
        }
      }
    } catch (error) {
      failAt("answer-error","A resposta não foi salva: "+formatError(error));
      button.disabled=false;
      button.textContent=phase==="before" ? "Tentar salvar primeiro olhar":"Tentar concluir esta sala";
    } finally {state.busy=false;}
  }
  async function prepareAudio() {
    var artwork=state.artworks[state.index];
    var result=await db.from("artwork_audio").select("audio_path,transcript").eq("artwork_id",artwork.id).single();
    if (result.error) throw result.error;
    var url="";
    if (result.data.audio_path) {
      var signed=await db.storage.from("museum-audio").createSignedUrl(result.data.audio_path,3600);
      if (signed.error) throw signed.error;
      url=signed.data.signedUrl;
    }
    state.audio={url:url,transcript:result.data.transcript||""};
    state.played=false;state.transcriptRead=false;
  }
  function renderAudio() {
    if (!state.audio) {
      galleryShell('<h1 class="gallery-title">Preparando audiodescrição…</h1>');
      prepareAudio().then(renderRoom).catch(function(err) {
        galleryShell(message(formatError(err))+'<button class="museum-btn" id="retry-audio">Tentar novamente</button>');
        root.querySelector("#retry-audio").addEventListener("click",function(){prepareAudio().then(renderRoom);});
      });
      return;
    }
    galleryShell('<p class="overline">Pausa para escuta · Uma nova percepção</p>' +
      '<h1 class="gallery-title">A obra ganha voz.</h1>' +
      '<p class="gallery-description">Seu primeiro olhar já foi salvo. Agora ouça a audiodescrição antes de responder novamente. O áudio não começa sozinho.</p>' +
      '<div class="media-player"><p><strong>Audiodescrição de ' + esc(state.artworks[state.index].title) + '</strong></p>' +
      (state.audio.url ? '<audio id="audio-player" controls preload="none" src="' + esc(state.audio.url) +
      '">Seu navegador não oferece reprodução de áudio.</audio>' : '<p>Não há arquivo de áudio disponível.</p>') +
      (state.audio.transcript ? '<details id="transcript"><summary>Alternativa acessível: ler a transcrição</summary><p>' +
      esc(state.audio.transcript) + '</p></details>' : "") +
      '<small class="media-hint">Para avançar, escute o áudio até o fim ou abra a transcrição como alternativa de acesso.</small>' +
      '<div class="audio-complete" id="listening-done" hidden>Etapa de escuta concluída. Você pode seguir para a segunda avaliação.</div></div>' +
      '<div class="museum-actions"><button class="museum-btn" type="button" id="continue-after" disabled>Responder após a audiodescrição →</button></div>');
    var button=root.querySelector("#continue-after"), done=root.querySelector("#listening-done");
    function unlock(mode) {state.mediaMode=mode;done.hidden=false;button.disabled=false;}
    var player=root.querySelector("#audio-player");
    if(player) {
      player.addEventListener("ended",function(){state.played=true;unlock("audio");});
      player.addEventListener("error",function(){if(state.audio.transcript)done.textContent="Não foi possível reproduzir. A transcrição está disponível como alternativa.";});
    }
    var transcript=root.querySelector("#transcript");
    if(transcript)transcript.addEventListener("toggle",function(){if(transcript.open){state.transcriptRead=true;unlock("transcript");}});
    button.addEventListener("click",function(){
      if(!state.played&&!state.transcriptRead)return;
      state.phase="after";
      transitionTo(renderRoom);
    });
  }
  async function withdrawSession() {
    if (!state.sessionId || state.busy) return;
    if (!window.confirm("Deseja retirar sua participação? Seu registro e todas as respostas desta visita serão excluídos do banco. Esta ação não pode ser desfeita.")) return;
    state.busy = true;
    try {
      var deleted = await db.from("participant_sessions").delete().eq("id",state.sessionId);
      if (deleted.error) throw deleted.error;
      window.sessionStorage.removeItem(savedSessionKey);
      state.sessionId = "";state.exhibition=null;state.artworks=[];state.questions=[];
      state.audio=null;state.phase="before";state.index=0;
      renderWelcome();
    } catch(error) {
      window.alert("Não foi possível excluir sua participação: "+formatError(error)+". Use o canal de contato informado no consentimento.");
    } finally {state.busy=false;}
  }

  function renderFinished() {
    root.innerHTML='<section class="completion-panel"><div class="completion-card">' +
      '<span class="museum-kicker">Fim da visita · Experiência concluída</span><div class="hero-motif" aria-hidden="true">✧ ─ ✧</div>' +
      '<h1 class="finished-title">Obrigado por olhar de novo.</h1>' +
      '<p>Suas respostas antes e depois da audiodescrição foram registradas para a pesquisa. Cada percepção contribui para compreender novas formas de encontrar significado na arte.</p>' +
      '<p>Seu nome, se informado, está associado às respostas apenas para fins da pesquisa, conforme o aviso de participação.</p>' +
      '<span class="completion-code">Código da participação: '+esc(state.sessionId)+'</span>' +
      '<div class="museum-actions"><button class="museum-btn secondary" type="button" id="exit-museum">Voltar à entrada do museu</button>' +
      '<button class="museum-btn danger" type="button" id="withdraw">Excluir minha participação</button></div>' +
      '</div></section>';
    root.querySelector("#withdraw").addEventListener("click",withdrawSession);
    root.querySelector("#exit-museum").addEventListener("click",function(){
      state.sessionId="";state.exhibition=null;state.artworks=[];state.questions=[];state.phase="before";
      window.sessionStorage.removeItem(savedSessionKey);renderWelcome();
    });
  }
  start();
}());
