# Implantação para coleta oficial — Museu de Percepções (TIC-s)

## 1. Antes de abrir ao público

Esta implantação é distinta do Scriptorium e não deve compartilhar banco, chaves, usuários ou dados de outra pesquisa. **Ainda não há banco provisionado automaticamente**. A criação de um projeto pode gerar custos de infraestrutura; escolha um projeto/organização apropriado e confira o valor antes de prosseguir.

Documente previamente: objetivo da pesquisa, público, responsável, contato, dados coletados, fundamento e consentimento, período de guarda, mecanismos de retirada e eliminação, riscos e cuidados com acessibilidade. Valide as exigências éticas institucionais (CEP/TCLE quando aplicáveis) e a LGPD. Nome é opcional; os identificadores técnicos são necessários para salvar e retomar a visita. Não coloque dados de participantes em código, screenshots públicos ou issues.

## 2. Criar backend

1. Crie um projeto **Supabase dedicado** à pesquisa e selecione a região apropriada (por exemplo, São Paulo se disponível). Guarde a senha do banco em um gerenciador seguro.
2. No painel **Authentication → Providers**, habilite **Anonymous Sign-Ins** para que visitantes respondam sem criar senha. Configure os controles antiautomação/rate-limit e verifique o comportamento de cookies/sessões. Não habilite uma página de cadastro de ADM para visitantes.
3. No **SQL Editor**, execute integralmente `supabase/migrations/20261130213000_museu_percepcoes.sql`. A migração cria 7 tabelas com políticas RLS, regras para respostas imutáveis e dois buckets (`museum-images` público e `museum-audio` privado).
4. No dashboard Authentication, crie ou convide o **primeiro usuário administrativo**, com e-mail próprio. Defina uma senha forte e, quando disponível, MFA. **Nunca inclua senha em GitHub**.
5. No SQL Editor, conceda o perfil administrativo ao usuário já criado, substituindo somente o e-mail neste comando:

```sql
insert into public.admins (user_id)
select id from auth.users where email = 'SEU-EMAIL@INSTITUICAO.BR'
on conflict (user_id) do nothing;
```

O comando deve produzir um usuário. Se não criar nenhum, confirme que o e-mail foi cadastrado antes. Não conceda permissão de escrita pública à tabela `admins`.

## 3. Configurar a conexão pública

No dashboard, copie **Project URL** e **Publishable key** (ou a chave pública `anon` legada) e altere `public-config.js` pelo GitHub:

```js
window.TICS_BACKEND = {
  url: "https://SEU-PROJETO.supabase.co",
  publishableKey: "sb_publishable_..."
};
```

As chaves **publishable** são feitas para o cliente. **Nunca** coloque `service_role`, secret keys, JWT admin, senhas pessoais ou tokens Lovable no HTML/JS público.

O frontend inclui `@supabase/supabase-js` fixado na versão **2.119.2**, carregado por CDN. Para uso institucional em produção, verifique disponibilidade, política de dependências e CSP. A publicação exige rede para acessar o backend.

## 4. Preparar a exposição

1. Acesse `/admin.html`, faça login com a conta autorizada.
2. Crie uma exposição. Preencha a apresentação e o aviso de consentimento com os dados reais da pesquisa; salve.
3. Em **Obras e áudios**, envie imagens e audiodescrições. Cadastre transcrições acessíveis quando disponíveis. Confira o player de cada obra.
4. Em **Perguntas**, importe as duas perguntas originais do protótipo nos momentos *antes* e *depois*. Pode substituí-las por roteiro validado no projeto de pesquisa; manter itens e alternativas equivalentes facilita comparação quantitativa.
5. Clique em **Publicar exposição**. O servidor só permite publicar com consentimento de pelo menos 80 caracteres, obras com áudio e perguntas nos dois momentos. O projeto fica **imutável depois da primeira participação**; para revisões, crie outra exposição/versionamento.
6. Teste em um dispositivo real, com navegador normal e aba privativa, antes de divulgar o endereço.

## 5. Testes de aceitação obrigatórios

- [ ] Visitante sem conta administrativa abre exposição publicada e concorda com consentimento.
- [ ] Primeira resposta é efetivamente criada em `responses` com `phase='before'`.
- [ ] Usuário **não** consegue consultar URL/transcrição do áudio antes da primeira resposta, inclusive com chamadas diretas à API (RLS).
- [ ] A audiodescrição não começa automaticamente; terminou de tocar **ou** a transcrição foi aberta e a etapa posterior é liberada.
- [ ] A resposta posterior é salva com `phase='after'`, `media_mode` e código da sessão.
- [ ] Ao responder, a animação simula caminhada e cortinas se abrindo para a próxima obra; `prefers-reduced-motion` permite navegação sem movimento.
- [ ] Recarregar a página no meio da visita retoma a sessão sem apagar respostas gravadas.
- [ ] Participante consegue retirar a própria participação e excluir as respostas em cascata, inclusive depois da conclusão.\n- [ ] Administrador consegue excluir uma sessão do painel, após confirmação explícita.\n- [ ] Participante não consegue ler respostas ou nomes de outros participantes.
- [ ] Conta autenticada não autorizada não consegue acessar, gravar ou excluir dados administrativos.
- [ ] Painel ADM exibe as duas etapas e exporta arquivos corretos; CSV escapa fórmulas.
- [ ] Imagens e áudio funcionam em celular, teclado, leitor de tela e conexões mais lentas.
- [ ] São definidos backup, tempo de retenção, exclusão e canal de contato para titulares.

O player e os controles são client-side; as políticas no banco impedem a exposição antecipada do arquivo privado em uso normal. Para ensaios que exijam **garantia forte de escuta integral**, complemente com metodologia supervisionada; não é possível comprovar audição humana somente por evento de navegador.

## 6. Publicar sem tokens Lovable

O código está no GitHub `2026101692-blip/TIC-s`. A publicação pode ser feita pelo host de arquivos estáticos de sua preferência usando a branch `main`. Se o projeto estiver importado no Lovable, confirme pelo painel que ele recebe os commits da `main`; **não** use seus tokens/API para editar, implantar ou sincronizar.

**Não declare a coleta oficial ativa até verificar banco, conta ADM e gravações reais.**

## 7. Operação responsável

Exporte os dados periodicamente para armazenamento institucional restrito; **não** comite CSV/JSON de participantes. Defina tempo de retenção e backups. O participante possui exclusão da própria sessão; o ADM pode excluir o registro correspondente e suas respostas no painel. Registros técnicos no serviço de autenticação e logs podem exigir políticas adicionais de expurgo e retenção. Garanta que o consentimento identifica explicitamente a instituição responsável e o pesquisador, e evite presumir que a simples disponibilização pública do site equivale à aprovação ética da pesquisa.
