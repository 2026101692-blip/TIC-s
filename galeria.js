/* TIC-s — percurso autônomo da galeria, sem cadastro nem coleta de pesquisa.
   As obras são arquivos locais versionados no GitHub. Os áudios serão associados
   posteriormente em galeria-catalogo.js pelo campo audioSrc. */
(function () {
  "use strict";

  var root = document.getElementById("demo-root");
  var transition = document.getElementById("museum-transition");
  if (!root) return;

  var catalog = Array.isArray(window.TICS_GALLERY_CATALOG) ? window.TICS_GALLERY_CATALOG : [];
  var baseQuestion = window.TICS_QUIZ_CONFIG &&
    window.TICS_QUIZ_CONFIG.artworks &&
    window.TICS_QUIZ_CONFIG.artworks[0] &&
    window.TICS_QUIZ_CONFIG.artworks[0].questions;
  if (catalog.length === 0 || !Array.isArray(baseQuestion) || baseQuestion.length < 2) {
    root.textContent = "O acervo está temporariamente indisponível.";
    return;
  }

  var answers = new Map();
  var selected = null;
  var phase = "before";
  var audioFinished = false;
  var transcriptOpened = false;
  var searchTerm = "";
  var reduceMotion = window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function escapeHTML(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char];
    });
  }
  function stoppedAudio() {
    var player = root.querySelector("#gallery-audio-player");
    if (player) player.pause();
  }
  function goTo(view) {
    stoppedAudio();
    if (!transition || reduceMotion) {
      view();
      window.scrollTo(0, 0);
      return;
    }
    transition.classList.remove("active");
    void transition.offsetWidth;
    transition.classList.add("active");
    window.setTimeout(function () {
      view();
      window.scrollTo(0, 0);
      window.setTimeout(function () { transition.classList.remove("active"); }, 330);
    }, 1810);
  }
  function normalize(value) {
    return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  }
  function completedCount() {
    return Array.from(answers.values()).filter(function (answer) {return !!answer.before;}).length;
  }
  function hall() {
    selected = null;
    phase = "hall";
    var filtered = catalog.filter(function (work) {
      return normalize(work.title+" "+work.artist+" "+work.year).includes(normalize(searchTerm));
    });
    root.innerHTML =
      '<section class="museum-gallery-hall">' +
      '<div class="gallery-hall-head">' +
      '<p class="museum-kicker">Museu de Percepções · Galeria de livre escolha</p>' +
      '<h1>Escolha a obra. <em>Entre na sala.</em></h1>' +
      '<p>São ' + catalog.length + ' obras no acervo. Escolha qualquer uma: o corredor conduz à sala, as cortinas vermelhas se abrem e a imagem é revelada. As perguntas aparecem abaixo da obra.</p>' +
      '<div class="museum-note gallery-privacy-note"><strong>Visita para testes:</strong> a escolha e as respostas permanecem somente nesta página. Nenhum dado é enviado ao banco de pesquisa. As audiodescrições serão adicionadas em outra etapa.</div>' +
      '</div>' +
      '<div class="gallery-hall-toolbar">' +
      '<div class="gallery-hall-filter"><label for="gallery-search">Localizar obra ou artista</label>' +
      '<input id="gallery-search" type="search" placeholder="Pesquisar nas 28 obras..." value="' + escapeHTML(searchTerm) + '" autocomplete="off"></div>' +
      '<p class="gallery-hall-counter"><strong>' + completedCount() + '</strong> de ' + catalog.length + ' obras avaliadas nesta visita</p>' +
      '</div>' +
      '<div id="gallery-works" class="gallery-works">' +
      cards(filtered) +
      '</div>' +
      '<div class="gallery-hall-footer"><span>Imagens fornecidas pela curadoria · Identificação de obras provisória</span>' +
      '<button class="museum-btn secondary small" type="button" id="clear-gallery">Reiniciar minhas respostas</button></div>' +
      '</section>';
    function bindCards() {
      root.querySelectorAll("[data-gallery-id]").forEach(function (button) {
        button.addEventListener("click", function () {
          var target = catalog.find(function (work) {return work.id === button.dataset.galleryId;});
          if (!target) return;
          selected = target;
          var entry = answers.get(target.id) || {};
          phase = entry.after ? "finished" : entry.before ? (target.audioSrc ? "audio" : "awaiting") : "before";
          audioFinished = false;
          transcriptOpened = false;
          goTo(room);
        });
      });
    }
    bindCards();
    root.querySelector("#gallery-search").addEventListener("input", function (event) {
      searchTerm = event.target.value;
      var results = catalog.filter(function (work) {
        return normalize(work.title+" "+work.artist+" "+work.year).includes(normalize(searchTerm));
      });
      root.querySelector("#gallery-works").innerHTML = cards(results);
      bindCards();
    });
    root.querySelector("#clear-gallery").addEventListener("click", function () {
      if (!answers.size) return;
      if (window.confirm("Descartar todas as respostas feitas nesta visita?")) {
        answers.clear();
        hall();
      }
    });
  }
  function cards(works) {
    if (!works.length) return '<p class="gallery-empty">Nenhuma obra encontrada. Experimente outra busca.</p>';
    return works.map(function (work, i) {
      var status = answers.get(work.id);
      return '<button class="gallery-work-card" type="button" data-gallery-id="' + escapeHTML(work.id) + '"' +
        ' aria-label="Entrar na sala de ' + escapeHTML(work.title + ", " + work.artist) + '">' +
        '<span class="gallery-work-thumb">' +
        '<img src="' + escapeHTML(work.thumbnail || work.image) + '" alt="" loading="lazy" decoding="async">' +
        '<span class="gallery-work-number">Sala ' + escapeHTML(work.id.replace("obra-", "")) + '</span>' +
        '</span>' +
        '<span class="gallery-work-info">' +
        '<span class="gallery-work-artist">' + escapeHTML(work.artist) + '</span>' +
        '<strong>' + escapeHTML(work.title) + '</strong>' +
        '<span class="gallery-work-year">' + escapeHTML(work.year) + '</span>' +
        '<span class="gallery-work-entry">' + (status && status.before ? "Primeira avaliação realizada" : "Entrar nesta sala") +
        ' <span aria-hidden="true">↗</span></span></span></button>';
    }).join("");
  }
  function audioPanel(work) {
    var hasAudio = Boolean(work.audioSrc);
    var canListen = hasAudio && phase !== "before";
    var top =
      '<aside class="gallery-audio-column" aria-label="Audiodescrição da obra">' +
      '<p class="gallery-aside-kicker">Escuta e percepção</p>' +
      '<h2>A obra tem outra voz.</h2>' +
      '<p>Após seu primeiro olhar, você poderá ouvir a audiodescrição aqui.</p>';
    if (!hasAudio) {
      return top +
        '<div class="gallery-audio-unavailable">' +
        '<button class="museum-btn secondary" type="button" disabled aria-disabled="true">' +
        '<span aria-hidden="true">▶</span> Audiodescrição em breve</button>' +
        '<p>O arquivo de áudio desta obra ainda não foi enviado. O espaço já está reservado para ele.</p></div>' +
        '</aside>';
    }
    var body =
      '<div class="gallery-audio-controls">' +
      '<audio id="gallery-audio-player" controls preload="none" ' +
      (canListen ? 'src="' + escapeHTML(work.audioSrc) + '"' : 'disabled') + '></audio>' +
      (!canListen ? '<p class="gallery-audio-lock">O áudio será liberado depois de registrar a primeira avaliação.</p>' : '') +
      (canListen && work.transcript ? '<details id="gallery-transcript"><summary>Ler transcrição acessível</summary>' +
        '<p>' + escapeHTML(work.transcript) + '</p></details>' : '') +
      '</div>';
    return top + body + '</aside>';
  }
  function questionMarkup(question) {
    return '<fieldset class="form-question gallery-form-question" data-question="' + escapeHTML(question.id) + '">' +
      '<legend>' + escapeHTML(question.title) + '</legend>' +
      '<p class="form-question-hint">' + escapeHTML(question.instruction || "Selecione uma ou mais alternativas") + '</p>' +
      (question.options || []).map(function (option) {
        return '<label class="quiz-option"><input type="checkbox" name="' + escapeHTML(question.id) + '" value="' + escapeHTML(option.code) +
          '" data-exclusive="' + (option.exclusive ? "1" : "0") + '"><span><strong>' + escapeHTML(option.code) +
          ')</strong> ' + escapeHTML(option.text) + '</span></label>';
      }).join("") +
      '</fieldset>';
  }
  function room() {
    if (!selected) {hall();return;}
    var work = selected;
    var record = answers.get(work.id) || {};
    var before = phase === "before";
    var questions = before ? [baseQuestion[0]] : phase === "after" ? baseQuestion : [];
    var title = before ? "Seu primeiro olhar" :
      phase === "audio" ? "Agora, escute a obra" :
      phase === "awaiting" ? "Seu olhar foi registrado" :
      phase === "finished" ? "Sua visita a esta obra foi concluída" : "Seu segundo olhar";
    var intro = before ?
      "Observe a imagem com atenção e marque suas percepções. Você poderá escolher outras obras livremente depois." :
      phase === "audio" ? "Ouça a audiodescrição. Depois de concluir a escuta, responda novamente abaixo da imagem." :
      phase === "awaiting" ? "A primeira avaliação foi registrada apenas nesta página. A audiodescrição será adicionada posteriormente." :
      phase === "finished" ? "Você já respondeu aos dois momentos desta obra nesta visita." :
      "Olhe para a mesma imagem após ouvir ou ler a audiodescrição e responda novamente.";
    root.innerHTML =
      '<section class="gallery-visit">' +
      '<div class="gallery-visit-top"><button class="gallery-back-link" type="button" id="gallery-back">← Voltar à galeria</button>' +
      '<span class="room-label">Sala ' + escapeHTML(work.id.replace("obra-","")) +
      ' de ' + catalog.length + ' · Visita de teste</span></div>' +
      '<div class="gallery-visit-head"><p class="museum-kicker">Encontro com a obra</p>' +
      '<h1>' + escapeHTML(work.title) + '</h1>' +
      '<p>' + escapeHTML(work.artist) + ' · ' + escapeHTML(work.year) + '</p></div>' +
      '<div class="gallery-work-hero">' +
      '<div class="gallery-work-feature">' +
      '<div class="gallery-art-frame"><img src="' + escapeHTML(work.image) + '" alt="Obra em exibição: ' +
      escapeHTML(work.title) + '" decoding="async"></div>' +
      '<p class="gallery-work-caption">' + escapeHTML(work.title) + ' — ' + escapeHTML(work.artist) +
      ' <span>Arquivo fornecido pela curadoria</span></p></div>' +
      audioPanel(work) + '</div>' +
      '<section class="gallery-questions-below" aria-label="Perguntas sobre a imagem">' +
      '<div class="gallery-questions-intro"><p class="gallery-aside-kicker">' +
      (before ? "Etapa 01 · Somente a imagem" : phase === "after" ? "Etapa 02 · Após a audiodescrição" : "Sua participação na sala") +
      '</p><h2>' + escapeHTML(title) + '</h2><p>' + escapeHTML(intro) + '</p></div>' +
      (questions.length ?
        '<form id="gallery-form">' + questions.map(questionMarkup).join("") +
        '<p id="gallery-form-error" class="museum-error" role="alert" hidden></p>' +
        '<div class="museum-actions"><button class="museum-btn" type="submit">' +
        (before ? "Registrar primeiro olhar →" : "Registrar segundo olhar →") +
        '</button></div></form>' :
        '<div class="gallery-room-next">' +
        (phase === "audio" ? '<button class="museum-btn" id="gallery-after" type="button" disabled>Continuar para a segunda avaliação →</button>' :
         '<button class="museum-btn" id="gallery-different" type="button">Escolher outra obra →</button>') +
        '<p>As respostas são temporárias e não entram na coleta acadêmica oficial.</p></div>') +
      '</section></section>';
    root.querySelector("#gallery-back").addEventListener("click", function () {goTo(hall);});
    var different = root.querySelector("#gallery-different");
    if (different) different.addEventListener("click", function () {goTo(hall);});
    var form = root.querySelector("#gallery-form");
    if (form) {
      form.addEventListener("change", function (event) {
        var input = event.target;
        if (input.type !== "checkbox" || !input.checked) return;
        var field = input.closest("fieldset");
        if (!field) return;
        var candidates = Array.from(field.querySelectorAll('input[type="checkbox"]'));
        candidates.forEach(function (other) {
          if (other !== input && (input.dataset.exclusive === "1" || other.dataset.exclusive === "1")) {
            other.checked = false;
          }
        });
      });
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        var payload = {};
        questions.forEach(function (question) {
          payload[question.id] = Array.from(form.querySelectorAll('input[name="' + question.id + '"]:checked'))
            .map(function (input) {return input.value;}).sort();
        });
        if (Object.values(payload).some(function (values) {return values.length === 0;})) {
          var error = root.querySelector("#gallery-form-error");
          error.hidden = false;
          error.textContent = "Responda a todas as perguntas para continuar.";
          return;
        }
        var saved = answers.get(work.id) || {};
        saved[before ? "before" : "after"] = payload;
        answers.set(work.id, saved);
        if (before) phase = work.audioSrc ? "audio" : "awaiting";
        else phase = "finished";
        window.scrollTo({top:0,behavior:"instant"});
        room();
      });
    }
    if (phase === "audio" && work.audioSrc) {
      var player = root.querySelector("#gallery-audio-player");
      var after = root.querySelector("#gallery-after");
      if (player) player.addEventListener("ended", function () {
        audioFinished = true;
        after.disabled = false;
      });
      var details = root.querySelector("#gallery-transcript");
      if (details) details.addEventListener("toggle", function () {
        if (details.open) {transcriptOpened = true;after.disabled = false;}
      });
      if (after) after.addEventListener("click", function () {
        if (!audioFinished && !transcriptOpened) return;
        phase = "after";
        goTo(room);
      });
    }
  }

  window.addEventListener("pagehide", stoppedAudio);
  hall();
}());