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

// The deletion channel promised in the consent text must actually be reachable.
// LGPD: a right the person cannot exercise is worse than no promise at all, so
// the suite stays red while the address is a placeholder.
const BLOQUEIO = 'this page cannot be published until a real deletion contact '
  + 'replaces the placeholder in the consent text';
const enderecos = (await page.textContent('label[for="consent"]'))
  .match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || [];
assert.ok(enderecos.length > 0,
  `consent text carries no reachable deletion address — ${BLOQUEIO}`);
// A shouted run of capitals, or a stand-in word: either marks a stand-in.
// The uppercase test is case-sensitive on purpose — under /i it matched
// any three letters, and so rejected every real address too.
const generico = enderecos.find(a =>
  /[A-Z]{3,}/.test(a) || /aqui|dominio|exemplo|example|todo|seudominio/i.test(a));
assert.ok(!generico, `deletion contact is still a placeholder ("${generico}") — ${BLOQUEIO}`);

// The submit posts exactly two fields, and nothing else.
const enviados = [];
await page.route('**/endpoint-de-teste', route => {
  enviados.push(JSON.parse(route.request().postData() || '{}'));
  route.fulfill({ status: 200, body: '{"ok":true}' });
});
// Playwright only intercepts a file:// page's requests when the route was
// registered before that page loaded, so reload after registering each route.
// Without the reload the POST dies as a file:// read and the route never fires.
await page.goto(PAGE);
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
// Playwright only intercepts a file:// page's requests when the route was
// registered before that page loaded, so reload after registering each route.
// Without the reload the POST dies as a file:// read and the route never fires.
await page.goto(PAGE);
await page.evaluate(() => { window.LUME_COUNTER = '/contador-de-teste'; });
await page.click('#genero-mulher');
await page.waitForTimeout(300);

assert.strictEqual(contagens.length, 1, 'counter posted once');
assert.deepStrictEqual(Object.keys(contagens[0]), ['bucket'],
  'counter payload must be only {bucket} — never the e-mail');
assert.ok(!JSON.stringify(contagens[0]).includes('@'), 'counter must not carry an e-mail');

console.log('form: all assertions passed');
await browser.close();
