# Lume — Decomposição do Aplicativo

**Data:** 2026-10-11
**Status:** esquema, **não** spec aprovada. Nenhum subsistema abaixo está pronto
para virar plano de implementação.

## Para que serve este documento

O app é grande demais para uma spec só. Este documento quebra ele em pedaços que
podem ser projetados, construídos e testados um de cada vez, e diz em que ordem.

Cada pedaço vira uma spec própria, pelo processo normal: brainstorming →
spec → plano → execução. Este documento não substitui nenhuma dessas etapas. Ele
existe para que você veja o terreno inteiro antes de pisar no primeiro degrau, e
para que nenhuma decisão de fundação seja tomada por acidente.

## O que já está decidido

Vem do brainstorming de 2026-10-11 e vale para todos os subsistemas:

| Decisão | Valor |
|---|---|
| Mecanismo | Swipe com camadas de revelação gradual |
| Público | Todos os gêneros; experiência desenhada para segurança de mulheres |
| Entrada | Por convite, base fechada |
| Cidade inicial | São Paulo |
| Plataforma | PWA — sem loja de aplicativos, sem taxa, deploy direto |
| Recursos | Uma pessoa, sem orçamento |
| Identidade | Lume; base `#FBFAF7`, tinta `#1C1A17`, acento `#7D2E40` |

## Três invariantes que atravessam tudo

Não são features. São propriedades que todo subsistema precisa respeitar, e que
precisam nascer na fundação porque não dá para costurar depois.

**1. Autorização no servidor, nunca na interface.** "Ela controla quem fala" é
uma regra de quem pode criar uma mensagem numa conversa, verificada no servidor.
Se nascer como tela, cai no primeiro cliente modificado.

**2. Minimização de dado.** Todo campo novo precisa justificar por que existe.
Orientação sexual é dado sensível (LGPD Art. 5º, II); conversa entre duas pessoas
é intimidade. Cada campo a menos é risco a menos numa base que, se vazar, expõe
gente.

**3. Teto de moderação.** O número de usuários aceitos é limitado pela sua
capacidade real de responder a denúncia em horas. Esse teto é configuração do
sistema, não boa intenção: quando bate, a entrada fecha e vira lista de espera.

## Os subsistemas

### A. Fundação — identidade e autorização
*Primeiro. Tudo depende dele.*

Conta, sessão, convite, e o modelo de permissão que decide quem pode ler e
escrever o quê. O convite é parte da fundação, não uma feature: ele é o que torna
a moderação viável e o que dá rastreabilidade social — quem convidou quem.

Precisa decidir antes de virar spec: como alguém prova que é uma pessoa real sem
orçamento para verificação por API; o que acontece com o convidante quando o
convidado é denunciado; se há recuperação de conta por e-mail e o que isso expõe.

### B. Perfil e as camadas
*Depois de A. É aqui que mora o diferencial demissexual.*

O que a pessoa mostra, e em que ordem isso é revelado. O swipe foi escolhido, o
que significa que a diferenciação inteira vive aqui: quais camadas existem, o que
destrava cada uma, o que aparece no card antes do match.

Precisa decidir: quantas camadas e o que há em cada uma; se a foto é da primeira
camada ou de uma posterior; quais perguntas de perfil, sabendo que elas são o
substituto da foto na decisão; onde as fotos ficam guardadas e quem consegue
pegar a URL.

### C. Descoberta e match
*Depois de B.*

Quem aparece para quem, em que ordem, e o que acontece quando dois se curtem.
Com base pequena numa cidade, o problema não é ranquear bem — é ter gente. A
primeira versão provavelmente ordena por atividade recente e pouco mais.

Precisa decidir: raio geográfico — e lembrar que localização precisa é dado que
você escolheu não coletar; se há limite diário de curtidas; se quem já foi
rejeitado volta a aparecer.

### D. Conversa
*Depois de C. O subsistema com mais risco de dano.*

Mensagens em tempo real entre duas pessoas que deram match. É onde o assédio
acontece, e onde a regra de quem-pode-falar é aplicada de verdade.

Precisa decidir: se há mídia nas mensagens — e, se houver, que a moderação disso
é ordens de magnitude mais cara que texto; retenção, ou seja, quanto tempo a
conversa fica guardada; se há recibo de leitura, que é pressão social e pode
funcionar contra o conforto que o app promete.

### E. Segurança e moderação
*Construir **junto** com D, nunca depois.*

Bloqueio, denúncia, e sua ferramenta de revisão. Bloqueio é instantâneo e
unilateral, sem confirmação. Denúncia remove a pessoa da circulação **dela**
antes de você analisar: primeiro protege, depois julga.

Precisa decidir: o que acontece com o histórico quando alguém bloqueia; se
denúncia suspende automaticamente a partir de N ocorrências; como você revisa —
uma tela administrativa é mais um subsistema, um e-mail com o contexto talvez
baste no começo.

### F. Notificação
*Depois de D. Tem substituto barato.*

Avisar que chegou mensagem. Push em PWA é possível, mas o suporte no iOS é
limitado e cheio de pegadinha. E-mail resolve no começo e custa zero.

Precisa decidir: se push vale a complexidade nesta fase. A resposta provável é
não.

### G. Monetização
*Por último, se chegar lá.*

Fora de escopo até existir base ativa. Cobrar de uma base vazia não é modelo de
negócio.

## Ordem e dependências

```
A fundação
└── B perfil e camadas
    └── C descoberta e match
        └── D conversa ──┬── E segurança  (junto, nunca depois)
                         └── F notificação (opcional nesta fase)
```

A, B, C e D formam a linha crítica: sem qualquer um deles não existe produto. E
anda colado em D. F e G podem não existir na primeira versão.

## O que eu construiria primeiro, se você mandar

Um recorte vertical fino que atravessa A, B, C, D e E de ponta a ponta para
**dez pessoas**, em vez de construir A inteiro e depois B inteiro. Entra por
convite, monta perfil com uma camada, vê cinco cards, dá match, troca mensagem,
bloqueia e denuncia. Feio, pequeno, e real.

A razão é que a fatia fina expõe cedo as decisões que a construção em camadas
esconde até tarde — e, num produto cujo risco principal é social e não técnico,
o que você precisa ver funcionando é o fluxo inteiro com gente de verdade, não
um subsistema perfeito.

## Por que nada disso vira plano agora

A validação da landing responde se existe gente. Se não existir em São Paulo, a
ordem acima não importa — e o trabalho economizado é o do app inteiro.

Se existir, o subsistema A ganha brainstorming próprio, com as decisões em
aberto da seção dele, e aí sim vira spec e plano.

**Uma correção a um pressuposto comum:** o custo de escrever o código caiu muito,
e por isso esquematizar cedo é barato. Mas construir não é o gargalo deste
projeto. Moderar é trabalho humano diário e é seu. Conseguir as primeiras
usuárias é marketing. Responder por um vazamento é responsabilidade pessoal, e
nenhuma dessas três coisas fica mais barata porque o código fica pronto rápido.
