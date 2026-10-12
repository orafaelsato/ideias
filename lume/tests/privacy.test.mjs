// lume/tests/privacy.test.mjs
import { chromium } from 'playwright';
import assert from 'node:assert';
import { pathToFileURL } from 'node:url';

const PAGE = pathToFileURL(new URL('../index.html', import.meta.url).pathname).href;
const ALLOWED_FIELDS = ['email', 'city'];

// channel:'chromium' asks for the full browser instead of the headless shell
// playwright now defaults to: the shell does not intercept a file:// page's
// fetch, so the submission test would fail for the wrong reason. CHROMIUM
// overrides the binary where the container ships its own copy.
const browser = await chromium.launch({
  channel: 'chromium',
  executablePath: process.env.CHROMIUM || undefined
});
const page = await browser.newPage();

// Any request to a host other than the page itself is a privacy leak.
const external = [];
page.on('request', r => { if (!r.url().startsWith('file://')) external.push(r.url()); });

await page.goto(PAGE);

// 1. The form collects exactly the allowed fields, no more.
//
// Exempt the one known checkbox by id, never the checkbox *type*: a type
// exemption let `<input type="checkbox" name="identidade_mulher">` through,
// and a checkbox is the natural control for exactly the field the spec
// forbids hardest.
const names = await page.$$eval('#waitlist input, #waitlist select, #waitlist textarea',
  els => els.filter(e => e.id !== 'consent' && e.type !== 'submit').map(e => e.name));
assert.deepStrictEqual(names.sort(), [...ALLOWED_FIELDS].sort(),
  `form must collect exactly ${ALLOWED_FIELDS} — found ${names}`);

// 2. No field asks for anything the spec forbids.
const forbidden = ['nome', 'name', 'idade', 'age', 'telefone', 'phone', 'genero',
                   'gender', 'orientacao', 'orientation', 'cpf', 'foto', 'photo'];
const html = (await page.content()).toLowerCase();
for (const f of forbidden) {
  assert.ok(!html.includes(`name="${f}"`), `forbidden field present: ${f}`);
}

// 3. Zero third-party requests — including the deferred ones, which is how a
// real analytics tag installs itself. Two seconds covers every realistic tag;
// an arbitrarily deferred request cannot be caught here and should not be
// chased.
await page.waitForTimeout(2000);
assert.deepStrictEqual(external, [], `page must make no external requests — found ${external}`);

// 4. Palette is exactly the four approved values.
const tokens = await page.evaluate(() => {
  const s = getComputedStyle(document.documentElement);
  return ['--base', '--ink', '--ink-2', '--accent'].map(t => s.getPropertyValue(t).trim().toUpperCase());
});
assert.deepStrictEqual(tokens, ['#FBFAF7', '#1C1A17', '#57514A', '#7D2E40']);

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

console.log('privacy: all assertions passed');
await browser.close();
