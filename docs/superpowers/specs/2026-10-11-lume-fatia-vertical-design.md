# Lume — Fatia Vertical para 10 Pessoas

**Data:** 2026-10-11
**Status:** aprovada em brainstorming, aguardando revisão do arquivo
**Depende de:** `2026-10-11-lume-app-decomposicao.md` (subsistemas A–E)
**Idioma:** português, como as outras specs do Lume, porque o dono revisa o texto
e o texto de interface é em português.

## O que é

A primeira versão usável do app Lume. Ela atravessa de ponta a ponta os
subsistemas A (fundação), B (perfil), C (descoberta), D (conversa) e E
(segurança), numa versão fina, para no máximo **10 pessoas** convidadas
pessoalmente pelo dono.

Feia, pequena e real. O objetivo é ver o fluxo inteiro funcionando com gente de
verdade, não ter um subsistema perfeito.

O documento de decomposição recomendava esperar o resultado da validação da
landing. O dono decidiu construir agora.

## Decisões

| Tema | Decisão |
|---|---|
| Escopo | Fatia vertical A–E, teto de 10 pessoas |
| Stack | Supabase (Postgres, Auth, Realtime, Storage) + PWA estática |
| Interface | HTML + módulos JS nativos, sem framework e sem build |
| Entrada | Convite pelo e-mail no painel do Supabase; cadastro aberto desligado; login por link mágico |
| Card antes do match | Foto borrada, apelido, idade e 3 respostas |
| Depois do match | Foto nítida liberada |
| Descoberta | Gênero + gêneros de interesse; só aparece quem tem interesse mútuo |
| Primeira mensagem | Conversa abre só quando as duas pessoas clicam "Quero conversar" |
| Moderação | E-mail sem conteúdo para o dono a cada denúncia; revisão e suspensão no painel do Supabase |

## Pré-requisito antes do primeiro usuário real

A spec de validação manda **abrir pessoa jurídica antes do primeiro usuário real
do app**, por causa da responsabilidade civil do Art. 42 da LGPD. Esta fatia
guarda dado sensível (gênero, interesse, fotos, conversas). O código pode ficar
pronto antes; os convites não saem antes disso.

## Arquitetura

```
navegador (PWA estática)  ──HTTPS──▶  Supabase
  lume/app/                           ├─ Auth (link mágico, cadastro fechado)
  módulos JS nativos                  ├─ Postgres + RLS  ◀── toda regra de permissão
  supabase-js vendorizado             ├─ Realtime (mensagens, respeita RLS)
                                      ├─ Storage, bucket privado "fotos"
                                      └─ Edge Function "avisar-denuncia" ──▶ Resend ──▶ e-mail do dono
```

**Invariante 1 — autorização no servidor.** Toda regra de quem pode ler ou
escrever o quê é política RLS ou função SQL. A interface nunca é a única
barreira. Um cliente modificado, usando a chave `anon` direto, não consegue
nada que a interface não permita.

**Invariante 2 — minimização.** Os únicos dados pessoais são: e-mail (no Auth),
apelido, ano de nascimento, gênero, gêneros de interesse, 3 respostas, 2 fotos,
curtidas, conversas, bloqueios e denúncias. Nada de nome real, data completa de
nascimento, telefone ou localização.

**Invariante 3 — teto de moderação.** O banco recusa o 11º perfil. O teto é a
função `lume_max_users()`, que devolve `10`. Mudar o teto é mudar essa função.

## Dados

Todas as tabelas no schema `public`, com RLS ligada e **nenhuma política que
libere acesso a `anon`**.

### `profiles`

| Coluna | Tipo | Regra |
|---|---|---|
| `id` | `uuid` PK | referencia `auth.users(id)`, `on delete cascade` |
| `nickname` | `text` | 1 a 30 caracteres |
| `birth_year` | `int` | `ano corrente − birth_year` entre 19 e 80, checado por gatilho (ver nota) |
| `gender` | `text` | `mulher`, `homem` ou `nao_binaria` |
| `interested_in` | `text[]` | não vazio; só valores de `gender` |
| `answer_trust` | `text` | até 280 caracteres — "O que faz você confiar em alguém?" |
| `answer_conversation` | `text` | até 280 — "Uma conversa que você não esqueceu" |
| `answer_sunday` | `text` | até 280 — "Como é um domingo bom" |
| `has_photo` | `bool` | padrão `false`; a pessoa só aparece no deck com `true` |
| `status` | `text` | `ativo` ou `suspenso`; padrão `ativo` |
| `consented_at` | `timestamptz` | não nulo; momento do aceite do consentimento |
| `last_seen_at` | `timestamptz` | atualizado ao abrir o app |
| `created_at` | `timestamptz` | padrão `now()` |

Nota sobre idade: só o ano é guardado, então "18 anos completos" não dá para
saber. Exigir diferença de 19 garante maioridade; o custo é recusar, por alguns
o resto do ano, quem nasceu no ano corrente − 18 e já fez 18. Essa pessoa entra
a partir de 1º de janeiro. Aceito.

- Leitura direta: só a própria linha.
- Insert: só com `id = auth.uid()`. Gatilho recusa se já houver
  `lume_max_users()` perfis.
- Update: só a própria linha, e nunca a coluna `status` (que só o dono muda, no
  painel).

### `likes` e `passes`

`(from_user, to_user, created_at)`, PK composta. Insert só se `from_user =
auth.uid()`, a conta está ativa e `can_see(auth.uid(), to_user)` é verdadeiro.
Leitura só das próprias linhas (`from_user = auth.uid()`). Nunca há update.

### `matches`

`(id, user_a, user_b, a_wants_chat, b_wants_chat, created_at)`, com
`user_a < user_b` e unicidade no par.

- Criado **só** por gatilho `security definer` depois de um insert em `likes`,
  quando a curtida reversa existe.
- Leitura: participantes, desde que não haja bloqueio entre eles.
- Sem insert, update ou delete direto pelo cliente. O próprio flag muda pela
  função `want_to_chat(match_id)`.
- Um participante lê só o **próprio** flag. A função `my_matches()` devolve
  `match_id`, dados do outro (apelido, idade, respostas), `i_want_chat` e
  `chat_open` (os dois flags verdadeiros). O flag do outro lado nunca sai do
  banco.

### `messages`

`(id bigserial, match_id, sender, body, created_at)`, `body` de 1 a 1000
caracteres, `on delete cascade` a partir de `matches`.

- Insert aceito só se **todas** valem: `sender = auth.uid()`; a conta está
  ativa; quem envia participa do match; os dois flags do match são verdadeiros;
  não há bloqueio em nenhum sentido.
- Leitura: participantes do match, sem bloqueio entre eles.
- Sem update e sem delete pelo cliente.

### `blocks`

`(blocker, blocked, created_at)`, PK composta. Só pela função `block(user_id)`.
Leitura só de `blocker = auth.uid()`.

### `reports`

`(id, reporter, reported, match_id, reason, created_at)`. `reason` de 1 a 500
caracteres. `reporter` e `reported` com `on delete set null`; `match_id` com
`on delete set null`. Só pela função `report(match_id, reason)`. Cliente não lê
denúncias.

### Funções

Todas `security definer` com `search_path` fixo, e todas checam `is_active()`
primeiro.

| Função | Faz |
|---|---|
| `is_active()` | existe perfil de `auth.uid()` com `status = 'ativo'` |
| `can_see(viewer, target)` | ambos ativos, `target` com foto, interesse mútuo de gênero, nenhum bloqueio em nenhum sentido, `viewer <> target` |
| `deck()` | até 5 cards: `id`, apelido, idade, 3 respostas. Só alvos com `can_see`, que o viewer ainda não curtiu nem passou. Ordem: `last_seen_at` mais recente primeiro |
| `my_matches()` | ver `matches` acima |
| `want_to_chat(match_id)` | marca o flag do próprio lado como verdadeiro |
| `block(user_id)` | grava o bloqueio. O match e as mensagens somem para os dois (todas as leituras filtram bloqueio) mas ficam guardados por 30 dias |
| `report(match_id, reason)` | grava a denúncia e o bloqueio; mantém o match e as mensagens para revisão |
| `touch()` | atualiza `last_seen_at` e apaga conversas com bloqueio de mais de 30 dias e sem denúncia |
| `delete_my_account()` | apaga `auth.users` da própria pessoa; o resto cai em cascata |
| `resolve_report(report_id)` | **só para o dono**, rodada no SQL editor: apaga o match denunciado (e as mensagens) e a denúncia. Revogada de `authenticated` |

Idade exibida é `ano corrente − birth_year`. Pode errar por um ano. Aceito.

### Fotos

Bucket privado `fotos`. Dois objetos por pessoa: `{uid}/borrada.jpg` e
`{uid}/nitida.jpg`.

- **Preparo no navegador**, antes do upload: a imagem é desenhada num
  `<canvas>` e exportada como JPEG, o que descarta EXIF e GPS.
  - Nítida: lado maior de 1080 px.
  - Borrada: reduzida a 24 px no lado maior e ampliada de volta para 480 px.
    Não sobra detalhe para recuperar.
- **Políticas em `storage.objects`:**
  - escrever, trocar e apagar: só a própria pasta (`{uid}/`);
  - ler `borrada.jpg`: a dona, ou quem tem `can_see` sobre a dona, ou quem tem
    match com ela;
  - ler `nitida.jpg`: a dona, ou quem tem match com ela sem bloqueio.
- A interface usa URL assinada de curta duração (60 s), que o Supabase só emite
  se a política de leitura deixar.
- Depois do upload das duas, a interface marca `has_photo = true`.

Desfoque por CSS foi descartado: qualquer pessoa remove.

### Aviso de denúncia

Webhook de banco no insert em `reports` chama a Edge Function
`avisar-denuncia`. Ela confere um segredo compartilhado no cabeçalho e manda,
via Resend, um e-mail para o dono com texto fixo: "Nova denúncia no Lume. Abra o
painel do Supabase." Sem nome, sem motivo, sem conteúdo da conversa.

Segredos da função: `RESEND_API_KEY`, `ADMIN_EMAIL`, `WEBHOOK_SECRET`.

## Telas

Uma página, `lume/app/index.html`, com uma seção por tela e navegação por
`#hash`. Mesma identidade da landing: base `#FBFAF7`, tinta `#1C1A17`, tinta
secundária `#57514A`, acento `#7D2E40`, fontes do sistema.

1. **Entrar** (`#entrar`). Campo de e-mail e botão. Sempre responde "Se esse
   e-mail foi convidado, o link chega em instantes." — nunca revela se o e-mail
   existe.
2. **Consentimento** (`#consentimento`). Só no primeiro acesso, antes de
   qualquer gravação. Diz, em linguagem simples: gênero, interesse, fotos e
   conversas são dados sensíveis; servem só para mostrar e conectar pessoas
   dentro do Lume; ficam num serviço que pode operar fora do Brasil; quem
   responde é o dono; dá para apagar tudo a qualquer momento na tela Conta.
   Botão "Concordo". Sem aceite, a pessoa sai.
3. **Perfil** (`#perfil`). Apelido, ano de nascimento, gênero, interesse
   (caixas para os três gêneros), as 3 perguntas e a foto, com prévia da versão
   borrada. Salvar cria ou atualiza o perfil; o primeiro salvamento grava
   `consented_at`.
4. **Descobrir** (`#descobrir`). Um card por vez: foto borrada, apelido, idade,
   3 respostas. Botões "Curtir" e "Passar". Sem limite diário. Sem cards:
   "Por enquanto é só. Volte depois."
5. **Matches** (`#matches`). Lista com foto nítida, apelido e idade. Botão
   "Quero conversar". Estado próprio só: "Você topou" ou nada. Com `chat_open`,
   o item vira link para a conversa.
6. **Conversa** (`#conversa/{match_id}`). Mensagens em tempo real, só texto. Sem
   recibo de leitura, sem "digitando". Menu com "Bloquear" (instantâneo, sem
   confirmação) e "Denunciar" (pede motivo curto, depois bloqueia).
7. **Conta** (`#conta`). Editar perfil e "Apagar minha conta". Apagar pede para
   digitar "apagar", remove as duas fotos do Storage, chama
   `delete_my_account()` e sai.

Navegação fixa entre Descobrir, Matches e Conta depois do perfil completo.

## Retenção

| Situação | O que acontece |
|---|---|
| Bloqueio sem denúncia | Match e mensagens somem para os dois lados e são apagados 30 dias depois do bloqueio. Nesse prazo, quem foi bloqueado pode pedir ao dono que analise a conversa |
| Denúncia | Match e mensagens mantidos, invisíveis para os dois, até `resolve_report` |
| Desfazer match | Não existe nesta fatia; é bloquear |
| Apagar conta | Tudo da pessoa apagado na hora; denúncias feitas contra ela perdem o vínculo |

## Erros

- **Sem conexão:** faixa fixa "Você está sem internet." Texto digitado continua
  no campo.
- **Recusa do banco** (conversa fechada, conta suspensa, teto atingido): aviso
  "Não foi possível fazer isso agora." e a tela recarrega o estado do servidor.
  O teto tem mensagem própria na criação de perfil: "O Lume está lotado por
  enquanto."
- **Conta suspensa:** depois do login, tela única "Sua conta está suspensa."
- **Tempo real cai:** reconecta e busca de novo as mensagens posteriores à
  última recebida.
- **Configuração ausente:** como na landing, `lume/app/config.js` traz
  `SUPABASE_URL` e `SUPABASE_ANON_KEY` com placeholders; com placeholder, a app
  mostra "Este app ainda não está configurado." e não faz nenhuma requisição.

## Arquivos

```
lume/
  app/
    index.html          telas
    style.css
    config.js           URL e chave anon (placeholders)
    manifest.webmanifest
    js/                 um módulo por tela + photo.js + client.js
    vendor/supabase.js  build ESM do @supabase/supabase-js, versão fixa
  supabase/
    migrations/         SQL em ordem
    functions/avisar-denuncia/index.ts
    tests/
      shim.sql          imita auth.uid(), papéis e storage do Supabase
      *.test.sql        um arquivo por regra
      run.sh            sobe Postgres 16 temporário e roda tudo
  tests/                testes Playwright da landing e do app
  README-app.md         passo a passo de implantação
```

Sem service worker: o app não promete funcionar offline. O manifest basta para
"adicionar à tela inicial".

## Testes

### Banco — a barreira de segurança

`lume/supabase/tests/run.sh` cria um cluster Postgres 16 temporário, aplica
`shim.sql` e as migrações, e roda cada `*.test.sql` com `psql -v
ON_ERROR_STOP=1`. Cada teste troca de papel (`set role authenticated`) e de
usuário (`set request.jwt.claim.sub`) e usa `assert` ou espera erro.

Cada regra tem um teste que **tenta burlá-la**:

- ler o perfil de outra pessoa direto na tabela;
- `anon` ler ou escrever qualquer tabela;
- criar o 11º perfil;
- perfil com menos de 18 anos;
- mudar o próprio `status`;
- curtir quem não tem interesse mútuo, ou quem bloqueou;
- `deck()` devolver alguém sem interesse mútuo, já curtido, já passado,
  bloqueado, suspenso ou sem foto;
- inserir `matches` direto;
- ver o flag do outro lado;
- mandar mensagem com só um flag, sem match, como outra pessoa, depois de
  bloqueio, ou com conta suspensa;
- ler mensagens de match alheio;
- ler a foto nítida sem match, e a borrada sem `can_see` nem match;
- escrever na pasta de outra pessoa no Storage;
- `block` esconder a conversa dos dois e guardá-la; `touch` apagar só bloqueios com mais de 30 dias e sem denúncia;
- conta suspensa perder todo acesso;
- `delete_my_account` apagar tudo em cascata;
- `authenticated` chamar `resolve_report`.

**Limite honesto:** o shim não é o Supabase. Ele imita `auth.uid()`, os papéis
e uma tabela `storage.objects` mínima. Diferenças reais só aparecem no projeto
de verdade — daí o roteiro manual abaixo.

### Interface

Playwright, servindo `lume/app/` e trocando `vendor/supabase.js` por um módulo
falso em memória com a mesma superfície usada pelo app. Cobre:

- o fluxo das 7 telas, do login ao bloqueio e à exclusão de conta;
- o guard de configuração (placeholder → zero requisições);
- o preparo de foto: saída JPEG, sem EXIF, borrada com 24 px de base;
- acessibilidade com axe em cada tela;
- nenhuma requisição a domínio além do Supabase configurado.

O falso testa a interface, não a segurança. A segurança é provada no banco.

### Roteiro manual no projeto real

No `README-app.md`, para rodar antes do primeiro convite, com duas contas de
teste: convite, login, consentimento, perfil com foto, deck, match, foto
nítida, "Quero conversar" dos dois lados, mensagem em tempo real, bloqueio,
denúncia com chegada do e-mail, suspensão no painel, apagar conta. E uma
checagem com `curl` usando só a chave `anon`: ler `profiles` e `messages`
direto precisa voltar vazio.

## O que fica com o dono

Documentado no `README-app.md`:

1. Criar o projeto Supabase gratuito e rodar as migrações.
2. Desligar cadastro aberto; definir a URL do site para o link mágico.
3. Criar conta gratuita no Resend; gravar os 3 segredos da Edge Function;
   publicar a função; criar o webhook de banco.
4. Preencher `config.js` e publicar `lume/app/`.
5. Rodar o roteiro manual.
6. Abrir pessoa jurídica. Só então convidar.

A chave `service_role` nunca entra no repositório nem nesta sessão.

## Fora desta fatia

Camadas extras de revelação, notificação push ou por e-mail de mensagem nova,
mídia no chat, verificação de identidade, tela de admin, convite em cadeia,
recuperação de conta além do link mágico, monetização, outras cidades.
