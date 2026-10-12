// lume/tests/form.test.mjs
import { chromium } from 'playwright';
import assert from 'node:assert';
import { pathToFileURL } from 'node:url';

const PAGE = pathToFileURL(new URL('../index.html', import.meta.url).pathname).href;
// channel:'chromium' asks for the full browser instead of the headless shell
// playwright now defaults to: the shell does not intercept a file:// page's
// fetch, so the submission test would fail for the wrong reason. CHROMIUM
// overrides the binary where the container ships its own copy.
const browser = await chromium.launch({
  channel: 'chromium',
  executablePath: process.env.CHROMIUM || undefined
});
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
assert.ok(await page.$eval('#consent', e => e.hasAttribute('required')),
  'consent must be required');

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
const ehPlaceholder = v =>
  /[A-Z]{3,}/.test(v) || /aqui|dominio|exemplo|example|todo|seudominio/i.test(v);
const generico = enderecos.find(ehPlaceholder);
assert.ok(!generico, `deletion contact is still a placeholder ("${generico}") — ${BLOQUEIO}`);

// The page must carry the two endpoint slots itself, filled in with something
// real. Read before any injection below, so this measures the shipped page and
// not the harness: when they were absent the page posted to /undefined, and a
// host with an SPA catch-all answers 200, so the person was told they had
// joined a list that recorded nothing.
const CONFIG = 'this page cannot be published until the real form endpoints '
  + 'replace the placeholders in index.html';
const definidos = await page.evaluate(() => ({
  LUME_ENDPOINT: window.LUME_ENDPOINT, LUME_COUNTER: window.LUME_COUNTER
}));
for (const nome of ['LUME_ENDPOINT', 'LUME_COUNTER']) {
  const valor = definidos[nome];
  assert.ok(typeof valor === 'string' && valor.length > 0,
    `the page itself must define window.${nome} — got ${valor}; ${CONFIG}`);
  assert.ok(!ehPlaceholder(valor),
    `window.${nome} is still a placeholder ("${valor}") — ${CONFIG}`);
}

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

// The consent gate is the only thing making this collection lawful, and
// novalidate means the `required` attribute enforces nothing — so the gate is
// plain JavaScript and has to be tested as such.
await page.goto(PAGE);
await page.evaluate(() => { window.LUME_ENDPOINT = '/endpoint-de-teste'; });
await page.fill('#email', 'pessoa@exemplo.com');
await page.fill('#city', 'São Paulo');   // consent deliberately left unchecked
await page.click('#waitlist button[type=submit]');
await page.waitForTimeout(300);

assert.strictEqual(enviados.length, 1, 'no POST without consent');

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

console.log('form: all assertions passed');
await browser.close();
