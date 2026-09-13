# ideias

## Language

Work in English, report in Brazilian Portuguese.

- **Chat replies to the user**: Brazilian Portuguese.
- **Everything committed to the repository**: English. That covers commit
  messages, pull request titles and descriptions, code, identifiers, code
  comments, and documentation — this file included.

Read English sources directly; do not translate them just to work with them.
Translate at the last step, when reporting back.

## Repository state

This repository is at its very beginning. It currently holds only:

```
README.md             # title only
CLAUDE.md             # this file
.claude/settings.json # Claude Code marketplaces and plugins
```

There is no code, no dependencies, no build, no tests, and no linter. No
language has been chosen yet. Do not assume a stack exists — if a task depends
on one, ask before deciding alone.

## Claude Code plugins

`.claude/settings.json` registers four marketplaces and enables one plugin from
each:

- `superpowers`, from Anthropic's official marketplace
  (`anthropics/claude-plugins-official`): skills for brainstorming,
  subagent-driven development, systematic debugging, and TDD.
- `ponytail`, from `DietrichGebert/ponytail`: injects "lazy senior dev mode"
  instructions (YAGNI, stdlib first, no unrequested abstractions) through
  `SessionStart`, `SubagentStart`, and `UserPromptSubmit` hooks.
- `caveman`, from `JuliusBrussee/caveman`: ultra-compressed communication mode
  that cuts output tokens by speaking telegraphically. Uses `SessionStart` and
  `UserPromptSubmit` hooks.
- `aia-harness`, from `leandro-plugins-registry`
  (repo `leandrosilvaferreira/claude-plugins-registry`): scans a project and
  scaffolds a full Claude Code harness — hooks, skills, agents, rules, settings,
  MCPs, worktree config, and per-domain CLAUDE.md files. Its `SessionStart` hook
  shells out to the `claude` binary and runs `plugin marketplace update` plus
  `plugin update`, so this plugin **updates itself without asking**. Its
  `/aia-harness:init` command generates files in the project and can overwrite
  this file and `.claude/settings.json` — run it deliberately, on a clean git
  tree, and review the diff.

These push competing styles at the same time: `superpowers` asks for TDD and
subagent review, while `ponytail` and `caveman` ask for brevity. `caveman` also
reshapes output style aggressively and may fight the Portuguese reporting rule
above. If behavior gets strange, disable them one at a time in `enabledPlugins`
to isolate the cause.

Two practical consequences:

- Plugins load at session start. Changes to the settings file only take effect
  from the next session on.
- The first time this repository is opened in the local CLI, Claude Code asks
  you to trust the folder. Marketplaces are only registered after that.

## To be filled in

The sections below are intentionally empty. Fill them in as the project takes
shape — a CLAUDE.md with invented information is worse than an incomplete one.

### Purpose

<!-- What this repository holds and what it is for. -->

### Stack and structure

<!-- Language, framework, directory layout. -->

### Commands

<!-- How to install dependencies, run, test, and lint. -->

### Conventions

<!-- Code style, commit format, branching flow. -->
