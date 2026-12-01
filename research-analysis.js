/* Agregação pareada para pesquisa: só compara perguntas com enunciado e
   alternativas equivalentes antes/depois, na mesma obra e sessão.
   Exportação usa códigos P0001... sem nome, e continua PSEUDONIMIZADA. */
(function (root, factory) {
  "use strict";
  var engine = factory();
  if (typeof module === "object" && module.exports) module.exports = engine;
  if (root) root.TICS_RESEARCH_ANALYSIS = engine;
})(typeof window !== "undefined" ? window : null, function () {
  "use strict";
  function normalized(text) {
    return String(text == null ? "" : text).trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");
  }
  function signature(question) {
    var alternatives = (Array.isArray(question.options) ? question.options : [])
      .map(function (o) {
        return [String(o.code || "").toUpperCase(), normalized(o.text), o.exclusive ? "1" : "0"].join("::");
      }).sort();
    return [normalized(question.prompt), question.multiple ? "multi" : "single",
      alternatives.join("||")].join("###");
  }
  function selectedCodes(answer) {
    return (answer && Array.isArray(answer.selections) ? answer.selections : [])
      .map(function (x) { return String(x); }).sort();
  }
  function buildPairedAnalysis(sessions, responses, questions) {
    sessions = Array.isArray(sessions) ? sessions : [];
    responses = Array.isArray(responses) ? responses : [];
    questions = Array.isArray(questions) ? questions : [];
    var before = new Map(), after = new Map(), pairs = [];
    questions.forEach(function (q) {
      var key = signature(q);
      var target = q.phase === "before" ? before : q.phase === "after" ? after : null;
      if (!target) return;
      if (!target.has(key)) target.set(key, []);
      target.get(key).push(q);
    });
    before.forEach(function (a, sig) {
      var b = after.get(sig);
      // Evitar comparação ambígua de perguntas duplicadas no mesmo momento.
      if (a.length === 1 && b && b.length === 1) {
        pairs.push({before: a[0], after: b[0], signature: sig});
      }
    });
    var participantCodes = new Map();
    sessions.slice().sort(function (a, b) {
      return String(a.created_at || "").localeCompare(String(b.created_at || "")) ||
        String(a.id).localeCompare(String(b.id));
    }).forEach(function (session, i) {
      participantCodes.set(session.id, "P" + String(i + 1).padStart(4, "0"));
    });
    var responseByRoom = new Map();
    responses.forEach(function (response) {
      if (!participantCodes.has(response.session_id)) return;
      var key = response.session_id + "::" + response.artwork_id;
      if (!responseByRoom.has(key)) responseByRoom.set(key, {});
      responseByRoom.get(key)[response.phase] = response;
    });
    var rows = [];
    var summaries = pairs.map(function (pair) {
      var summary = {prompt: pair.before.prompt, total: 0, changed: 0, maintained: 0};
      responseByRoom.forEach(function (room) {
        if (!room.before || !room.after) return;
        var first = (room.before.answers || []).find(function (a) { return a.question_id === pair.before.id; });
        var second = (room.after.answers || []).find(function (a) { return a.question_id === pair.after.id; });
        if (!first || !second) return;
        var beforeCodes = selectedCodes(first), afterCodes = selectedCodes(second);
        if (!beforeCodes.length || !afterCodes.length) return;
        var changed = beforeCodes.join("|") !== afterCodes.join("|");
        summary.total += 1;
        if (changed) summary.changed += 1; else summary.maintained += 1;
        rows.push({
          participant_code: participantCodes.get(room.before.session_id),
          artwork_id: room.before.artwork_id,
          question: pair.before.prompt,
          before_codes: beforeCodes.join("|"),
          after_codes: afterCodes.join("|"),
          changed: changed ? "sim" : "não",
          media_mode: room.after.media_mode || ""
        });
      });
      return summary;
    });
    rows.sort(function (a, b) {
      return a.participant_code.localeCompare(b.participant_code) ||
        a.artwork_id.localeCompare(b.artwork_id) || a.question.localeCompare(b.question);
    });
    return {rows: rows, summaries: summaries, matchedQuestions: pairs.length};
  }
  return {buildPairedAnalysis: buildPairedAnalysis, signature: signature};
});
