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

The repository holds:

```
README.md             # title only
CLAUDE.md             # this file
.claude/              # Claude Code settings and the plugin install hook
docs/superpowers/     # specs and implementation plans
lume/                 # Lume: waitlist landing (root) and app (app/, supabase/)
```

Lume is the only project so far.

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

## Project

### Purpose

Lume: a dating app for demisexual people in Brazil, designed around women's
safety. `lume/` holds the waitlist landing that validates demand and the first
invite-only app slice for up to 10 people.

### Stack and structure

- `lume/index.html`, `form.js`, `style.css`: static waitlist landing.
- `lume/app/`: no-build PWA, native ES modules. `js/api.js` is the only module
  that talks to Supabase; `vendor/supabase.js` is supabase-js 2.116.0 bundled
  with esbuild (regenerate, never hand-edit).
- `lume/supabase/migrations/`: all authorization lives here, as RLS policies
  and security definer functions.
- `lume/supabase/functions/avisar-denuncia/`: Deno Edge Function.

### Commands

From `lume/`:

- `npm run test:db` — SQL tests on a throwaway local Postgres 16 with a Supabase shim.
- `npm run test:fn` — Edge Function handler test.
- `npm run test:app` — Playwright tests of the app against an in-memory fake API.
- `npm run test:landing` — landing tests. `form` fails on purpose until the
  four placeholders in `lume/index.html` are replaced.
- `npm test` — all of the above.

### Conventions

- Every new permission is an RLS policy or SQL function plus a SQL test that
  tries to bypass it. The UI is never the only barrier.
- User-facing strings are Portuguese; Lume specs and the owner guide are
  Portuguese too, as a deliberate exception to the English rule.
- Render data with `textContent`, never `innerHTML`.
- Internal SQL helpers live in schema `private`;
  `lume/supabase/tests/api_surface.test.sql` pins the exact client-callable
  functions. Update it whenever the API changes.
