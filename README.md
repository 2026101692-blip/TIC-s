# Museu de Percepções — TIC-s

Plataforma de pesquisa acadêmica sobre percepção de obras de arte **antes e depois da audiodescrição**, em uma experiência de **museu virtual**. Projeto independente do Scriptorium.

## Visita demonstrativa para testes de usabilidade

Acesse **`demo.html`** a partir da página inicial (`index.html`). O percurso mostra duas obras de domínio público reproduzidas a partir do Wikimedia Commons, com as perguntas originais antes e depois da audiodescrição, duas salas e animações de caminhada/cortinas.

A narração do modo de testes usa a síntese de voz do navegador (`speechSynthesis`): o participante clica em **Reproduzir audiodescrição**, pode parar a voz e também abrir a transcrição. A qualidade e a disponibilidade de vozes em português dependem do dispositivo. É uma **narração demonstrativa**, não a gravação final da pesquisa.

**Sem coleta de dados:** a demonstração não inicializa Supabase, não requer login, não envia nomes ou respostas e mantém escolhas somente na memória da aba enquanto a página estiver aberta. Recarregar descarta tudo. Não use as respostas de demonstração para pesquisa acadêmica.

**Publicação:** o workflow `.github/workflows/publicar-museu.yml` foi preparado para instalar o site no GitHub Pages a partir da branch `main`, executando testes antes da publicação. Só informe o endereço como ativo depois de confirmar uma execução bem-sucedida do workflow e a página carregada.

**Fontes das obras demonstrativas:**
- Vincent van Gogh, *A Noite Estrelada* — [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:VanGogh-starry_night.jpg), domínio público.
- Katsushika Hokusai, *A Grande Onda de Kanagawa* — [Wikimedia Commons / Metropolitan Museum of Art](https://commons.wikimedia.org/wiki/File:%E3%80%8C%E5%AF%8C%E5%B6%BD%E4%B8%89%E5%8D%81%E5%85%AD%E6%99%AF_%E7%A5%9E%E5%A5%88%E5%B7%9D%E6%B2%96%E6%B5%AA%E8%A3%8F%E3%80%8D-Under_the_Wave_off_Kanagawa_(Kanagawa_oki_nami_ura),_or_The_Great_Wave,_from_the_series_Thirty-six_Views_of_Mount_Fuji_(Fugaku_sanj%C5%ABrokkei)_MET_DP141042.jpg), domínio público.

## Publicação para testes com escolha livre de obras

A página inicial `index.html` apresenta uma galeria museológica de **28 obras** da [pasta do Drive informada para o projeto](https://drive.google.com/drive/folders/1LuPIP5W_nYFozV0JGOLDbizyUImx1RIz). Cada visitante pode informar seu nome opcionalmente antes de entrar na exposição (ou diretamente no formulário da obra), escolhe livremente uma pintura, atravessa o corredor animado com cortinas vermelhas, visualiza a imagem preservando sua proporção e responde às perguntas abaixo. O nome é mantido apenas na memória desta aba durante a visita de usabilidade, sem persistência ou transmissão ao banco. O botão lateral de áudio fica **desabilitado** enquanto não houver uma audiodescrição cadastrada.

**Estado real do acervo:** as **28 imagens** agora são servidas a partir de arquivos locais versionados em `assets/obras/`, sem depender de login no Google Drive. As obras **07** e **23** foram acrescentadas em versões JPEG adequadas à web (lado maior de 1800 px); os respectivos originais de alta resolução permanecem na pasta original do Drive. Validar a reprodução das 28 obras e as autorizações de uso antes da coleta oficial.

**Separação rigorosa:** `index.html` é uma visita de usabilidade sem gravação de respostas no Supabase. A aplicação da pesquisa com consentimento, anonimato técnico e armazenamento separado continua em `pesquisa.html` e requer autorização administrativa, materiais completos e testes.

A publicação da versão de testes em Vercel é independente da publicação Github Pages, que segue bloqueada por permissão para criação do Pages. Para sincronização GitHub → Vercel, a integração GitHub da equipe precisa ter acesso ao repositório `2026101692-blip/TIC-s`. A simples implantação manual não configura sincronização automática.

## Experiência do participante

1. Seleciona uma exposição publicada, informa seu nome opcionalmente e registra consentimento.
2. Entra em uma sala com a imagem em moldura e responde às perguntas **sem acesso prévio ao áudio**.
3. A primeira resposta é registrada no banco de dados, sem opção de alteração posterior.
4. O participante ouve a audiodescrição (sem reprodução automática); pode usar a transcrição como alternativa acessível.
5. Responde novamente, observando a mesma imagem. A etapa é salva com indicação de escuta do áudio ou leitura da transcrição.
6. O museu simula uma caminhada por um corredor e a abertura de cortinas para revelar a próxima obra. O percurso funciona em celular e possui alternativa sem animações quando o usuário pede movimento reduzido.
7. A visita termina com um comprovante de identificação da participação. A pessoa pode **retirar sua participação e excluir as respostas** durante a visita ou na tela de conclusão.

## Administração

Acesso em [admin.html](admin.html) por e-mail e senha com **perfil ADM autorizado no banco** — não há senha padrão, painel secreto, cadastro de ADM pela interface ou privilégio atribuído pelo navegador.

- Criar exposições em rascunho, publicar quando completas e encerrar a coleta definitivamente sem excluir os dados históricos;
- subir imagens JPG/PNG/WebP e audiodescrições MP3/M4A/OGG/WAV/WebM;
- associar transcrição textual a cada áudio e testar a reprodução no painel;
- cadastrar, editar, excluir e ordenar perguntas para os momentos **antes** e **depois**;
- importar as perguntas originais do protótipo para os dois momentos;
- ver contagem de participantes, avaliações, modos de escuta e alternativas por etapa;
- comparar escolhas pareadas do mesmo participante na mesma obra antes e depois, sem interpretar mudança como melhora;
- exportar dados identificáveis em CSV/JSON **somente com permissão ADM** e relatório pareado pseudonimizado sem nomes, além de excluir participações e respectivas respostas quando necessário.

A exposição inaugural já foi criada no banco, **em rascunho**, com uma pergunta antes e duas perguntas depois da audiodescrição. Ainda não contém obras, áudio ou consentimento definitivo e não recebe inscrições. O questionário original permanece disponível no arquivo [config.js](config.js) para importação no painel. As telas do protótipo foram substituídas pela experiência do museu.

## Arquitetura e proteção dos dados

- **Frontend** estático em HTML/CSS/JavaScript, hospedável por GitHub Pages, Lovable sincronizado com GitHub ou outro host HTTPS.
- **Backend provisionado (projeto exclusivo, região São Paulo):** Supabase Auth (login administrativo e identidades anônimas dos participantes), PostgreSQL (respostas persistentes) e Storage (imagens públicas e áudios privados).
- **Segurança:** políticas RLS para todas as tabelas, lista explícita de administradores, respostas sem edição, mídia privada liberada somente após a primeira avaliação, bloqueio de alterações após início da coleta.
- **Privacidade:** nome opcional; consentimento obrigatório; exportações disponíveis somente ao administrador. O pesquisador deve completar os avisos de privacidade, definir retenção e avaliar os procedimentos éticos institucionais antes da coleta.

**A aplicação não tem modo falso de coleta.** O backend está conectado; se houver falha de autenticação ou nenhuma exposição publicada, o site não simula gravações nem coleta respostas.

## Estado de ativação

O projeto Supabase dedicado **tics-museu-percepcoes** foi provisionado na região **sa-east-1** em 30/11/2026. A migração inicial foi aplicada e as sete tabelas com RLS e buckets foram conferidos. O frontend está conectado com **chave pública**. **Ainda é necessário habilitar Anonymous Sign-Ins, criar e autorizar a conta ADM, cadastrar obras/áudios, validar testes ponta a ponta e publicar exposição antes de iniciar coleta real.**

Siga o [guia de implantação](docs/implantacao.md) para configurar o backend, criar o administrador, testar o fluxo e publicar a coleta. Nenhuma senha ou chave secreta deve ser gravada no GitHub.

## Execução e testes

Abra `index.html` e `admin.html` via um servidor local (requer HTTPS ou localhost e conexão com o backend):

```bash
python -m http.server 8000
```

Execute as verificações estáticas com Node.js 22+:

```bash
node --check app.js
node --check admin.js
node --check backend.js
node --check config.js
node --check public-config.js
node --test tests/*.test.cjs
```

O fluxo real de gravação, autenticação e upload precisa de **testes de integração contra um projeto Supabase configurado**. As verificações estáticas não substituem isso.

## Política de atualização

**Todas as mudanças no código são realizadas exclusivamente via GitHub.** Não use tokens, créditos ou ferramentas de edição do Lovable. Eventual sincronização GitHub → Lovable depende de configuração externa que deve ser validada separadamente. As credenciais de infraestrutura pertencem ao serviço de backend e nunca ao repositório.
