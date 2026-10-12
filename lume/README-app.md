# Lume — app (fatia vertical)

Este guia é para você, dono do Lume. Siga na ordem. Nada aqui exige
programar; exige criar contas e copiar valores.

**Antes de convidar qualquer pessoa real: abra a pessoa jurídica.** O app
guarda dado sensível (gênero, interesse, fotos, conversas).

## 1. Criar o projeto no Supabase

1. Crie uma conta em supabase.com e um projeto gratuito. Região: São Paulo
   (`sa-east-1`), se disponível.
2. No projeto, abra **SQL Editor** e rode, um de cada vez e nesta ordem, o
   conteúdo dos arquivos:
   - `lume/supabase/migrations/001_profiles.sql`
   - `lume/supabase/migrations/002_discovery.sql`
   - `lume/supabase/migrations/003_chat_safety.sql`
   - `lume/supabase/migrations/004_storage.sql`
   - `lume/supabase/migrations/005_block_retention.sql`
3. Em **Authentication → Sign In / Providers → Email**, mantenha e-mail
   ligado e **desligue "Allow new users to sign up"**.
4. Em **Authentication → URL Configuration**, ponha em **Site URL** o
   endereço onde o app vai ficar (seção 4), por exemplo
   `https://SEU-USUARIO.github.io/ideias/lume/app/`, e adicione o mesmo
   endereço em **Redirect URLs**.
5. Em **Authentication → Emails → SMTP Settings**, configure um SMTP próprio
   (por exemplo, o do Resend com um domínio seu verificado). O envio padrão do
   Supabase só entrega para e-mails da equipe do projeto e com limite baixo por
   hora — sem isso, convites e links de login não chegam às pessoas convidadas.
6. Em **Project Settings → Data API**, confira que só o schema `public` está
   exposto. As regras internas ficam no schema `private` e não devem ser
   expostas.
7. Em **Storage → fotos → Edit bucket**, limite o tamanho do arquivo a 5 MB e
   os tipos permitidos a `image/jpeg`.

## 2. Aviso de denúncia por e-mail

1. Crie uma conta gratuita em resend.com **com o seu e-mail** (o aviso só
   pode ir para o e-mail dono da conta Resend). Gere uma API key.
   O remetente `onboarding@resend.dev` é de teste e só entrega para o e-mail
   da sua conta Resend — por isso use o seu.
2. Instale o Node.js (nodejs.org, versão LTS). Nos comandos abaixo, `npx supabase` baixa e roda a Supabase CLI sem instalar nada. Na pasta `lume/`, rode:
   ```
   npx supabase login
   npx supabase link --project-ref SEU_PROJECT_REF
   npx supabase secrets set RESEND_API_KEY=... ADMIN_EMAIL=o-mesmo-email-da-sua-conta-resend WEBHOOK_SECRET=uma-frase-longa-aleatoria
   npx supabase functions deploy avisar-denuncia --no-verify-jwt
   ```
   Onde achar `SEU_PROJECT_REF`: em **Project Settings → General → Reference ID**.
3. Em **Database → Webhooks**, crie um webhook:
   - tabela `public.reports`, evento **Insert**;
   - tipo **Supabase Edge Functions**, função `avisar-denuncia`, método POST;
   - cabeçalho `x-webhook-secret` com o mesmo valor de `WEBHOOK_SECRET`.

## 3. Configurar o app

Em **Project Settings → API**, copie a **Project URL** e a chave pública
para `lume/app/config.js`. Em projetos novos, a chave aparece como
**Publishable key**; em projetos antigos, como **anon public** (em Legacy API
keys). Qualquer uma das duas serve. A chave `service_role` **nunca** vai
para nenhum arquivo.

Você pode editar o arquivo direto no github.com, sem instalar nada:

1. Abra o arquivo `lume/app/config.js` no repositório.
2. Clique no ícone de lápis (**Edit this file**).
3. Cole a **Project URL** e a chave pública no lugar dos textos de exemplo.
4. Clique em **Commit changes**.

## 4. Publicar

**Antes de publicar:** A página de cadastro (`lume/index.html`) ainda tem quatro textos de exemplo (`SEU-NOME-AQUI`, `contato@SEU-DOMINIO-AQUI`, `https://SEU-ENDPOINT-AQUI`, `https://SEU-CONTADOR-AQUI`). Troque antes de publicar: o texto de consentimento precisa do seu nome e de um e-mail real para pedidos de exclusão.

Publicação pelo GitHub Pages:

1. No repositório, abra **Settings → Pages**.
2. Em **Build and deployment**, escolha **Deploy from a branch**, o branch (por exemplo `main`) e a pasta **/ (root)**. Clique em **Save**.
3. Depois de alguns minutos, o app fica em `https://SEU-USUARIO.github.io/ideias/lume/app/`. Use esse endereço como Site URL na seção 1.

A landing fica na raiz de `lume/` e o app em `/app/`.

## 5. Teste manual antes do primeiro convite

Você precisa de quatro e-mails de teste: dois para a etapa de bloqueio (A e B)
e dois para a de denúncia (C e D). Aliases do Gmail servem, por exemplo
`voce+a@gmail.com`, `voce+b@gmail.com`, `voce+c@gmail.com` e
`voce+d@gmail.com`. Convide cada um em **Authentication → Users → Invite
user**. Nas etapas abaixo que falam só de A e B, repita com C e D onde indicado.

- [ ] Abra o convite e, depois, o link de login no celular, a partir do app de e-mail de verdade. iPhone: use o Lume pelo Safari; o ícone adicionado à tela inicial tem armazenamento separado e não recebe o login pelo link.
- [ ] A entra pelo link, vê o consentimento, aceita, cria perfil com foto.
- [ ] A sai e entra de novo pelo link de login: continua com o mesmo perfil, sem refazer o cadastro.
- [ ] A troca a foto no perfil; B, que já deu match com A, vê a nova foto nítida.
- [ ] Confira em **Storage → fotos → Edit bucket** o limite de 5 MB e o tipo `image/jpeg`.
- [ ] B faz o mesmo, com gêneros e interesses compatíveis com A.
- [ ] A vê o card de B com a foto **borrada**; curte. B curte A.
- [ ] Os dois veem o match com a foto **nítida**.
- [ ] A clica "Quero conversar": B **não** vê nada mudar. B clica: a conversa abre para os dois.
- [ ] Mensagens chegam em tempo real nos dois lados.
- [ ] A e B com a conversa aberta. A bloqueia B: a conversa some para os dois. (Isso apaga o match: as etapas de denúncia abaixo precisam de um novo par de contas de teste, C e D, que já tenha dado match.)
- [ ] D denuncia C: o e-mail de aviso chega, sem nome nem motivo. Em **Table Editor → reports** a denúncia aparece.
- [ ] Resolva: no SQL Editor, `select public.resolve_report(ID);` (ID é o número da coluna `id` da denúncia em **reports**).
- [ ] Suspenda C: em **Table Editor → profiles**, mude `status` para `suspenso`. C vê "Sua conta está suspensa." Volte para `ativo`.
- [ ] A apaga a conta na tela Conta. Em **Authentication → Users**, A sumiu. Em **Storage → fotos**, a pasta de A também sumiu.
- [ ] Com só a chave pública (sem entrar), nada é legível nem executável:
  ```
  curl -s "https://SEU-PROJETO.supabase.co/rest/v1/profiles?select=*" -H "apikey: SUA_CHAVE_ANON"
  curl -s "https://SEU-PROJETO.supabase.co/rest/v1/messages?select=*" -H "apikey: SUA_CHAVE_ANON"
  curl -s -X POST "https://SEU-PROJETO.supabase.co/rest/v1/rpc/deck" -H "apikey: SUA_CHAVE_ANON" -H "Content-Type: application/json" -d '{}'
  curl -s -X POST "https://SEU-PROJETO.supabase.co/rest/v1/rpc/delete_my_account" -H "apikey: SUA_CHAVE_ANON" -H "Content-Type: application/json" -d '{}'
  curl -s -X POST "https://SEU-PROJETO.supabase.co/storage/v1/object/list/fotos" -H "apikey: SUA_CHAVE_ANON" -H "Content-Type: application/json" -d '{"prefix":""}'
  ```
  As respostas de `profiles` e `messages` precisam ser erro de permissão ou `[]`. `deck` e `delete_my_account` precisam ser recusados. A listagem de `fotos` não pode listar nenhum arquivo.
- [ ] O cadastro por conta própria está fechado:
  ```
  curl -s -X POST "https://SEU-PROJETO.supabase.co/auth/v1/otp" -H "apikey: SUA_CHAVE_ANON" -H "Content-Type: application/json" -d '{"email":"estranho@exemplo.com","create_user":true}'
  ```
  A resposta precisa ser um erro de cadastro não permitido (signup not allowed).
- [ ] **Último passo antes de convidar gente de verdade:** apague todas as contas de teste em **Authentication → Users** e as pastas delas em **Storage → fotos**. Contas de teste contam para o teto de 10 e apareceriam no deck das pessoas reais.

## Moderação no dia a dia

- Denúncia chega por e-mail. Abra **Table Editor → reports** e
  **messages** (filtre pelo `match_id`).
- Alguém diz que foi assediado e depois bloqueado (sem conseguir denunciar
  pelo app): a conversa some para os dois, mas fica guardada por 30 dias.
  Ache o bloqueio em **Table Editor → blocks**, o match do par em
  **matches** (`user_a` e `user_b`) e as mensagens em **messages**. Para
  guardar a conversa além dos 30 dias, crie uma denúncia para ela no SQL
  Editor:

  ```
  insert into public.reports (reporter, reported, match_id, reason)
  values ('ID-DE-QUEM-PEDIU', 'ID-DA-OUTRA-PESSOA', ID-DO-MATCH, 'pedido feito ao responsável');
  ```

- Suspender: `status = 'suspenso'` em `profiles`.
- Encerrar a denúncia: `select public.resolve_report(ID);` — apaga a
  conversa e a denúncia. ID é o número da coluna `id` da denúncia em **reports**.
- O teto é de 10 pessoas. Para mudar, rode no SQL Editor, trocando 10 pelo novo teto:

  ```
  create or replace function public.lume_max_users() returns int language sql immutable as $$ select 10 $$;
  ```

## Testes automáticos

Na pasta `lume/`: `npm run test:db`, `npm run test:fn`, `npm run test:app`.
