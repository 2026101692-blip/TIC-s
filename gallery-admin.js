(function(){
"use strict";
function el(ctx){return ctx.root.querySelector("#admin-tab-body");}
function html(ctx,s){el(ctx).innerHTML=s;}
function safe(ctx,x){return ctx.esc(x);}
function notify(ctx,text,bad){ctx.showNotice(text,Boolean(bad));}
function error(ctx,e){notify(ctx,ctx.api.errorMessage(e),true);}
function imageUrl(ctx,w){return w.image_path?ctx.db.storage.from("gallery-images").getPublicUrl(w.image_path).data.publicUrl:w.image_url;}
function audioUrl(ctx,w){return w.audio_path?ctx.db.storage.from("gallery-audio").getPublicUrl(w.audio_path).data.publicUrl:"";}
function pathFor(file,kind){
  const map={"image/jpeg":"jpg","image/png":"png","image/webp":"webp","audio/mpeg":"mp3","audio/mp4":"m4a","audio/ogg":"ogg","audio/wav":"wav","audio/x-wav":"wav","audio/webm":"webm"};
  const max=kind==="image"?15*1024*1024:40*1024*1024;
  if(!file||!map[file.type]||file.size>max)throw Error("Arquivo inválido ou maior que "+(max/1048576)+" MB.");
  return "gallery/"+crypto.randomUUID()+"."+map[file.type];
}
async function all(ctx,table,configure){
  const items=[];let from=0;
  while(true){
    const q=configure(ctx.db.from(table).select("*").range(from,from+499));
    const r=await q;if(r.error)throw r.error;
    items.push(...(r.data||[]));
    if(!r.data||r.data.length<500)break;from+=500;
  }
  return items;
}
function optionsText(q){return(q.options||[]).map(o=>(o.exclusive?"!":"")+o.code+"|"+o.text).join("\n");}
function parseOptions(raw){
  const lines=raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  if(lines.length<2||lines.length>12)throw Error("Cada pergunta precisa de 2 a 12 alternativas.");
  const seen=new Set();
  return lines.map(line=>{
    const match=line.match(/^(!?)([A-Z0-9]{1,3})\s*\|\s*(.+)$/i);
    if(!match)throw Error("Alternativas no formato A|Texto ou !H|Texto");
    const code=match[2].toUpperCase();
    if(seen.has(code))throw Error("Alternativa duplicada: "+code);seen.add(code);
    return {code,text:match[3].trim(),exclusive:match[1]==="!"};
  });
}
function formControls(ctx,w,q){
  const S=x=>safe(ctx,x);
  return '<section class="gallery-edit" aria-label="Perguntas cadastradas nesta imagem"><h3>Perguntas desta imagem</h3>'+
    (q.length?'<div class="gallery-questions-list">'+q.map((item,index)=>
      '<article class="gallery-question-row" aria-label="Pergunta '+(index+1)+'">'+
      '<div class="gallery-question-topline"><span class="gallery-question-number">Pergunta '+String(index+1).padStart(2,"0")+'</span>'+
      '<span class="gallery-question-status'+(item.active?'':' is-hidden')+'">'+(item.active?'Ativa':'Oculta')+'</span></div>'+
      '<p class="gallery-question-prompt">'+S(item.prompt)+'</p>'+
      '<div class="gallery-option-group"><h4>Opções de resposta</h4>'+
      '<ol class="gallery-option-list">'+(Array.isArray(item.options)?item.options:[]).map(o=>
        '<li class="gallery-option-item"><span class="gallery-option-code">'+S(o.code)+'</span>'+
        '<span class="gallery-option-text">'+S(o.text)+(o.exclusive?'<small class="gallery-exclusive-label">Opção exclusiva</small>':'')+'</span></li>'
      ).join("")+'</ol></div>'+
      '<div class="museum-actions gallery-question-actions"><button class="museum-btn secondary small" data-edit-question="'+S(item.id)+'" type="button">Editar pergunta</button>'+
      '<button class="museum-btn secondary small" data-toggle-question="'+S(item.id)+'" type="button">'+(item.active?'Ocultar pergunta':'Reativar pergunta')+'</button></div></article>'
    ).join("")+'</div>':'<p>Sem perguntas nesta imagem.</p>')+
    '<form id="gallery-question-form" class="admin-form gallery-question-form">'+
    '<h4 class="gallery-form-heading">Editar ou adicionar pergunta</h4>'+
    '<input id="gallery-question-id" type="hidden" value="">'+
    '<div class="field"><label for="gallery-question-prompt">Enunciado da pergunta</label><textarea id="gallery-question-prompt" required maxlength="1000" rows="3"></textarea></div>'+
    '<fieldset class="gallery-options-editor"><legend>Opções de resposta</legend>'+
    '<p class="field-help">Escreva uma alternativa por linha, com a letra seguida de |. Exemplo: A|A cena principal. Para uma resposta exclusiva, use ! antes da letra: !H|Não consegui imaginar.</p>'+
    '<div class="field"><label for="gallery-question-options">Alternativas (A, B, C…)</label><textarea id="gallery-question-options" required rows="8" spellcheck="true"></textarea></div></fieldset>'+
    '<div class="field check"><input type="checkbox" id="gallery-question-multiple" checked><label for="gallery-question-multiple">Permitir mais de uma alternativa</label></div>'+
    '<div class="field"><label for="gallery-question-position">Ordem da pergunta</label><input id="gallery-question-position" type="number" min="1" max="9999" value="'+(q.length+1)+'"></div>'+
    '<div class="museum-actions"><button class="museum-btn small" type="submit">Salvar pergunta</button><button class="museum-btn secondary small" id="reset-gallery-question" type="button">Nova pergunta</button></div></form></section>';
}
async function renderWorks(ctx){
  const [works,allQuestions]=await Promise.all([all(ctx,"gallery_artworks",q=>q.order("position")),all(ctx,"gallery_questions",q=>q.order("position"))]);
  const S=x=>safe(ctx,x);
  let chosen=works[0]||null;
  html(ctx,'<div class="admin-grid"><section class="admin-card"><h2>Acervo da galeria pública</h2>'+
    '<p>'+works.filter(w=>w.active).length+' obras visíveis de '+works.length+'. Se uma imagem já tiver respostas, ocultá-la preserva o histórico.</p>'+
    '<div class="field"><label for="gallery-pick">Selecione uma pintura para gerenciar</label><select id="gallery-pick">'+
    works.map(w=>'<option value="'+S(w.id)+'">'+S(w.title)+(w.active?'':' (oculta)')+'</option>').join("")+'</select></div>'+
    '<div id="gallery-editor"></div></section>'+
    '<section class="admin-card"><h2>Cadastrar nova obra</h2>'+
    '<form id="gallery-add-art" class="admin-form">'+
    '<div class="field"><label for="gallery-new-title">Título</label><input id="gallery-new-title" required maxlength="140"></div>'+
    '<div class="field"><label for="gallery-new-artist">Artista</label><input id="gallery-new-artist" maxlength="140"></div>'+
    '<div class="field"><label for="gallery-new-image">Imagem (JPG/PNG/WebP)</label><input id="gallery-new-image" type="file" required accept="image/jpeg,image/png,image/webp"></div>'+
    '<button type="submit" class="museum-btn">Cadastrar obra</button></form>'+
    '<p class="field-help">Toda nova obra começa sem perguntas e deve receber pelo menos uma antes dos visitantes responderem.</p></section></div>');
  const picker=ctx.root.querySelector("#gallery-pick");
  function showEditor(){
    chosen=works.find(w=>w.id===picker.value)||null;
    const holder=ctx.root.querySelector("#gallery-editor");
    if(!chosen){holder.textContent="Nenhuma obra selecionada.";return;}
    const qs=allQuestions.filter(q=>q.artwork_id===chosen.id);
    const img=imageUrl(ctx,chosen),audio=audioUrl(ctx,chosen);
    holder.innerHTML='<div class="gallery-manage-preview"><img src="'+S(img)+'" alt="Imagem de '+S(chosen.title)+'" loading="lazy">'+
      '<p>'+S(chosen.title)+' — '+S(chosen.artist)+'</p></div>'+
      '<form id="gallery-art-details" class="admin-form">'+
      '<div class="field"><label for="gallery-edit-title">Título</label><input id="gallery-edit-title" maxlength="140" required value="'+S(chosen.title)+'"></div>'+
      '<div class="field"><label for="gallery-edit-artist">Artista</label><input id="gallery-edit-artist" maxlength="140" value="'+S(chosen.artist)+'"></div>'+
      '<div class="field"><label for="gallery-edit-year">Ano</label><input id="gallery-edit-year" maxlength="80" value="'+S(chosen.year_label)+'"></div>'+
      '<div class="field"><label for="gallery-edit-order">Posição</label><input id="gallery-edit-order" min="1" max="9999" type="number" value="'+chosen.position+'"></div>'+
      '<div class="museum-actions"><button class="museum-btn" type="submit">Salvar dados da imagem</button>'+
      '<button class="museum-btn secondary" id="gallery-toggle" type="button">'+(chosen.active?'Ocultar do museu':'Reativar no museu')+'</button>'+
      '<button class="museum-btn danger" id="gallery-delete" type="button">Excluir permanentemente</button></div></form>'+
      '<div class="admin-divider"></div><h3>Arquivos desta imagem</h3>'+
      '<form class="admin-form" id="gallery-media-form">'+
      '<div class="field"><label for="gallery-replace-image">Substituir imagem (opcional)</label><input type="file" id="gallery-replace-image" accept="image/jpeg,image/png,image/webp"></div>'+
      '<div class="field"><label for="gallery-replace-audio">Enviar ou trocar áudio (opcional)</label><input type="file" id="gallery-replace-audio" accept="audio/mpeg,audio/mp4,audio/ogg,audio/wav,audio/x-wav,audio/webm"></div>'+
      (audio?'<audio controls preload="none" src="'+S(audio)+'" aria-label="Áudio cadastrado"></audio>':'<p>Áudio ainda não cadastrado.</p>')+
      '<div class="field"><label for="gallery-transcript">Transcrição do áudio</label><textarea id="gallery-transcript" rows="5">'+S(chosen.transcript)+'</textarea></div>'+
      '<div class="museum-actions"><button class="museum-btn" type="submit">Salvar imagens, áudio e transcrição</button>'+
      (chosen.audio_path?'<button class="museum-btn danger" id="gallery-remove-audio" type="button">Remover áudio</button>':'')+'</div></form>'+
      '<div class="admin-divider"></div>'+formControls(ctx,chosen,qs);
    holder.querySelector("#gallery-art-details").addEventListener("submit",async event=>{
      event.preventDefault();const payload={title:holder.querySelector("#gallery-edit-title").value.trim(),artist:holder.querySelector("#gallery-edit-artist").value.trim(),year_label:holder.querySelector("#gallery-edit-year").value.trim(),position:Number(holder.querySelector("#gallery-edit-order").value)};
      if(!payload.title||!Number.isInteger(payload.position)||payload.position<1){notify(ctx,"Confira o título e a ordem.",true);return;}
      const r=await ctx.db.from("gallery_artworks").update(payload).eq("id",chosen.id);
      if(r.error){error(ctx,r.error);return;}notify(ctx,"Dados atualizados.");renderWorks(ctx);
    });
    holder.querySelector("#gallery-toggle").addEventListener("click",async()=>{
      const r=await ctx.db.from("gallery_artworks").update({active:!chosen.active}).eq("id",chosen.id);
      if(r.error){error(ctx,r.error);return;}notify(ctx,chosen.active?"Obra ocultada; respostas anteriores preservadas.":"Obra reativada.");renderWorks(ctx);
    });
    holder.querySelector("#gallery-delete").addEventListener("click",async()=>{
      if(!window.confirm("Excluir esta obra permanentemente? Se houver respostas vinculadas, a exclusão será bloqueada. Para preservar dados, use Ocultar."))return;
      const related=await ctx.db.from("gallery_answers").select("id",{count:"exact",head:true}).eq("artwork_id",chosen.id);
      if(related.error){error(ctx,related.error);return;}
      if(related.count>0){notify(ctx,"Esta obra já possui respostas. Oculte-a para preservar os registros.",true);return;}
      const q=await ctx.db.from("gallery_questions").delete().eq("artwork_id",chosen.id);
      if(q.error){error(ctx,q.error);return;}
      const r=await ctx.db.from("gallery_artworks").delete().eq("id",chosen.id);
      if(r.error){notify(ctx,"Não foi possível excluir: a obra pode ter respostas registradas. Use Ocultar.",true);return;}
      if(chosen.image_path)await ctx.db.storage.from("gallery-images").remove([chosen.image_path]);
      if(chosen.audio_path)await ctx.db.storage.from("gallery-audio").remove([chosen.audio_path]);
      notify(ctx,"Obra removida da galeria.");renderWorks(ctx);
    });
    holder.querySelector("#gallery-media-form").addEventListener("submit",async event=>{
      event.preventDefault();const btn=event.target.querySelector('button[type="submit"]');btn.disabled=true;
      const uploaded=[];const payload={transcript:holder.querySelector("#gallery-transcript").value.trim()};
      try{
        const image=holder.querySelector("#gallery-replace-image").files[0],audio=holder.querySelector("#gallery-replace-audio").files[0];
        for(const [file,kind,bucket,key] of [[image,"image","gallery-images","image_path"],[audio,"audio","gallery-audio","audio_path"]]){
          if(!file)continue;
          const path=pathFor(file,kind),res=await ctx.db.storage.from(bucket).upload(path,file,{upsert:false,contentType:file.type});
          if(res.error)throw res.error;uploaded.push({bucket,path});payload[key]=path;
        }
        const updated=await ctx.db.from("gallery_artworks").update(payload).eq("id",chosen.id);
        if(updated.error)throw updated.error;
        for(const item of uploaded){const previous=item.bucket==="gallery-images"?chosen.image_path:chosen.audio_path;if(previous)await ctx.db.storage.from(item.bucket).remove([previous]);}
        notify(ctx,"Mídias e transcrição salvas.");renderWorks(ctx);
      }catch(e){await Promise.all(uploaded.map(item=>ctx.db.storage.from(item.bucket).remove([item.path])));error(ctx,e);btn.disabled=false;}
    });
    const removeAudio=holder.querySelector("#gallery-remove-audio");
    if(removeAudio)removeAudio.addEventListener("click",async()=>{
      if(!window.confirm("Remover o áudio desta obra?"))return;
      const r=await ctx.db.from("gallery_artworks").update({audio_path:null,transcript:""}).eq("id",chosen.id);
      if(r.error){error(ctx,r.error);return;}
      await ctx.db.storage.from("gallery-audio").remove([chosen.audio_path]);notify(ctx,"Áudio removido.");renderWorks(ctx);
    });
    holder.querySelectorAll("[data-edit-question]").forEach(b=>b.addEventListener("click",()=>{
      const q=qs.find(q=>q.id===b.dataset.editQuestion);
      if(!q)return;
      holder.querySelector("#gallery-question-id").value=q.id;
      holder.querySelector("#gallery-question-prompt").value=q.prompt;
      holder.querySelector("#gallery-question-options").value=optionsText(q);
      holder.querySelector("#gallery-question-multiple").checked=q.multiple;
      holder.querySelector("#gallery-question-position").value=q.position;
      holder.querySelector("#gallery-question-form").scrollIntoView({behavior:"smooth",block:"center"});
    }));
    holder.querySelectorAll("[data-toggle-question]").forEach(b=>b.addEventListener("click",async()=>{
      const q=qs.find(q=>q.id===b.dataset.toggleQuestion);if(!q)return;
      const r=await ctx.db.from("gallery_questions").update({active:!q.active}).eq("id",q.id);
      if(r.error){error(ctx,r.error);return;}notify(ctx,"Visibilidade da pergunta alterada.");renderWorks(ctx);
    }));
    holder.querySelector("#reset-gallery-question").addEventListener("click",()=>{
      holder.querySelector("#gallery-question-form").reset();holder.querySelector("#gallery-question-id").value="";
    });
    holder.querySelector("#gallery-question-form").addEventListener("submit",async event=>{
      event.preventDefault();
      try{
        const id=holder.querySelector("#gallery-question-id").value;
        const payload={artwork_id:chosen.id,prompt:holder.querySelector("#gallery-question-prompt").value.trim(),
          options:parseOptions(holder.querySelector("#gallery-question-options").value),
          multiple:holder.querySelector("#gallery-question-multiple").checked,
          position:Number(holder.querySelector("#gallery-question-position").value)};
        if(!payload.prompt||!Number.isInteger(payload.position)||payload.position<1)throw Error("Enunciado e posição são obrigatórios.");
        const query=id?ctx.db.from("gallery_questions").update(payload).eq("id",id):ctx.db.from("gallery_questions").insert(payload);
        const r=await query;if(r.error)throw r.error;
        notify(ctx,"Pergunta salva. Respostas anteriores conservam o enunciado original.");renderWorks(ctx);
      }catch(e){error(ctx,e);}
    });
  }
  picker.addEventListener("change",showEditor);showEditor();
  ctx.root.querySelector("#gallery-add-art").addEventListener("submit",async event=>{
    event.preventDefault();const btn=event.target.querySelector('button[type="submit"]');btn.disabled=true;
    const file=ctx.root.querySelector("#gallery-new-image").files[0];let path="";
    try{
      path=pathFor(file,"image");
      const up=await ctx.db.storage.from("gallery-images").upload(path,file,{contentType:file.type,upsert:false});
      if(up.error)throw up.error;
      const title=ctx.root.querySelector("#gallery-new-title").value.trim();
      const artist=ctx.root.querySelector("#gallery-new-artist").value.trim();
      const id="obra-"+crypto.randomUUID().slice(0,16);
      const r=await ctx.db.from("gallery_artworks").insert({id,title,artist,year_label:"",image_url:ctx.db.storage.from("gallery-images").getPublicUrl(path).data.publicUrl,image_path:path,position:Math.max(0,...works.map(w=>w.position))+1,active:false});
      if(r.error)throw r.error;notify(ctx,"Nova obra cadastrada oculta. Adicione perguntas e depois reative.");renderWorks(ctx);
    }catch(e){if(path)await ctx.db.storage.from("gallery-images").remove([path]);error(ctx,e);btn.disabled=false;}
  });
}
function exportCSV(rows,filename){
  const escapeCSV=x=>{let s=String(x??"");if(/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
  const data="\uFEFF"+rows.map(r=>r.map(escapeCSV).join(";")).join("\r\n");
  const u=URL.createObjectURL(new Blob([data],{type:"text/csv;charset=utf-8"}));
  const a=document.createElement("a");a.href=u;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),2000);
}
async function renderResults(ctx){
  const [works,questions,visits,answers]=await Promise.all([
    all(ctx,"gallery_artworks",q=>q.order("position")),
    all(ctx,"gallery_questions",q=>q.order("position")),
    all(ctx,"gallery_visits",q=>q.order("created_at",{ascending:false})),
    all(ctx,"gallery_answers",q=>q.order("created_at",{ascending:false}))
  ]);
  const S=x=>safe(ctx,x),byArt=new Map(works.map(w=>[w.id,w])),byVisit=new Map(visits.map(v=>[v.id,v]));
  const countAnswered=new Set(answers.map(a=>a.visit_id)).size;
  html(ctx,'<div class="admin-grid"><div class="admin-card full-span"><h2>Respostas registradas na galeria</h2>'+
    '<p><strong>'+visits.length+'</strong> visitas consentidas · <strong>'+countAnswered+'</strong> participantes responderam · <strong>'+answers.length+'</strong> respostas por pergunta.</p>'+
    '<div class="field"><label for="gallery-results-filter">Filtrar por imagem</label><select id="gallery-results-filter"><option value="">Todas as obras</option>'+
    works.map(w=>'<option value="'+S(w.id)+'">'+S(w.title)+'</option>').join("")+'</select></div>'+
    '<div class="museum-actions"><button class="museum-btn secondary" id="gallery-results-export" type="button">Exportar CSV com nomes (restrito)</button></div>'+
    '<p class="field-help">Nomes e respostas são dados pessoais. Restrinja o compartilhamento dos arquivos exportados.</p>'+
    '<div id="gallery-results-output"></div></div></div>');
  const filter=ctx.root.querySelector("#gallery-results-filter");
  function draw(){
    const list=answers.filter(a=>!filter.value||a.artwork_id===filter.value);
    const table=list.map(a=>{
      const v=byVisit.get(a.visit_id)||{},w=byArt.get(a.artwork_id)||{};
      const question=a.question_snapshot||{};
      const options=new Map((question.options||[]).map(o=>[o.code,o.text]));
      const selection=(a.selections||[]).map(code=>code+") "+(options.get(code)||"")).join(" · ");
      return '<tr><td>'+S(w.title||a.artwork_id)+'</td><td>'+S(v.display_name||"Sem nome informado")+'</td>'+
        '<td>'+S(question.prompt||"Pergunta original indisponível")+'</td><td>'+S(selection)+'</td>'+
        '<td>'+S(new Date(a.created_at).toLocaleString("pt-BR"))+'</td></tr>';
    }).join("");
    const groups=new Map();list.forEach(a=>{const key=a.artwork_id;groups.set(key,(groups.get(key)||0)+1);});
    const visitsHtml=visits.filter(v=>!filter.value||list.some(a=>a.visit_id===v.id)).map(v=>
      '<tr><td>'+S(v.display_name||"Sem nome informado")+'</td><td>'+S(new Date(v.created_at).toLocaleString("pt-BR"))+'</td>'+
      '<td>'+answers.filter(a=>a.visit_id===v.id).length+'</td><td><button class="museum-btn danger small" data-delete-gallery-visit="'+S(v.id)+'" type="button">Excluir participação</button></td></tr>').join("");
    ctx.root.querySelector("#gallery-results-output").innerHTML=
      '<h3>Resultados por obra</h3><p>'+Array.from(groups).map(([id,count])=>S(byArt.get(id)?.title||id)+": <strong>"+count+"</strong> resposta(s)").join(" · ")+'</p>'+
      '<h3>Quem respondeu e o que marcou</h3>'+
      (table?'<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Imagem</th><th>Participante</th><th>Pergunta</th><th>Resposta</th><th>Data</th></tr></thead><tbody>'+table+'</tbody></table></div>':'<p class="admin-empty">Ainda não existem respostas para esta seleção.</p>')+
      '<h3>Participações registradas</h3>'+
      (visitsHtml?'<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Participante</th><th>Data</th><th>Respostas</th><th>Exclusão</th></tr></thead><tbody>'+visitsHtml+'</tbody></table></div>':'<p>Não há participações.</p>');
    ctx.root.querySelectorAll("[data-delete-gallery-visit]").forEach(button=>button.addEventListener("click",async()=>{
      if(!window.confirm("Excluir definitivamente esta participação e TODAS as respostas vinculadas?"))return;
      button.disabled=true;
      const r=await ctx.db.from("gallery_visits").delete().eq("id",button.dataset.deleteGalleryVisit);
      if(r.error){error(ctx,r.error);button.disabled=false;return;}
      notify(ctx,"Participação e respostas apagadas.");renderResults(ctx);
    }));
  }
  filter.addEventListener("change",draw);draw();
  ctx.root.querySelector("#gallery-results-export").addEventListener("click",()=>{
    const rows=[["obra_id","obra","nome_participante","pergunta","codigos","respostas","respondido_em","visita_id"]];
    answers.filter(a=>!filter.value||a.artwork_id===filter.value).forEach(a=>{
      const v=byVisit.get(a.visit_id)||{},w=byArt.get(a.artwork_id)||{},q=a.question_snapshot||{};
      const options=new Map((q.options||[]).map(o=>[o.code,o.text]));
      rows.push([a.artwork_id,w.title||"",v.display_name||"",q.prompt||"",(a.selections||[]).join("|"),(a.selections||[]).map(c=>options.get(c)||c).join(" | "),a.created_at,a.visit_id]);
    });
    exportCSV(rows,"tics-galeria-respostas.csv");
  });
}
window.TICS_GALLERY_ADMIN={renderWorks,renderResults,parseOptions};
}());
