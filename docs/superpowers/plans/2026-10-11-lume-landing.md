# Lume Landing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a single static page that explains demisexuality, captures e-mail plus city, and proves — by automated test — that it never collects more than that.

**Architecture:** One hand-written HTML file, one CSS file, one small JS file for form validation. No framework, no build step, no backend, no database. Tests run Playwright against the built file. The privacy rules from the spec are enforced by tests that fail if a future edit adds a field, a tracker, or a third-party request.

**Tech Stack:** HTML, CSS, vanilla JS. Playwright + Chromium at `/opt/pw-browsers/chromium` for tests, imported by absolute path from `/opt/node22/lib/node_modules/playwright/index.mjs`. Node 22 as test runner. `@axe-core/playwright` for accessibility, loaded from npm.

**Spec:** `docs/superpowers/specs/2026-10-11-lume-validacao-design.md`

## Global Constraints

- **Collect only e-mail and city.** No name, age, gender, phone, photo, orientation, or precise location in the form. This is enforced by a test, not by discipline.
- **Gender question is optional and anonymous** — a separate control that posts to an aggregate counter, never joined to the e-mail.
- **No third-party requests at page load.** No Google Fonts, no analytics script, no CDN. Fonts are self-hosted or system stack. Enforced by a test that fails on any cross-origin request.
- **Consent is specific and visible**, not a generic terms checkbox, per LGPD Art. 11.
- **Palette, exact values:** base `#FBFAF7`, ink `#1C1A17`, secondary ink `#57514A`, accent `#7D2E40`. No other colours.
- **Contrast floors:** body text at least 4.5:1, accent on base at least 4.5:1, white on accent at least 4.5:1. Enforced by test.
- **Interface copy is Brazilian Portuguese.** Code, identifiers, comments and commit messages are English.
- **No typeface named Inter or Space Grotesk.**
- **Must hold at 360px width** with no horizontal page scroll.
- Brand name: **Lume**.

---

## File Structure

| File | Responsibility |
|---|---|
| `lume/index.html` | The page: structure and all Portuguese copy |
| `lume/style.css` | Tokens and layout. The only place colours are defined |
| `lume/form.js` | Client-side validation and submit handling |
| `lume/tests/privacy.test.mjs` | Enforces the data-minimisation and no-third-party rules |
| `lume/tests/a11y.test.mjs` | Contrast, axe audit, keyboard reachability |
| `lume/tests/form.test.mjs` | Validation behaviour |
| `lume/package.json` | Dev dependency on `@axe-core/playwright`; test scripts |

---

### Task 1: Page skeleton, tokens, and the privacy test that guards them

**Files:**
- Create: `lume/index.html`, `lume/style.css`, `lume/package.json`
- Test: `lume/tests/privacy.test.mjs`

**Interfaces:**
- Produces: a page served from `file://` with `<form id="waitlist">` containing exactly two required inputs, `#email` and `#city`; CSS custom properties `--base`, `--ink`, `--ink-2`, `--accent` on `:root`.

- [ ] **Step 1: Write the failing test**

```js
// lume/tests/privacy.test.mjs
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import assert from 'node:assert';
import { pathToFileURL } from 'node:url';

const PAGE = pathToFileURL(new URL('../index.html', import.meta.url).pathname).href;
const ALLOWED_FIELDS = ['email', 'city'];

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const page = await browser.newPage();

// Any request to a host other than the page itself is a privacy leak.
const external = [];
page.on('request', r => { if (!r.url().startsWith('file://')) external.push(r.url()); });

await page.goto(PAGE);

// 1. The form collects exactly the allowed fields, no more.
const names = await page.$$eval('#waitlist input, #waitlist select, #waitlist textarea',
  els => els.filter(e => e.type !== 'submit' && e.type !== 'checkbox').map(e => e.name));
assert.deepStrictEqual(names.sort(), [...ALLOWED_FIELDS].sort(),
  `form must collect exactly ${ALLOWED_FIELDS} — found ${names}`);

// 2. No field asks for anything the spec forbids.
const forbidden = ['nome', 'name', 'idade', 'age', 'telefone', 'phone', 'genero',
                   'gender', 'orientacao', 'orientation', 'cpf', 'foto', 'photo'];
const html = (await page.content()).toLowerCase();
for (const f of forbidden) {
  assert.ok(!html.includes(`name="${f}"`), `forbidden field present: ${f}`);
}

// 3. Zero third-party requests at load.
assert.deepStrictEqual(external, [], `page must make no external requests — found ${external}`);

// 4. Palette is exactly the four approved values.
const tokens = await page.evaluate(() => {
  const s = getComputedStyle(document.documentElement);
  return ['--base', '--ink', '--ink-2', '--accent'].map(t => s.getPropertyValue(t).trim().toUpperCase());
});
assert.deepStrictEqual(tokens, ['#FBFAF7', '#1C1A17', '#57514A', '#7D2E40']);

console.log('privacy: all assertions passed');
await browser.close();
```

- [ ] **Step 2: Run it and watch it fail**

Run: `cd lume && node tests/privacy.test.mjs`
Expected: FAIL — the file `index.html` does not exist yet.

- [ ] **Step 3: Write the minimum to pass**

Create `lume/index.html` with a `<head>` (charset, viewport, title "Lume", stylesheet link), a `<main>` wrapper, and a `<form id="waitlist">` holding exactly two labelled inputs: `<input id="email" name="email" type="email" required>` and `<input id="city" name="city" required>`, plus a submit button. No other input. No `<script src>` pointing anywhere external. No font link.

Create `lume/style.css` whose first rule is:

```css
:root{
  --base:#FBFAF7;
  --ink:#1C1A17;
  --ink-2:#57514A;
  --accent:#7D2E40;
}
body{background:var(--base);color:var(--ink);margin:0;}
```

Create `lume/package.json` with `{"name":"lume","private":true,"type":"module","scripts":{"test":"node tests/privacy.test.mjs && node tests/a11y.test.mjs && node tests/form.test.mjs"}}`.

- [ ] **Step 4: Run it and watch it pass**

Run: `cd lume && node tests/privacy.test.mjs`
Expected: `privacy: all assertions passed`

- [ ] **Step 5: Commit**

```bash
git add lume/
git commit -m "feat(lume): add landing skeleton with privacy guard tests"
```

---

### Task 2: Copy and semantic structure

**Files:**
- Modify: `lume/index.html`

**Interfaces:**
- Consumes: the skeleton from Task 1.
- Produces: headings `h1` and `h2` in document order; a section with `id="o-que-e"` explaining demisexuality.

- [ ] **Step 1: Write the failing test**

Append to `lume/tests/privacy.test.mjs`, before `browser.close()`:

```js
// 5. The page explains demisexuality before asking for anything.
const h1 = await page.textContent('h1');
assert.ok(h1 && h1.trim().length > 0, 'h1 must not be empty');

const explica = await page.$('#o-que-e');
assert.ok(explica, 'section #o-que-e must exist');
const texto = (await page.textContent('#o-que-e')).trim();
assert.ok(texto.length >= 200, `explanation must be substantial — got ${texto.length} chars`);

// The explanation comes before the form in document order.
const ordem = await page.evaluate(() => {
  const e = document.querySelector('#o-que-e'), f = document.querySelector('#waitlist');
  return e.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING ? 'antes' : 'depois';
});
assert.strictEqual(ordem, 'antes', 'explanation must precede the form');

// Exactly one h1.
assert.strictEqual((await page.$$('h1')).length, 1, 'exactly one h1');
```

- [ ] **Step 2: Run it and watch it fail**

Run: `cd lume && node tests/privacy.test.mjs`
Expected: FAIL — `section #o-que-e must exist`.

- [ ] **Step 3: Write the copy**

Write the four blocks the spec requires, in Portuguese, in this order:

1. `<h1>` with the name and a one-line promise.
2. `<section id="o-que-e">` explaining demisexuality in plain language — attraction that appears only after an emotional bond forms. At least 200 characters. No clinical tone, no diagnosis framing. This section is what people forward to friends.
3. A two-sentence, honest statement of what Lume will be. Promise nothing not yet built.
4. The form, then one line saying what happens next: an invitation when the city opens.

- [ ] **Step 4: Run it and watch it pass**

Run: `cd lume && node tests/privacy.test.mjs`
Expected: `privacy: all assertions passed`

- [ ] **Step 5: Commit**

```bash
git add lume/index.html
git commit -m "feat(lume): add page copy explaining demisexuality"
```

---

### Task 3: Form validation and LGPD consent

**Files:**
- Create: `lume/form.js`
- Modify: `lume/index.html`, `lume/style.css`
- Test: `lume/tests/form.test.mjs`

**Interfaces:**
- Consumes: `#waitlist`, `#email`, `#city` from Task 1.
- Produces: `window.lumeValidate(email, city)` returning `{ok: boolean, erro: string|null}`; a required consent checkbox `#consent`; a status region `#status` with `role="status"`.

- [ ] **Step 1: Write the failing test**

```js
// lume/tests/form.test.mjs
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import assert from 'node:assert';
import { pathToFileURL } from 'node:url';

const PAGE = pathToFileURL(new URL('../index.html', import.meta.url).pathname).href;
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const page = await browser.newPage();
await page.goto(PAGE);

const v = (e, c) => page.evaluate(([e, c]) => window.lumeValidate(e, c), [e, c]);

assert.strictEqual((await v('', 'São Paulo')).ok, false, 'empty e-mail must fail');
assert.strictEqual((await v('semarroba', 'São Paulo')).ok, false, 'malformed e-mail must fail');
assert.strictEqual((await v('a@b.com', '')).ok, false, 'empty city must fail');
assert.strictEqual((await v('a@b.com', 'São Paulo')).ok, true, 'valid pair must pass');
assert.strictEqual((await v('  a@b.com  ', ' São Paulo ')).ok, true, 'must trim whitespace');

// Every failure explains itself in Portuguese; no generic "erro".
const msg = (await v('semarroba', 'São Paulo')).erro;
assert.ok(msg && msg.length > 10 && !/^erro$/i.test(msg), `message must be useful — got "${msg}"`);

// Consent is required and unchecked by default.
const consent = await page.$('#consent');
assert.ok(consent, '#consent checkbox must exist');
assert.strictEqual(await consent.isChecked(), false, 'consent must start unchecked');
assert.strictEqual(await consent.getAttribute('required'), '', 'consent must be required');

// The consent label names what is collected and why — not a generic terms link.
const label = (await page.textContent('label[for="consent"]')).toLowerCase();
for (const termo of ['e-mail', 'cidade', 'excluir']) {
  assert.ok(label.includes(termo), `consent text must mention "${termo}"`);
}

// Status region exists for screen readers.
const status = await page.$('#status');
assert.ok(status, '#status must exist');
assert.strictEqual(await status.getAttribute('role'), 'status');

console.log('form: all assertions passed');
await browser.close();
```

- [ ] **Step 2: Run it and watch it fail**

Run: `cd lume && node tests/form.test.mjs`
Expected: FAIL — `window.lumeValidate is not a function`.

- [ ] **Step 3: Implement**

Create `lume/form.js`:

```js
'use strict';
function lumeValidate(email, city) {
  var e = String(email == null ? '' : email).trim();
  var c = String(city == null ? '' : city).trim();
  if (!e) return { ok: false, erro: 'Escreva seu e-mail para entrar na lista.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) {
    return { ok: false, erro: 'Esse e-mail parece incompleto. Confira se tem @ e o domínio.' };
  }
  if (!c) return { ok: false, erro: 'Diga sua cidade para avisarmos quando abrirmos aí.' };
  return { ok: true, erro: null };
}
window.lumeValidate = lumeValidate;
```

Wire the submit handler in the same file: on submit, prevent default, run `lumeValidate`, and on failure write `erro` into `#status` without submitting. On success, leave the actual send to Task 5 — for now write a success message into `#status`.

In `index.html`, add before `</body>`: `<script src="form.js"></script>`. Add the consent checkbox with a label that states, in Portuguese, exactly what is collected (e-mail and city), what it is used for (an invitation when the city opens), and how to ask for deletion. Add `<p id="status" role="status" aria-live="polite"></p>`.

- [ ] **Step 4: Run it and watch it pass**

Run: `cd lume && node tests/form.test.mjs`
Expected: `form: all assertions passed`

- [ ] **Step 5: Commit**

```bash
git add lume/
git commit -m "feat(lume): add form validation and specific LGPD consent"
```

---

### Task 4: Visual identity and accessibility

**Files:**
- Modify: `lume/style.css`
- Create: `lume/tests/a11y.test.mjs`
- Modify: `lume/package.json`

**Interfaces:**
- Consumes: tokens from Task 1, markup from Tasks 2 and 3.
- Produces: a styled page passing axe with no serious or critical violations.

- [ ] **Step 1: Write the failing test**

```js
// lume/tests/a11y.test.mjs
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import { AxeBuilder } from '@axe-core/playwright';
import assert from 'node:assert';
import { pathToFileURL } from 'node:url';

const PAGE = pathToFileURL(new URL('../index.html', import.meta.url).pathname).href;
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });

function luminancia(hex) {
  const s = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  return 0.2126 * s(parseInt(hex.slice(1, 3), 16))
       + 0.7152 * s(parseInt(hex.slice(3, 5), 16))
       + 0.0722 * s(parseInt(hex.slice(5, 7), 16));
}
function razao(a, b) {
  const x = Math.max(luminancia(a), luminancia(b)), y = Math.min(luminancia(a), luminancia(b));
  return (x + 0.05) / (y + 0.05);
}

// Contrast floors from the spec, computed not estimated.
assert.ok(razao('#FBFAF7', '#1C1A17') >= 4.5, 'ink on base');
assert.ok(razao('#FBFAF7', '#57514A') >= 4.5, 'secondary ink on base');
assert.ok(razao('#FBFAF7', '#7D2E40') >= 4.5, 'accent on base');
assert.ok(razao('#7D2E40', '#FFFFFF') >= 4.5, 'white on accent');

for (const largura of [360, 768, 1280]) {
  const page = await browser.newPage({ viewport: { width: largura, height: 900 } });
  await page.goto(PAGE);

  const rola = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  assert.strictEqual(rola, false, `no horizontal scroll at ${largura}px`);

  const r = await new AxeBuilder({ page }).analyze();
  const graves = r.violations.filter(v => ['serious', 'critical'].includes(v.impact));
  assert.deepStrictEqual(graves.map(v => v.id), [], `axe violations at ${largura}px`);

  await page.close();
}

// No banned typeface.
const page = await browser.newPage();
await page.goto(PAGE);
const css = await page.evaluate(() => [...document.styleSheets]
  .flatMap(s => { try { return [...s.cssRules].map(r => r.cssText); } catch { return []; } }).join(' ').toLowerCase());
assert.ok(!css.includes('inter'), 'Inter is banned');
assert.ok(!css.includes('space grotesk'), 'Space Grotesk is banned');

console.log('a11y: all assertions passed');
await browser.close();
```

- [ ] **Step 2: Install the dependency and run the failing test**

Run: `cd lume && npm install --save-dev @axe-core/playwright && node tests/a11y.test.mjs`
Expected: FAIL — axe reports violations on the unstyled page, or horizontal scroll at 360px.

- [ ] **Step 3: Style the page**

Write `lume/style.css` using only the four tokens. Required:
- A type scale with a display face for `h1` and the name, a readable face for body. System stack or self-hosted only — no font CDN.
- Running text near 65 characters wide.
- Side padding of at least 16px at every width, set once on one wrapper, with vertical spacing via `padding-block`.
- The accent used sparingly: the submit button and at most one other element.
- A visible `:focus-visible` outline.
- `@media (prefers-reduced-motion: reduce)` neutralising transitions.
- A single-column layout that holds at 360px.

- [ ] **Step 4: Run it and watch it pass**

Run: `cd lume && node tests/a11y.test.mjs`
Expected: `a11y: all assertions passed`

- [ ] **Step 5: Commit**

```bash
git add lume/
git commit -m "feat(lume): add visual identity with verified contrast and a11y"
```

---

### Task 5: Submission and the anonymous gender counter

**Files:**
- Modify: `lume/form.js`, `lume/index.html`
- Modify: `lume/tests/form.test.mjs`

**Interfaces:**
- Consumes: `lumeValidate` from Task 3.
- Produces: a submit path posting `{email, city}` to the endpoint in `window.LUME_ENDPOINT`; a gender control posting only an aggregate, never joined to the e-mail.

- [ ] **Step 1: Write the failing test**

Append to `lume/tests/form.test.mjs`, before `browser.close()`:

```js
// The submit posts exactly two fields, and nothing else.
const enviados = [];
await page.route('**/endpoint-de-teste', route => {
  enviados.push(JSON.parse(route.request().postData() || '{}'));
  route.fulfill({ status: 200, body: '{"ok":true}' });
});
await page.evaluate(() => { window.LUME_ENDPOINT = '/endpoint-de-teste'; });

await page.fill('#email', 'pessoa@exemplo.com');
await page.fill('#city', 'São Paulo');
await page.check('#consent');
await page.click('#waitlist button[type=submit]');
await page.waitForTimeout(300);

assert.strictEqual(enviados.length, 1, 'exactly one submission');
assert.deepStrictEqual(Object.keys(enviados[0]).sort(), ['city', 'email'],
  `payload must carry only city and email — got ${Object.keys(enviados[0])}`);

// The gender counter never carries the e-mail.
const contagens = [];
await page.route('**/contador-de-teste', route => {
  contagens.push(JSON.parse(route.request().postData() || '{}'));
  route.fulfill({ status: 200, body: '{"ok":true}' });
});
await page.evaluate(() => { window.LUME_COUNTER = '/contador-de-teste'; });
await page.click('#genero-mulher');
await page.waitForTimeout(300);

assert.strictEqual(contagens.length, 1, 'counter posted once');
assert.deepStrictEqual(Object.keys(contagens[0]), ['bucket'],
  'counter payload must be only {bucket} — never the e-mail');
assert.ok(!JSON.stringify(contagens[0]).includes('@'), 'counter must not carry an e-mail');
```

- [ ] **Step 2: Run it and watch it fail**

Run: `cd lume && node tests/form.test.mjs`
Expected: FAIL — `exactly one submission` (the handler does not post yet).

- [ ] **Step 3: Implement**

In `form.js`, on a valid submit, `fetch(window.LUME_ENDPOINT, {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({email: e, city: c})})`. On success write a confirmation into `#status`; on network failure write a message that tells the person to try again, and never lose what they typed.

Add the optional gender control to `index.html`: three buttons (`#genero-mulher`, `#genero-homem`, `#genero-outro`) under a heading making clear the answer is optional and anonymous. Each posts `{bucket: 'mulher'|'homem'|'outro'}` to `window.LUME_COUNTER` and nothing else. The control is outside `<form id="waitlist">` so it can never be serialised with the e-mail.

- [ ] **Step 4: Run it and watch it pass**

Run: `cd lume && node tests/form.test.mjs`
Expected: `form: all assertions passed`

- [ ] **Step 5: Run the whole suite and commit**

```bash
cd lume && npm test
git add lume/
git commit -m "feat(lume): add submission and anonymous gender counter"
```

---

## Self-Review

**Spec coverage.** Explanation of demisexuality → Task 2. E-mail and city only → Task 1 (guard test) and Task 5 (payload test). Anonymous gender question → Task 5. Specific LGPD consent → Task 3. Palette with verified contrast → Tasks 1 and 4. No third-party requests → Task 1. Static architecture with no backend → Task 1. 360px → Task 4. Success criteria and the six-week plan are operational, not code, and correctly have no task.

**Placeholder scan.** No TBD, no "handle edge cases", no "similar to Task N". Every test step carries runnable code; every command is literal.

**Type consistency.** `lumeValidate(email, city)` returns `{ok, erro}` in Tasks 3 and 5 alike. Ids `#waitlist`, `#email`, `#city`, `#consent`, `#status` are spelled identically everywhere. `window.LUME_ENDPOINT` and `window.LUME_COUNTER` appear only in Task 5. Token names `--base/--ink/--ink-2/--accent` match between Tasks 1 and 4.

**One gap accepted deliberately:** the form endpoint is a third-party service chosen at deploy time, so the tests exercise it through a route interceptor rather than the real host. The privacy test's zero-external-request rule covers page load, not submission — a submission by definition leaves the browser.
