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
3. Em **Authentication → Sign In / Providers → Email**, mantenha e-mail
   ligado e **desligue "Allow new users to sign up"**.
4. Em **Authentication → URL Configuration**, ponha em **Site URL** o
   endereço onde o app vai ficar (seção 4), por exemplo
   `https://SEU-USUARIO.github.io/ideias/lume/app/`, e adicione o mesmo
   endereço em **Redirect URLs**.
5. Em **Project Settings → Data API**, confira que só o schema `public` está
   exposto. As regras internas ficam no schema `private` e não devem ser
   expostas.
6. Em **Storage → fotos → Edit bucket**, limite o tamanho do arquivo a 5 MB e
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

Em **Project Settings → API**, copie a **Project URL** e a chave **anon
public** para `lume/app/config.js`. A chave `service_role` **nunca** vai
para nenhum arquivo.

Você pode editar o arquivo direto no github.com, sem instalar nada:

1. Abra o arquivo `lume/app/config.js` no repositório.
2. Clique no ícone de lápis (**Edit this file**).
3. Cole a **Project URL** e a chave **anon public** no lugar dos textos de exemplo.
4. Clique em **Commit changes**.

## 4. Publicar

**Antes de publicar:** A página de cadastro (`lume/index.html`) ainda tem quatro textos de exemplo (`SEU-NOME-AQUI`, `contato@SEU-DOMINIO-AQUI`, `https://SEU-ENDPOINT-AQUI`, `https://SEU-CONTADOR-AQUI`). Troque antes de publicar: o texto de consentimento precisa do seu nome e de um e-mail real para pedidos de exclusão.

Publicação pelo GitHub Pages:

1. No repositório, abra **Settings → Pages**.
2. Em **Build and deployment**, escolha **Deploy from a branch**, o branch (por exemplo `main`) e a pasta **/ (root)**. Clique em **Save**.
3. Depois de alguns minutos, o app fica em `https://SEU-USUARIO.github.io/ideias/lume/app/`. Use esse endereço como Site URL na seção 1.

A landing fica na raiz de `lume/` e o app em `/app/`.

## 5. Teste manual antes do primeiro convite

Use dois e-mails seus (A e B). Convide os dois em **Authentication →
Users → Invite user**.

- [ ] A entra pelo link, vê o consentimento, aceita, cria perfil com foto.
- [ ] A sai e entra de novo pelo link de login: continua com o mesmo perfil, sem refazer o cadastro.
- [ ] B faz o mesmo, com gêneros e interesses compatíveis com A.
- [ ] A vê o card de B com a foto **borrada**; curte. B curte A.
- [ ] Os dois veem o match com a foto **nítida**.
- [ ] A clica "Quero conversar": B **não** vê nada mudar. B clica: a conversa abre para os dois.
- [ ] Mensagens chegam em tempo real nos dois lados.
- [ ] A e B com a conversa aberta. A bloqueia B: a conversa some para os dois. (Isso apaga o match: as etapas de denúncia abaixo precisam de um novo par de contas de teste que já tenha dado match.)
- [ ] B denuncia A: o e-mail de aviso chega, sem nome nem motivo. Em **Table Editor → reports** a denúncia aparece.
- [ ] Resolva: no SQL Editor, `select public.resolve_report(ID);` (ID é o número da coluna `id` da denúncia em **reports**).
- [ ] Suspenda A: em **Table Editor → profiles**, mude `status` para `suspenso`. A vê "Sua conta está suspensa." Volte para `ativo`.
- [ ] A apaga a conta na tela Conta. Em **Authentication → Users**, A sumiu.
- [ ] Com só a chave anon, nada é legível:
  ```
  curl -s "https://SEU-PROJETO.supabase.co/rest/v1/profiles?select=*" -H "apikey: SUA_CHAVE_ANON"
  curl -s "https://SEU-PROJETO.supabase.co/rest/v1/messages?select=*" -H "apikey: SUA_CHAVE_ANON"
  ```
  As duas respostas precisam ser erro de permissão ou `[]`.

## Moderação no dia a dia

- Denúncia chega por e-mail. Abra **Table Editor → reports** e
  **messages** (filtre pelo `match_id`).
- Suspender: `status = 'suspenso'` em `profiles`.
- Encerrar a denúncia: `select public.resolve_report(ID);` — apaga a
  conversa e a denúncia. ID é o número da coluna `id` da denúncia em **reports**.
- O teto é de 10 pessoas. Para mudar, rode no SQL Editor, trocando 10 pelo novo teto:

  ```
  create or replace function public.lume_max_users() returns int language sql immutable as $$ select 10 $$;
  ```

## Testes automáticos

Na pasta `lume/`: `npm run test:db`, `npm run test:fn`, `npm run test:app`.
