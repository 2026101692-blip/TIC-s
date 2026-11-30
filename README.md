# TIC-s — Questionário de percepção de obras de arte

Protótipo de site responsivo, independente do Scriptorium, destinado à pesquisa acadêmica sobre percepção e interpretação de obras de arte.

## Funcionalidades da V1

- Identificação por nome **antes** do questionário ou participação sem informar o nome;
- código único e aleatório para cada participação;
- duas perguntas fornecidas pelo pesquisador, com seleção de múltiplas alternativas;
- alternativa H da primeira pergunta mutuamente exclusiva com as demais;
- exigência de ao menos uma alternativa por pergunta, navegação e revisão;
- exportação local das respostas em **CSV** (UTF-8, separador ponto e vírgula) ou **JSON**, com nome, identificador, datas, obra e respostas;
- estrutura de configuração separada para futuramente adicionar obras, descrições, imagens e perguntas;
- funcionamento estático em computadores e celulares, sem login e sem dependências.

## Como testar

Abra [index.html](index.html) em um navegador. Alternativamente, execute no diretório do projeto:

~~~bash
python -m http.server 8000
~~~

Acesse http://localhost:8000. Para validar a configuração, com Node.js:

~~~bash
node --check app.js
node --test tests/*.test.cjs
~~~

## Hospedagem com GitHub Pages

No repositório, após incorporar a V1 à branch main, escolha **Settings → Pages → Build and deployment → Deploy from a branch → main → /(root)**.

O endereço **esperado, após habilitar o Pages** é https://2026101692-blip.github.io/TIC-s/. A publicação não é automática enquanto o Pages não for configurado.

## Como adicionar obras e imagens

Edite apenas [config.js](config.js) para adicionar conteúdo. Cada item de artworks tem id, title, description, image, imageAlt e questions. As imagens devem ficar na pasta assets/ e ser apontadas pelo caminho relativo, por exemplo assets/obra-01.jpg. Mantenha IDs de obras e perguntas únicos.

## Privacidade e limites

**A V1 não tem banco de dados nem envia respostas para um servidor.** Os dados permanecem somente na aba do navegador até serem exportados; atualizações e fechamento da página podem apagar respostas não baixadas. Assim, para reunir respostas de várias pessoas, o pesquisador precisará solicitar seus arquivos, ou implementar posteriormente um mecanismo seguro de coleta centralizada.

Não comite arquivos CSV/JSON de participantes, nomes, respostas identificáveis ou dados pessoais em repositório público. Antes de realizar coleta real para pesquisa, definir o aviso e os documentos de participação, a base legal, a retenção e o acesso aos dados, bem como as exigências éticas institucionais pertinentes.

## Estrutura

- index.html — interface da aplicação
- styles.css — apresentação responsiva
- config.js — obras e perguntas
- app.js — identificação, questionário, revisão e exportação
- assets/ — imagens futuras
- tests/ — validação da configuração

**Estado:** V1 de demonstração, sem obras cadastradas visualmente e sem armazenamento central de respostas.