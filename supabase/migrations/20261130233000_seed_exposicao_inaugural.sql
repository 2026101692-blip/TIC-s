-- Exposição de preparação acadêmica. Sem imagens, áudio ou consentimento.
-- Nunca publicar automaticamente ou registrar dados de participantes fictícios.
begin;
insert into public.exhibitions (slug,title,intro,consent_text,consent_version,status)
values (
  'exposicao-inaugural-percepcao-audiodescricao',
  'Exposição inaugural — percepção e audiodescrição',
  'Visita experimental ao Museu de Percepções: observe primeiro, escute depois e compare sua percepção.',
  '',
  'rascunho-1',
  'draft'
)
on conflict (slug) do nothing;

-- Pergunta 1: antes e depois, para comparação longitudinal pareada.
-- Pergunta 2: apenas após a audiodescrição, pois pergunta sobre "a descrição da obra".
with exhibition as (
  select id from public.exhibitions
  where slug = 'exposicao-inaugural-percepcao-audiodescricao' and status = 'draft'
), question_items(phase,position,prompt,options,multiple) as (
  values
  ('before', 1, 'O que você conseguiu imaginar melhor na obra?', '[{"code":"A","text":"A pessoa, o objeto ou a cena principal bem no centro da atenção"},{"code":"B","text":"O lugar ou o fundo onde a cena acontece"},{"code":"C","text":"As cores e o brilho (se a obra é clara, escura, colorida ou sem cor)"},{"code":"D","text":"As formas, linhas ou o jeito como a obra foi feita (pinceladas, texturas, materiais)"},{"code":"E","text":"As expressões do rosto, o olhar ou a posição do corpo de quem aparece"},{"code":"F","text":"O movimento ou a sensação de que algo está acontecendo na cena"},{"code":"G","text":"Imaginei partes soltas, mas foi difícil juntar tudo na cabeça"},{"code":"H","text":"Não consegui imaginar bem como a obra é","exclusive":true}]'::jsonb, true),
  ('after', 1, 'O que você conseguiu imaginar melhor na obra?', '[{"code":"A","text":"A pessoa, o objeto ou a cena principal bem no centro da atenção"},{"code":"B","text":"O lugar ou o fundo onde a cena acontece"},{"code":"C","text":"As cores e o brilho (se a obra é clara, escura, colorida ou sem cor)"},{"code":"D","text":"As formas, linhas ou o jeito como a obra foi feita (pinceladas, texturas, materiais)"},{"code":"E","text":"As expressões do rosto, o olhar ou a posição do corpo de quem aparece"},{"code":"F","text":"O movimento ou a sensação de que algo está acontecendo na cena"},{"code":"G","text":"Imaginei partes soltas, mas foi difícil juntar tudo na cabeça"},{"code":"H","text":"Não consegui imaginar bem como a obra é","exclusive":true}]'::jsonb, true),
  ('after', 2, 'O que mais chamou sua atenção na descrição da obra?', '[{"code":"A","text":"Um detalhe pequeno que parece ter um significado especial"},{"code":"B","text":"A diferença entre partes claras e escuras, ou entre cores fortes e suaves"},{"code":"C","text":"O jeito como as pessoas ou os objetos estão perto ou longe uns dos outros"},{"code":"D","text":"O clima do ambiente (calmo, agitado, vazio, cheio, aconchegante etc.)"},{"code":"E","text":"A postura, o gesto ou o sentimento que as figuras parecem demonstrar"}]'::jsonb, true)
)
insert into public.questions(exhibition_id,phase,position,prompt,options,multiple)
select e.id,q.phase,q.position,q.prompt,q.options,q.multiple
from exhibition e
cross join question_items q
where not exists (
  select 1 from public.questions current_q
  where current_q.exhibition_id=e.id
    and current_q.phase=q.phase
    and current_q.position=q.position
    and current_q.prompt=q.prompt
);
commit;
