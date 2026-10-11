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
