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
