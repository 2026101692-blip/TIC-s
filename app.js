(function () {
  "use strict";
  var config = window.TICS_QUIZ_CONFIG;
  var root = document.getElementById("app");
  if (!root || !config || !Array.isArray(config.artworks) || !config.artworks.length) {
    if (root) root.textContent = "O questionário ainda não foi configurado.";
    return;
  }

  var questions = [];
  config.artworks.forEach(function (artwork) {
    (artwork.questions || []).forEach(function (question) {
      questions.push({ artwork: artwork, question: question, key: artwork.id + "::" + question.id });
    });
  });
  if (!questions.length) {
    root.textContent = "Ainda não existem perguntas cadastradas.";
    return;
  }

  var stage = "intro", index = 0, participant = null, answers = {}, validation = "";
  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char];
    });
  }
  function newId() {
    return window.crypto && window.crypto.randomUUID
      ? window.crypto.randomUUID()
      : "tic-" + Date.now() + "-" + Math.random().toString(36).slice(2);
  }
  function getSelected(item) { return answers[item.key] || []; }
  function answerText(question, code) {
    var option = question.options.find(function (o) { return o.code === code; });
    return option ? option.text : code;
  }
  function header(step, label) {
    return '<div class="panel-heading"><span class="step-pill">' + step +
      '</span><span class="step-caption">' + esc(label) + '</span></div>';
  }
  function focusStage() {
    var title = root.querySelector("#stage-title");
    if (title) { title.tabIndex = -1; title.focus({preventScroll: true}); }
    window.scrollTo({top:0, behavior:"instant"});
  }
  function render() {
    if (stage === "intro") renderIntro();
    else if (stage === "question") renderQuestion();
    else if (stage === "review") renderReview();
    else if (stage === "finished") renderFinished();
  }

  function renderIntro() {
    root.innerHTML = [
      '<div class="panel-inner">', header("01", "Identificação do participante"),
      '<h2 class="panel-title" id="stage-title">Antes de começar...</h2>',
      '<p class="description">Informe seu nome para identificar suas respostas. Se preferir, você também pode participar sem informar o nome.</p>',
      '<form id="identity-form" novalidate>',
      '<label class="field-label" for="participant-name">Seu nome</label>',
      '<input class="name-input" id="participant-name" name="name" maxlength="100" autocomplete="name" placeholder="Como você gostaria de ser identificado?">',
      '<label class="toggle-line" for="anonymous"><input id="anonymous" name="anonymous" type="checkbox">Prefiro responder sem informar meu nome.</label>',
      '<div class="note"><strong>Informação importante:</strong> esta é uma versão de teste. As respostas não são enviadas a um servidor; ao final, você poderá baixar seus próprios dados. Não há pontuação nem respostas certas ou erradas.</div>',
      '<label class="toggle-line" for="understood"><input id="understood" name="understood" type="checkbox">Entendi que esta versão não envia minhas respostas pela internet.</label>',
      '<p id="identity-error" class="validation" role="alert" hidden></p>',
      '<div class="actions"><button class="btn" type="submit">Começar questionário →</button></div>',
      '</form></div>'
    ].join("");
    var input = root.querySelector("#participant-name");
    var anonymous = root.querySelector("#anonymous");
    var understood = root.querySelector("#understood");
    var error = root.querySelector("#identity-error");
    anonymous.addEventListener("change", function () {
      input.disabled = anonymous.checked;
      if (anonymous.checked) input.value = "";
    });
    root.querySelector("#identity-form").addEventListener("submit", function (event) {
      event.preventDefault();
      var name = input.value.trim().replace(/\s+/g, " ");
      if (!anonymous.checked && !name) {
        error.textContent = "Digite seu nome ou escolha responder sem informar o nome.";
        error.hidden = false; input.focus(); return;
      }
      if (!understood.checked) {
        error.textContent = "Confirme que compreendeu como os dados são tratados nesta demonstração.";
        error.hidden = false; understood.focus(); return;
      }
      participant = {
        id: newId(),
        name: anonymous.checked ? "" : name,
        anonymous: anonymous.checked,
        startedAt: new Date().toISOString()
      };
      answers = {}; index = 0; validation = ""; stage = "question";
      render(); focusStage();
    });
  }

  function artworkHtml(artwork) {
    var hasImage = Boolean(artwork.image), hasText = Boolean(artwork.description);
    var html = '<div class="artwork"><h3>' + esc(artwork.title) + '</h3>';
    if (hasImage) {
      html += '<figure><img src="' + esc(artwork.image) + '" alt="' +
        esc(artwork.imageAlt || artwork.title) +
        '" loading="lazy"><figcaption>' + esc(artwork.title) + '</figcaption></figure>';
    }
    if (hasText) html += '<p>' + esc(artwork.description) + '</p>';
    if (!hasImage && !hasText)
      html += '<p>Espaço reservado para a imagem e a descrição da obra. As perguntas abaixo estão disponíveis apenas para testar o questionário.</p>';
    return html + '</div>';
  }

  function renderQuestion() {
    var item = questions[index], question = item.question, marked = getSelected(item);
    var percentage = Math.round(100 * (index + 1) / questions.length);
    var choicesHtml = question.options.map(function (option) {
      return '<label class="option"><input type="checkbox" name="choice" value="' +
        esc(option.code) + '"' + (marked.includes(option.code) ? " checked" : "") + '>' +
        '<span class="option-code" aria-hidden="true">' + esc(option.code) + ')</span><span>' +
        esc(option.text) + '</span></label>';
    }).join("");
    root.innerHTML = [
      '<div class="panel-inner">', header("02", "Questão " + (index + 1) + " de " + questions.length),
      '<div class="progress" role="progressbar" aria-label="Progresso do questionário" aria-valuemin="0" aria-valuemax="100" aria-valuenow="',
      String(percentage), '"><div class="progress-bar" style="width:', String(percentage), '%"></div></div>',
      '<p class="overline">', esc(item.artwork.title), '</p>',
      artworkHtml(item.artwork),
      '<h2 class="question-title" id="stage-title">', esc(question.title), '</h2>',
      '<p class="question-hint">', esc(question.instruction || "Marque uma ou mais opções"), '</p>',
      '<fieldset class="options" aria-label="Alternativas">', choicesHtml, '</fieldset>',
      '<p class="validation" role="alert" id="choice-error" hidden></p>',
      '<div class="actions"><button class="btn ghost" id="back" type="button">← Voltar</button>',
      '<button class="btn" id="next" type="button">',
      index === questions.length - 1 ? "Revisar respostas →" : "Próxima pergunta →",
      '</button></div></div>'
    ].join("");

    var checkboxes = Array.from(root.querySelectorAll('input[name="choice"]'));
    checkboxes.forEach(function (checkbox) {
      checkbox.addEventListener("change", function () {
        var option = question.options.find(function (o) { return o.code === checkbox.value; });
        var next = new Set(getSelected(item));
        if (checkbox.checked) {
          if (option.exclusive) next = new Set([checkbox.value]);
          else {
            question.options.filter(function (o) { return o.exclusive; })
              .forEach(function (o) { next.delete(o.code); });
            next.add(checkbox.value);
          }
        } else next.delete(checkbox.value);
        answers[item.key] = Array.from(next);
        validation = "";
        checkboxes.forEach(function (box) { box.checked = next.has(box.value); });
        root.querySelector("#choice-error").hidden = true;
      });
    });
    root.querySelector("#back").addEventListener("click", function () {
      validation = "";
      if (index === 0) stage = "intro";
      else index -= 1;
      render(); focusStage();
    });
    root.querySelector("#next").addEventListener("click", function () {
      if (!getSelected(item).length) {
        validation = "Selecione pelo menos uma alternativa antes de continuar.";
        var error = root.querySelector("#choice-error");
        error.textContent = validation; error.hidden = false; return;
      }
      validation = "";
      if (index === questions.length - 1) stage = "review";
      else index += 1;
      render(); focusStage();
    });
  }

  function renderReview() {
    var label = participant.anonymous ? "Participante sem nome" : participant.name;
    var list = questions.map(function (item, itemIndex) {
      var selected = getSelected(item).map(function (code) {
        return esc(code + ") " + answerText(item.question, code));
      }).join("<br>");
      return '<li><strong>' + esc(item.artwork.title) + ' · ' + esc(item.question.title) +
        '</strong><span>' + selected + '</span><button class="btn ghost" type="button" data-edit="' +
        itemIndex + '">Alterar resposta</button></li>';
    }).join("");
    root.innerHTML = [
      '<div class="panel-inner">', header("03", "Revisão das respostas"),
      '<h2 class="panel-title" id="stage-title">Confira antes de finalizar</h2>',
      '<p class="description">Identificação: <strong>', esc(label),
      '</strong>. Você pode voltar para alterar qualquer resposta.</p>',
      '<ul class="summary-list">', list, '</ul>',
      '<div class="actions"><button class="btn secondary" id="review-back" type="button">← Voltar</button>',
      '<button class="btn" id="finish" type="button">Finalizar →</button></div></div>'
    ].join("");
    root.querySelectorAll("[data-edit]").forEach(function (button) {
      button.addEventListener("click", function () {
        index = Number(button.dataset.edit); stage = "question"; render(); focusStage();
      });
    });
    root.querySelector("#review-back").addEventListener("click", function () {
      index = questions.length - 1; stage = "question"; render(); focusStage();
    });
    root.querySelector("#finish").addEventListener("click", function () {
      participant.finishedAt = new Date().toISOString();
      stage = "finished"; render(); focusStage();
    });
  }

  function responseData() {
    return {
      schemaVersion: "1.0",
      study: config.title,
      questionnaireVersion: config.version,
      participant: participant,
      responses: questions.map(function (item) {
        return {
          artworkId: item.artwork.id,
          artworkTitle: item.artwork.title,
          questionId: item.question.id,
          questionTitle: item.question.title,
          selections: getSelected(item).map(function (code) {
            return {code:code, text:answerText(item.question, code)};
          })
        };
      })
    };
  }

  function csvSafe(value) {
    var text = String(value == null ? "" : value);
    if (/^[\s]*[=+\-@]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  }
  function download(content, filename, type) {
    var blob = new Blob([content], {type:type});
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url; link.download = filename; document.body.appendChild(link);
    link.click(); link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }
  function exportCSV() {
    var header = ["participante_id","participante_nome","anonimo","iniciado_em","finalizado_em",
      "obra_id","obra_titulo","pergunta_id","pergunta","alternativa","resposta"];
    var rows = [header];
    responseData().responses.forEach(function (item) {
      item.selections.forEach(function (selection) {
        rows.push([participant.id, participant.name, participant.anonymous ? "sim" : "nao",
          participant.startedAt, participant.finishedAt, item.artworkId, item.artworkTitle,
          item.questionId, item.questionTitle, selection.code, selection.text]);
      });
    });
    var csv = "\uFEFF" + rows.map(function (row) {
      return row.map(csvSafe).join(";");
    }).join("\r\n");
    download(csv, "tics-respostas-" + participant.id.slice(0,8) + ".csv", "text/csv;charset=utf-8");
  }

  function renderFinished() {
    root.innerHTML = [
      '<div class="panel-inner">', header("04", "Atividade concluída"),
      '<div class="completion-icon" aria-hidden="true">✓</div>',
      '<h2 class="panel-title" id="stage-title">Obrigado por participar!</h2>',
      '<p class="description">Suas respostas foram preenchidas. Nesta versão de teste, você precisa <strong>baixar o arquivo</strong> para conservar os dados: nada foi enviado automaticamente ao pesquisador.</p>',
      '<p class="description">Código desta participação: <code class="code-ref">',
      esc(participant.id), '</code></p>',
      '<div class="download-actions"><button class="btn" id="csv" type="button">Baixar respostas (CSV) ↓</button>',
      '<button class="btn secondary" id="json" type="button">Baixar JSON ↓</button></div>',
      '<div class="note">O arquivo pode conter seu nome. <strong>Não envie respostas com nomes para um repositório GitHub público.</strong> Guarde o arquivo em local apropriado para a pesquisa.</div>',
      '<div class="actions"><button class="btn ghost" id="restart" type="button">Nova participação</button></div></div>'
    ].join("");
    root.querySelector("#csv").addEventListener("click", exportCSV);
    root.querySelector("#json").addEventListener("click", function () {
      download(JSON.stringify(responseData(), null, 2),
        "tics-respostas-" + participant.id.slice(0,8) + ".json", "application/json;charset=utf-8");
    });
    root.querySelector("#restart").addEventListener("click", function () {
      stage = "intro"; index = 0; participant = null; answers = {}; validation = "";
      render(); focusStage();
    });
  }

  render();
}());