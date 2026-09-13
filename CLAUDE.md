# ideias

## Idioma

Responda sempre em português do Brasil. Isso vale para explicações, mensagens de
commit, descrições de pull request e comentários no código.

## Estado do repositório

Este repositório está no começo. Hoje ele contém apenas:

```
README.md            # somente o título
CLAUDE.md            # este arquivo
.claude/settings.json # marketplace e plugins do Claude Code
```

Não há código, dependências, build, testes ou linter. Nenhuma linguagem foi
escolhida ainda. Não presuma que exista uma stack — se uma tarefa depender
disso, pergunte antes de decidir por conta própria.

## Plugins do Claude Code

`.claude/settings.json` registra três marketplaces e habilita um plugin de cada:

- `superpowers`, do marketplace oficial da Anthropic
  (`anthropics/claude-plugins-official`): skills de brainstorming,
  desenvolvimento orientado a subagentes, depuração sistemática e TDD.
- `ponytail`, do marketplace `DietrichGebert/ponytail`: injeta instruções de
  "modo dev preguiçoso" (YAGNI, biblioteca padrão primeiro, sem abstrações não
  solicitadas) via hooks de `SessionStart`, `SubagentStart` e
  `UserPromptSubmit`.
- `caveman`, do marketplace `JuliusBrussee/caveman`: modo de comunicação
  ultracomprimida, que corta tokens de saída falando de forma telegráfica. Usa
  hooks de `SessionStart` e `UserPromptSubmit`.

Os três empurram estilos diferentes ao mesmo tempo: `superpowers` pede TDD e
revisão por subagentes, enquanto `ponytail` e `caveman` pedem brevidade. Além
disso, `caveman` altera radicalmente o estilo de saída e pode entrar em conflito
com a instrução de responder em português. Se o comportamento ficar estranho,
desabilite um de cada vez em `enabledPlugins` para isolar a causa.

Duas consequências práticas:

- Os plugins carregam no início da sessão. Mudanças neste arquivo de settings só
  valem a partir da próxima sessão.
- Na primeira vez que abrir este repositório no CLI local, o Claude Code vai
  pedir para confirmar a confiança na pasta. O marketplace só é registrado
  depois disso.

## A preencher

As seções abaixo ficam vazias de propósito. Preencha conforme o projeto tomar
forma — um CLAUDE.md com informação inventada é pior que um incompleto.

### Propósito

<!-- O que este repositório guarda e para que serve. -->

### Stack e estrutura

<!-- Linguagem, framework, organização das pastas. -->

### Comandos

<!-- Como instalar dependências, rodar, testar e lintar. -->

### Convenções

<!-- Estilo de código, padrão de commits, fluxo de branches. -->
