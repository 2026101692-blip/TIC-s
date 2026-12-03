const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const participant=fs.readFileSync("oficina.js","utf8");
const presenter=fs.readFileSync("apresentador.js","utf8");
const migration=fs.readFileSync("supabase/migrations/20261201160000_oficina_tres_escutas.sql","utf8");
test("Oficina segue audio -> questionário -> escolha nas três rodadas",()=>{
 assert.match(participant,/stageOrder=\["colega","chatgpt","museologica"\]/);
 assert.match(participant,/renderAudio\(\)/);
 assert.match(participant,/renderSurvey\(\)/);
 assert.match(participant,/renderChoices\(\)/);
 assert.match(participant,/s\.index\+\+;renderAudio\(\)/);
 assert.match(participant,/renderFinished\(\)/);
 assert.match(participant,/workshop-live/);
 assert.match(participant,/const answers=s\.questions\.map/);
 assert.match(participant,/rpc\("workshop_submit_answers_guest"/);
 assert.match(participant,/rpc\("workshop_submit_guess_guest"/);
 assert.match(participant,/sessionStorage/);
 assert.match(participant,/workshop-consent/);
 assert.doesNotMatch(participant,/<audio[^>]*autoplay/);
});
test("Escolha de imagem ocorre só depois de questionário salvo",()=>{
 const save=participant.indexOf("async function saveSurvey(");
 const choice=participant.indexOf("function renderChoices(");
 assert.ok(save>0&&choice>save);
 assert.match(participant,/s\.answers\.set\(stage\(\)\.stage,payload\)/);
 assert.match(participant,/s\.step="choice";renderChoices\(\)/);
 assert.match(participant,/imageUrl\(w\)/);
});
test("Painel protegido compara três métodos e exporta dados",()=>{
 assert.match(presenter,/signInWithPassword/);
 assert.match(presenter,/from\("admins"\)/);
 assert.match(presenter,/ensure_museum_admin/);
 assert.match(presenter,/correct_artwork_id/);
 assert.match(presenter,/from\("workshop_stages"\)\.update/);
 assert.doesNotMatch(presenter,/workshop-audio|<audio|Enviar áudio|Transcrição/);
 assert.match(presenter,/Questionário de percepção/);
 assert.match(presenter,/Exportar respostas em CSV/);
 assert.match(presenter,/Porcentagem|identificação correta/);
});
test("Banco tem gabarito restrito, isolamento de respostas e bloqueio de reordenação",()=>{
 ["workshop_settings","workshop_stages","workshop_questions","workshop_sessions","workshop_answers","workshop_guesses"].forEach(name=>
   assert.match(migration,new RegExp("alter table public\\."+name+" enable row level security")));
 assert.match(migration,/workshop_settings_admin/);
 assert.match(migration,/workshop_answers_owner_read/);
 assert.match(migration,/workshop_guesses_admin_read/);
 assert.match(migration,/workshop_validate_answers/);
 assert.match(migration,/guard_workshop_setup/);
 assert.match(migration,/not active or audio_path is not null/);
});
test("Páginas integradas à navegação sem remover museu livre",()=>{
 assert.match(fs.readFileSync("index.html","utf8"),/src="atividade\.js"/);
 assert.match(fs.readFileSync("oficina-legado.html","utf8"),/src="oficina\.js"/);
 assert.match(fs.readFileSync("apresentador.html","utf8"),/src="apresentador\.js"/);
 assert.match(fs.readFileSync("backend.js","utf8"),/admin\|apresentador/);
 assert.match(fs.readFileSync("gallery.js","utf8"),/Participar da oficina/);
});

test("Anonimato: não coleta nome e exporta respostas sem nome ou horário individual",()=>{
 assert.equal(participant.includes("workshop-name"),false);
 assert.equal(participant.includes("display_name"),false);
 assert.equal(participant.includes("s.name"),false);
 assert.doesNotMatch(participant,/signInAnonymously|ensureUser/);
 assert.match(participant,/rpc\("workshop_start_guest"/);
 assert.match(participant,/rpc\("workshop_resume_guest"/);
 const guestSql=fs.readFileSync("supabase/migrations/20261201191500_oficina_sem_login.sql","utf8");
 assert.match(guestSql,/consent_version\)/);
 assert.match(guestSql,/grant execute on function public.workshop_start_guest\(\) to anon/);
 assert.match(guestSql,/owner_id drop not null/);
 assert.equal(presenter.includes("sess.display_name"),false);
 assert.ok(presenter.includes("anonymousLabel(sess.id)"));
 assert.equal(presenter.includes('["participante","data_hora"'),false);
 assert.match(fs.readFileSync("supabase/migrations/20261201183000_oficina_respostas_anonimas.sql","utf8"),/drop column if exists display_name/i);
});

test("Sessão técnica não permite listar respostas de terceiros ou divulgar gabarito",()=>{
 const guestSql=fs.readFileSync("supabase/migrations/20261201191500_oficina_sem_login.sql","utf8");
 assert.match(guestSql,/revoke all on function public.workshop_resume_guest\(uuid\) from public,anon,authenticated/);
 assert.match(guestSql,/where id=p_session_id and owner_id is null/);
 assert.match(guestSql,/grant select on public.workshop_stages, public.workshop_questions to anon/);
 assert.doesNotMatch(guestSql,/grant select on public.workshop_settings to anon/);
 assert.doesNotMatch(guestSql,/grant select on public.workshop_answers to anon/);
 const protectedSql=fs.readFileSync("supabase/migrations/20261201200500_oficina_rpc_seguras.sql","utf8");
 assert.match(protectedSql,/alter function public.workshop_start_guest\(\) set schema workshop_internal/);
 assert.match(protectedSql,/security invoker/);
 assert.match(protectedSql,/grant usage on schema workshop_internal to anon/);
});

test("Oficina presencial funciona sem arquivos de áudio e sem gabarito prévio",()=>{
 const liveSql=fs.readFileSync("supabase/migrations/20261201204500_oficina_presencial.sql","utf8");
 assert.match(liveSql,/drop constraint if exists workshop_stage_audio_required_when_active/);
 assert.ok(liveSql.includes("('audio','transcript','live')"));
 assert.match(liveSql,/update public.workshop_stages set active=true/);
 assert.match(participant,/workshop-live/);
 assert.ok(participant.includes('s.mediaMode="live"'));
 assert.ok(!participant.includes('s.rounds.some(x=>!x.audio_path)'));
 assert.match(presenter,/targetLocked/);
 assert.ok(participant.includes('s.mediaMode="live"'));
});

test("Apresentação neutra e escolha somente pelas imagens",()=>{
 assert.ok(participant.includes('["Primeira escuta","Segunda escuta","Terceira escuta"]'));
 assert.ok(!participant.includes("current.label"));
 assert.ok(!participant.includes("esc(w.title)"));
 assert.ok(!participant.includes("esc(w.artist"));
 assert.ok(!participant.includes("<audio "));
 assert.ok(!participant.includes("com ChatGPT"));
 assert.ok(!participant.includes("audiodescrição museológica"));
 assert.ok(participant.includes("snapshot.data.questions"));
 assert.ok(presenter.includes("questionTotals"));
});

test("Questionário definitivo: cinco questões, oito alternativas cumulativas em cada rodada",()=>{
 const sql=fs.readFileSync("supabase/migrations/20261201221000_oficina_cinco_questoes.sql","utf8");
 const rows=JSON.parse(sql.split("$questionario$")[1]);
 assert.equal(rows.length,5);
 assert.deepEqual(rows.map(q=>q.position),[1,2,3,4,5]);
 for(const q of rows){
   assert.equal(q.multiple,true);
   assert.equal(q.options.map(o=>o.code).join(""),"ABCDEFGH");
   assert.ok(q.options.every(o=>typeof o.text==="string"&&o.text.length>0&&!o.exclusive));
 }
 assert.match(sql,/update public.workshop_questions set active=false/);
 assert.doesNotMatch(sql,/delete from public.workshop_/i);
 assert.match(participant,/workshop-new-version/);
});

test("Oficina é a entrada principal, galeria secundária e títulos neutros",()=>{
 const home=fs.readFileSync("index.html","utf8"), gallery=fs.readFileSync("gallery.js","utf8");
 assert.match(home,/src="atividade\.js"/);
 assert.doesNotMatch(home,/gallery\.html|gallery\.js/);
 assert.match(fs.readFileSync("admin.html","utf8"),/href="gallery\.html"/);
 assert.doesNotMatch(gallery,/esc\(e\.(title|artist|year_label)\)/);
 assert.match(fs.readFileSync("estatisticas.html","utf8"),/src="apresentador\.js"/);
 assert.match(fs.readFileSync("backend.js","utf8"),/admin\|apresentador\|estatisticas/);
 assert.match(presenter,/comparisonHtml\(sums\)/);
 assert.match(presenter,/visibleStages=\["colega"\]/);
 assert.match(presenter,/visibleStages\.forEach/);
 assert.match(presenter,/visibleAnswers\.length/);
 assert.match(presenter,/colega:"Audiodescrição"/);
 assert.match(presenter,/Audiodescrição gerada por IA/);
 assert.match(presenter,/Sem respostas/);
});

test("Atividade por código não carrega imagem-alvo no questionário",()=>{
 const js=fs.readFileSync("atividade.js","utf8");
 assert.match(js,/rpc\("create",null,null,/);assert.match(js,/rpc\("catalogue"\)/);assert.match(js,/rpc\("join",code\)/);
 assert.match(js,/rpc\("answers",null,session,answers\)/);
 assert.match(js,/rpc\("guess",null,session/);
 assert.match(presenter,/description_codes/);assert.match(presenter,/description_responses/);
});

test("Código curto, sem reaproveitar identificadores antigos",()=>{
 const sql=fs.readFileSync("supabase/migrations/20261202224000_description_short_codes.sql","utf8");
 assert.match(sql,/generate_series\(0,25\)/);
 assert.match(sql,/pg_advisory_xact_lock/);
 assert.match(sql,/not exists \(select 1 from public.description_codes/);
 assert.match(fs.readFileSync("atividade.js","utf8"),/Ex\.: A7/);
});

test("Administração unificada: navegação local e edição do acervo/questionário",()=>{
 assert.match(presenter,/data-panel-tab="stats"/);
 assert.match(presenter,/data-panel-tab="config"/);
 assert.match(presenter,/history\.replaceState/);
 assert.match(presenter,/gallery-images"\)\.upload/);
 assert.match(presenter,/workshop_questions"\)\.insert/);
 assert.match(presenter,/active:!w\.active/);
});

test("Exclusão definitiva de perguntas com confirmação",()=>{assert.match(presenter,/data-delete-question/);assert.match(presenter,/window\.confirm\("Excluir definitivamente/);assert.match(presenter,/from\("workshop_questions"\)\.delete\(\)/);});

test("Modalidade e obra escolhida pelo descritor, filtros e exportação",()=>{const js=fs.readFileSync("atividade.js","utf8");assert.match(js,/description_type:modality,artwork_id:b.dataset.descriptorArt/);assert.match(presenter,/modalityFilter==="all"\|\|c.description_type===modalityFilter/);assert.match(presenter,/tipo_descricao/);});

test("Percurso do descritor com corredor clássico e revelação",()=>{const js=fs.readFileSync("atividade.js","utf8");assert.match(js,/walkMuseum\(\)/);assert.match(js,/chooseModality\(/);assert.match(js,/prefers-reduced-motion/);assert.match(js,/reveal\("A obra escolhida se revela"\)/);assert.ok(fs.existsSync("assets/museum-corridor.svg"));});
