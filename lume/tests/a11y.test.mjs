// lume/tests/a11y.test.mjs
import { chromium } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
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
//
// These four are a transcription of the spec's table, not the contrast gate:
// they compare literals against each other, so changing --ink-2 in style.css
// to a failing value leaves all four green. The real gates are axe's
// `color-contrast` rule below and the palette pin in privacy.test.mjs.
assert.ok(razao('#FBFAF7', '#1C1A17') >= 4.5, 'ink on base');
assert.ok(razao('#FBFAF7', '#57514A') >= 4.5, 'secondary ink on base');
assert.ok(razao('#FBFAF7', '#7D2E40') >= 4.5, 'accent on base');
assert.ok(razao('#7D2E40', '#FFFFFF') >= 4.5, 'white on accent');

for (const largura of [360, 768, 1280]) {
  // axe's finishRun opens a second page in the same context, which a
  // browser.newPage() context refuses — so go through an explicit context.
  const context = await browser.newContext({ viewport: { width: largura, height: 900 } });
  const page = await context.newPage();
  await page.goto(PAGE);

  const rola = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  assert.strictEqual(rola, false, `no horizontal scroll at ${largura}px`);

  const r = await new AxeBuilder({ page }).analyze();
  const graves = r.violations.filter(v => ['serious', 'critical'].includes(v.impact));
  assert.deepStrictEqual(graves.map(v => v.id), [], `axe violations at ${largura}px`);

  await page.close();
  await context.close();
}

// No banned typeface.
//
// Two defects in reading this off document.styleSheets, both found the hard
// way: under file:// Chromium refuses cssRules with a SecurityError, so the
// try/catch swallowed everything and the check passed on an empty string;
// and matching the bare substring "inter" in raw CSS also hits "pointer".
// So: read the source, look only at declarations that can name a typeface,
// and match whole words. The computed stacks are checked in the browser too,
// which is what the reader actually gets.
const source = (readFileSync(new URL('../style.css', import.meta.url), 'utf8')
  + readFileSync(new URL('../index.html', import.meta.url), 'utf8'))
  .replace(/\/\*[\s\S]*?\*\//g, ' '); // comments would hide the declaration after them
const declared = [...source.matchAll(/(?:^|[;{])\s*(?:font|font-family|--[\w-]+)\s*:([^;}]*)/gi)]
  .map(m => m[1]).join(' | ').toLowerCase();
assert.ok(declared.split('|').length >= 2, 'no font declarations found — the check would be vacuous');

const context = await browser.newContext();
const page = await context.newPage();
await page.goto(PAGE);
const used = await page.evaluate(() => ['body', 'h1', 'h2', 'button', 'input']
  .map(s => getComputedStyle(document.querySelector(s)).fontFamily).join(' | ').toLowerCase());

for (const [face, pattern] of [['Inter', /\binter\b/], ['Space Grotesk', /\bspace grotesk\b/]]) {
  assert.ok(!pattern.test(declared), `${face} is banned — declared in ${declared}`);
  assert.ok(!pattern.test(used), `${face} is banned — used in ${used}`);
}

console.log('a11y: all assertions passed');
await browser.close();
