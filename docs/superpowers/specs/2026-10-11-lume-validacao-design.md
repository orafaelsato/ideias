# Lume — Validação de Demanda

**Data:** 2026-10-11
**Escopo:** landing page de lista de espera e plano de validação de 6 semanas
**Fora de escopo:** o aplicativo de encontros em si

## O que é

Lume é um app de encontros para pessoas demissexuais, com foco no Brasil e
experiência desenhada em torno da segurança de mulheres. Esta spec **não é do
app** — é do experimento que decide se o app deve existir.

## Por que validar antes de construir

Um app de encontros é um mercado de dois lados, e este tem um recorte que
estreita os dois ao mesmo tempo: demissexual, numa cidade, em faixa etária
compatível, em orientação compatível. Cada filtro multiplica a população-alvo
para baixo, e ninguém sabe o número final — demissexualidade não aparece em
censo.

O recurso disponível é uma pessoa, sem orçamento. Nessas condições, o que mata
o produto não é o código: é liquidez. Abaixo de algumas centenas de pessoas
ativas numa mesma cidade, quem entra não encontra ninguém e sai, e o app morre
com a base cheia de contas inativas.

Esta validação responde à única pergunta que decide tudo, por R$ 40 de domínio
e seis semanas, em vez de um ano de trabalho.

## Critério de sucesso

Declarado antes de começar, para que o resultado não seja interpretado
conforme a vontade depois:

**150 cadastros de São Paulo em 6 semanas, com pelo menos 40% de mulheres.**

- **Atingiu:** a tese se sustenta. Os cadastros viram os primeiros convites do
  app, e a liquidez inicial existe antes da primeira linha de código de produto.
- **Entre 60 e 150:** sinal fraco. Investigar o canal antes de decidir — pode
  ser demanda baixa ou divulgação ruim.
- **Abaixo de 60:** a tese não se sustenta em São Paulo nestas condições. A
  resposta saiu barata.

A proporção de mulheres importa tanto quanto o total. Uma lista com 150
cadastros e 10% de mulheres não é liquidez para este produto — é o desequilíbrio
de gênero dos apps abertos reproduzido antes mesmo de existir app.

## Privacidade — a decisão que molda o resto

Orientação sexual é dado pessoal **sensível** pela LGPD, Art. 5º, II, que
abrange dado referente à vida sexual. O Art. 11 exige para esse tratamento
consentimento específico e destacado, não um aceite genérico de termos.

**O achado que define o desenho desta landing:** uma lista de e-mails coletada
num site que se apresenta como "app para pessoas demissexuais" é, **por
inferência**, uma base de dado sensível. O cadastro revela a orientação da
pessoa mesmo que o formulário nunca pergunte. A proteção não vem de evitar o
campo; vem de minimizar tudo o mais.

Regras, todas obrigatórias:

- Coletar **apenas e-mail e cidade**. Nada de nome, idade, gênero, telefone,
  foto, orientação detalhada ou localização precisa.
- A pergunta de gênero, necessária para medir os 40%, é **opcional e anônima** —
  responde-se num contador agregado, nunca vinculada ao e-mail.
- A lista não vai para planilha compartilhada, nem para ferramenta de marketing
  genérica, nem para qualquer serviço que a trate como lista comum.
- Consentimento destacado no formulário, em linguagem simples, dizendo o que é
  coletado, para quê, e como pedir exclusão.
- Exclusão atendida por e-mail, em até 15 dias, apagando de verdade.

Esta é a fase de menor exposição do projeto inteiro. Coletar menos agora é a
mitigação mais barata que existirá em qualquer momento.

## O que a página faz

Em ordem de leitura:

1. **Explica demissexualidade.** Boa parte do público-alvo não conhece o termo
   que descreve a própria experiência. Esta seção é metade do valor da página e
   o principal motor de compartilhamento: as pessoas mandam para amigos dizendo
   "é isso que eu sou". Texto curto, sem jargão clínico, sem tom de diagnóstico.
2. **Diz o que o Lume será**, em duas frases, honestamente. Sem prometer o que
   ainda não existe e sem prometer segurança que ainda não pode ser entregue.
3. **Captura o cadastro.** Um campo de e-mail, um de cidade, um botão.
4. **Diz o que acontece depois.** "Você recebe um convite quando abrirmos na sua
   cidade." Nada além disso, porque nada além disso é certo.

## Identidade

**Nome:** Lume — chama pequena que cresce. A metáfora é a própria
demissexualidade: a atração acende depois do vínculo, não antes.

**Paleta** (contrastes verificados por cálculo, não por estimativa):

| Papel | Valor | Contraste |
|---|---|---|
| Base | `#FBFAF7` off-white quente | — |
| Tinta | `#1C1A17` grafite quente | 16,63:1 sobre a base |
| Tinta secundária | `#57514A` | 7,50:1 sobre a base |
| Acento | `#7D2E40` bordô acinzentado | 8,61:1 sobre a base · 8,99:1 com texto branco |

O acento passa em contraste nos dois sentidos, então serve tanto para texto
quanto para fundo de botão sem precisar de uma segunda cor. Bordô em vez de
vermelho ou rosa: evoca intimidade adulta sem o clichê saturado que marca a
categoria. Dessaturado o bastante para o conjunto continuar lendo como neutro —
o acento aparece em poucos lugares, que é o que "neutro com acento" significa.

**Tipografia:** uma face de display com personalidade para o nome e os títulos,
uma face de texto legível para o corpo. Nada de Inter nem Space Grotesk, que
marcam a página como genérica.

## Arquitetura

Deliberadamente mínima. Nenhum servidor, nenhum banco, nenhum backend.

- HTML e CSS estáticos, uma página.
- Hospedagem estática gratuita.
- Formulário por serviço externo que não trate a lista como base de marketing.
- Contagem de visitas sem rastreamento invasivo.

Custo recorrente: o domínio.

## Plano de 6 semanas

| Semana | Ação |
|---|---|
| 1 | Página no ar. Divulgação só para a rede pessoal. Corrigir o que a leitura real mostrar. |
| 2-3 | Comunidades de São Paulo: coletivos LGBTQIA+, grupos de assexualidade e demissexualidade, fóruns. Participar, não anunciar. |
| 4-5 | Conteúdo sobre demissexualidade que leve à página. O termo é o ímã, não o app. |
| 6 | Medir contra o critério. Decidir. |

## Riscos registrados

**Liquidez** — o risco principal, que esta validação existe para medir.

**Moderação** — quando o app existir, uma denúncia de assédio exige resposta
humana em horas. Uma pessoa sozinha dá conta de dezenas de usuários, não de
milhares. O app deve nascer fechado por convite, com um teto explícito de
usuários definido pela capacidade real de moderação. Lista de espera é melhor
que promessa de segurança quebrada.

**Responsabilidade pessoal** — operando como pessoa física não há separação
patrimonial, e o Art. 42 da LGPD prevê responsabilidade civil por dano. Um
vazamento que exponha orientação, conversas e vínculos atinge intimidade, e em
ação coletiva multiplica por usuário. **Abrir pessoa jurídica antes do primeiro
usuário real do app** é a mitigação de maior retorno por real gasto no projeto
inteiro. Confirmar o tipo societário com contador.

## Verificações pendentes, do dono do projeto

- Disponibilidade do domínio.
- Busca de marca anterior no INPI antes de investir na identidade.

## Decisões tomadas neste brainstorming

| Decisão | Escolha |
|---|---|
| Mecanismo do app | Swipe clássico com camadas de revelação gradual |
| Público | Todos os gêneros, experiência desenhada para segurança feminina |
| Recursos | Uma pessoa, sem orçamento |
| Primeiro passo | Comunidade antes do app |
| Cidade | São Paulo |
| Nome | Lume |
| Paleta | Neutro com acento bordô |

Consequência registrada da primeira decisão: com o swipe no centro, o
diferencial demissexual precisa viver nas camadas, no onboarding e em quem
entra. Sem isso, o produto compete com o Tinder em orçamento de marketing — uma
disputa perdida de antemão.
