-- Questionário definitivo fornecido pelo organizador: cinco questões, oito opções cada.
-- Versões anteriores permanecem consultáveis; sessões já iniciadas conservam seu snapshot.
-- Todas as alternativas são cumulativas. Nenhuma é exclusiva.
alter table public.workshop_questions disable trigger workshop_questions_guard;
update public.workshop_questions set active=false where active;
insert into public.workshop_questions(prompt,position,multiple,options,active)
select q.prompt,q.position,q.multiple,q.options,true
from jsonb_to_recordset($questionario$[
  {
    "prompt": "O que você conseguiu imaginar melhor na obra?",
    "position": 1,
    "multiple": true,
    "options": [
      {
        "code": "A",
        "text": "A pessoa, o objeto ou a cena principal bem no centro da atenção"
      },
      {
        "code": "B",
        "text": "O lugar ou o fundo onde a cena acontece"
      },
      {
        "code": "C",
        "text": "As cores e o brilho (se a obra é clara, escura, colorida ou sem cor)"
      },
      {
        "code": "D",
        "text": "As formas, linhas ou o jeito como a obra foi feita (pinceladas, texturas, materiais)"
      },
      {
        "code": "E",
        "text": "As expressões do rosto, o olhar ou a posição do corpo de quem aparece"
      },
      {
        "code": "F",
        "text": "O movimento ou a sensação de que algo está acontecendo na cena"
      },
      {
        "code": "G",
        "text": "Imaginei partes soltas, mas foi difícil juntar tudo na cabeça"
      },
      {
        "code": "H",
        "text": "Não consegui imaginar bem como a obra é"
      }
    ]
  },
  {
    "prompt": "O que mais chamou sua atenção na descrição da obra?",
    "position": 2,
    "multiple": true,
    "options": [
      {
        "code": "A",
        "text": "Um detalhe pequeno que parece ter um significado especial"
      },
      {
        "code": "B",
        "text": "A diferença entre partes claras e escuras, ou entre cores fortes e suaves"
      },
      {
        "code": "C",
        "text": "O jeito como as pessoas ou os objetos estão perto ou longe uns dos outros"
      },
      {
        "code": "D",
        "text": "O clima do ambiente (calmo, agitado, vazio, cheio, aconchegante etc.)"
      },
      {
        "code": "E",
        "text": "A postura, o gesto ou o sentimento que as figuras parecem demonstrar"
      },
      {
        "code": "F",
        "text": "O tamanho, o formato ou o tipo de material da obra"
      },
      {
        "code": "G",
        "text": "Tudo parecia ter a mesma importância, nada se destacou mais"
      },
      {
        "code": "H",
        "text": "Nada me chamou muito a atenção"
      }
    ]
  },
  {
    "prompt": "Na sua opinião, qual é a ideia principal dessa obra?",
    "position": 3,
    "multiple": true,
    "options": [
      {
        "code": "A",
        "text": "Mostrar um sentimento humano, como tristeza, alegria, medo ou carinho"
      },
      {
        "code": "B",
        "text": "Mostrar uma cena do dia a dia ou uma paisagem"
      },
      {
        "code": "C",
        "text": "Contar uma história ou mostrar um encontro entre pessoas ou elementos"
      },
      {
        "code": "D",
        "text": "Fazer pensar sobre a sociedade, a história ou alguma injustiça"
      },
      {
        "code": "E",
        "text": "Brincar com cores, formas e luz, sem precisar contar uma história"
      },
      {
        "code": "F",
        "text": "Criar uma cena parecida com um sonho, cheia de mistério ou símbolos"
      },
      {
        "code": "G",
        "text": "Parece uma obra feita mais para ser bonita ou observada com calma"
      },
      {
        "code": "H",
        "text": "Não deu para saber qual é a ideia principal só pela audiodescrição"
      }
    ]
  },
  {
    "prompt": "Que sentimentos ou sensações essa obra despertou em você?",
    "position": 4,
    "multiple": true,
    "options": [
      {
        "code": "A",
        "text": "Calma, paz ou vontade de ficar observando em silêncio"
      },
      {
        "code": "B",
        "text": "Tristeza, saudade ou emoção"
      },
      {
        "code": "C",
        "text": "Preocupação, aperto no peito ou tensão"
      },
      {
        "code": "D",
        "text": "Admiração, encantamento ou alegria"
      },
      {
        "code": "E",
        "text": "Curiosidade ou vontade de saber mais sobre a obra"
      },
      {
        "code": "F",
        "text": "Estranhamento, incômodo ou surpresa"
      },
      {
        "code": "G",
        "text": "Não senti nada em especial, fiquei neutro(a)"
      },
      {
        "code": "H",
        "text": "Senti coisas misturadas ao mesmo tempo (por exemplo, beleza e tristeza juntas)"
      }
    ]
  },
  {
    "prompt": "Como foi para você ouvir essa audiodescrição?",
    "position": 5,
    "multiple": true,
    "options": [
      {
        "code": "A",
        "text": "Deu para imaginar a obra com facilidade"
      },
      {
        "code": "B",
        "text": "Ajudou a perceber detalhes que eu talvez não notasse sozinho(a)"
      },
      {
        "code": "C",
        "text": "A narração deixou espaço para eu sentir do meu próprio jeito"
      },
      {
        "code": "D",
        "text": "Achei interessante, mas me fez pensar mais do que sentir"
      },
      {
        "code": "E",
        "text": "Achei que a narração já dizia o que eu deveria sentir ou pensar"
      },
      {
        "code": "F",
        "text": "Tinha informação demais e ficou cansativo acompanhar"
      },
      {
        "code": "G",
        "text": "Faltaram detalhes para eu me conectar melhor com a obra"
      },
      {
        "code": "H",
        "text": "Foi fácil de entender, mas não me emocionou"
      }
    ]
  }
]$questionario$::jsonb)
as q(prompt text,position integer,multiple boolean,options jsonb)
order by q.position;
alter table public.workshop_questions enable trigger workshop_questions_guard;
