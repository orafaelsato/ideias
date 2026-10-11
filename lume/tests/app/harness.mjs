// Opens lume/app on a routed origin. https:// makes the page a secure
// context (crypto.subtle, like production); nothing goes to the network.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const LUME = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const APP = path.join(LUME, 'app');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json' };
const TEST_CONFIG = "window.LUME_SUPABASE_URL = 'https://teste.supabase.co'\nwindow.LUME_SUPABASE_ANON_KEY = 'chave-anon-de-teste'\n";

export const ORIGIN = 'https://lume.test';
export const PERFIL = {
  id: 'u-ana', nickname: 'Ana', birth_year: 1995, gender: 'mulher', interested_in: ['homem'],
  answer_trust: 'Confio devagar.', answer_conversation: 'Uma na praia.', answer_sunday: 'Café e livro.',
  has_photo: true, status: 'ativo',
};

export async function openApp({ state = {}, configured = true, realApi = false, hash = '', bypassCSP = false, overrides = {}, before } = {}) {
  const browser = await chromium.launch({ channel: 'chromium', executablePath: process.env.CHROMIUM || undefined });
  const context = await browser.newContext({ bypassCSP });
  const page = await context.newPage();
  const requests = [];
  const errors = [];
  page.on('request', r => requests.push(r.url()));
  page.on('pageerror', e => errors.push(e.message));
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== ORIGIN) return route.abort();
    const rel = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    if (rel in overrides) {
      return route.fulfill({ contentType: 'text/javascript', body: overrides[rel] });
    }
    if (rel === 'config.js' && configured) {
      return route.fulfill({ contentType: 'text/javascript', body: TEST_CONFIG });
    }
    const file = rel === 'js/api.js' && !realApi
      ? path.join(LUME, 'tests/app/fake-api.js')
      : path.join(APP, rel);
    try {
      await route.fulfill({ contentType: TYPES[path.extname(file)] ?? 'application/octet-stream', body: await readFile(file) });
    } catch {
      await route.fulfill({ status: 404, body: '' });
    }
  });
  await page.addInitScript(s => { window.__FAKE_STATE = s; }, state);
  await before?.(context, page);
  await page.goto(ORIGIN + '/' + hash);
  return { browser, context, page, requests, errors };
}

export async function scenario(name, opts, fn) {
  const app = await openApp(opts);
  try {
    await fn(app);
    assert.deepEqual(app.errors, [], 'uncaught page errors');
  } catch (e) {
    e.message = `${name}: ${e.message}`;
    throw e;
  } finally {
    await app.browser.close();
  }
}

export async function screen(page, name) {
  await page.waitForSelector(`#tela-${name}:not([hidden])`, { timeout: 3000 });
  const visible = await page.$$eval('main > section', s => s.filter(x => !x.hidden).map(x => x.id));
  assert.deepEqual(visible, [`tela-${name}`], 'exactly one screen is visible');
}

export const calls = page => page.evaluate(() => window.__FAKE.calls);

export async function expectAviso(page, text) {
  await page.waitForFunction(t => {
    const a = document.querySelector('#aviso');
    return !a.hidden && a.textContent === t;
  }, text, { timeout: 3000 });
}
