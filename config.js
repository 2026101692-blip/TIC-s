/* Edite este arquivo para incluir as obras e as perguntas. */
window.TICS_QUIZ_CONFIG = {
  title: "Percepção de obras de arte",
  version: "1.0-prototipo",
  artworks: [{
    id: "obra-01",
    title: "Obra 01",
    description: "",
    image: "",
    imageAlt: "",
    questions: [{
      id: "q1",
      title: "O que você conseguiu imaginar melhor na obra?",
      instruction: "Marque uma ou mais opções",
      options: [
        {code:"A",text:"A pessoa, o objeto ou a cena principal bem no centro da atenção"},
        {code:"B",text:"O lugar ou o fundo onde a cena acontece"},
        {code:"C",text:"As cores e o brilho (se a obra é clara, escura, colorida ou sem cor)"},
        {code:"D",text:"As formas, linhas ou o jeito como a obra foi feita (pinceladas, texturas, materiais)"},
        {code:"E",text:"As expressões do rosto, o olhar ou a posição do corpo de quem aparece"},
        {code:"F",text:"O movimento ou a sensação de que algo está acontecendo na cena"},
        {code:"G",text:"Imaginei partes soltas, mas foi difícil juntar tudo na cabeça"},
        {code:"H",text:"Não consegui imaginar bem como a obra é",exclusive:true}
      ]
    },{
      id:"q2",
      title:"O que mais chamou sua atenção na descrição da obra?",
      instruction:"Marque uma ou mais opções",
      options:[
        {code:"A",text:"Um detalhe pequeno que parece ter um significado especial"},
        {code:"B",text:"A diferença entre partes claras e escuras, ou entre cores fortes e suaves"},
        {code:"C",text:"O jeito como as pessoas ou os objetos estão perto ou longe uns dos outros"},
        {code:"D",text:"O clima do ambiente (calmo, agitado, vazio, cheio, aconchegante etc.)"},
        {code:"E",text:"A postura, o gesto ou o sentimento que as figuras parecem demonstrar"}
      ]
    }]
  }]
};