// lume/tests/app-conversa.test.mjs — realtime chat, dedupe, XSS, block, report.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { scenario, screen, calls, expectAviso, PERFIL } from './app/harness.mjs';

const NAO_FOI = 'Não foi possível fazer isso agora.';
const ABERTO = { match_id: 3, user_id: 'u-caio', nickname: 'Caio', age: 33, answer_trust: 'a', answer_conversation: 'b', answer_sunday: 'c', i_want_chat: true, chat_open: true };
const FECHADO = { ...ABERTO, match_id: 2, chat_open: false };
const MSGS = { 3: [
  { id: 1, match_id: 3, sender: 'u-caio', body: 'Oi, Ana', created_at: '2026-10-11T10:00:00Z' },
  { id: 2, match_id: 3, sender: 'u-ana', body: 'Oi!', created_at: '2026-10-11T10:01:00Z' },
] };
const base = { profile: PERFIL, matches: [ABERTO, FECHADO], messages: MSGS };
const count = page => page.$$eval('#mensagens li', l => l.length);

await scenario('loads, receives, dedupes, sends, reconnects, leaves', { state: base, hash: '#conversa/3' }, async ({ page }) => {
  await screen(page, 'conversa');
  assert.equal(await page.textContent('#conversa-nome'), 'Caio');
  await page.waitForFunction(() => document.querySelectorAll('#mensagens li').length === 2);
  assert.deepEqual(await page.$$eval('#mensagens li', l => l.map(x => [x.className, x.textContent])),
    [['outra', 'Caio: Oi, Ana'], ['minha', 'Você: Oi!']]);

  const evil = { id: 3, match_id: 3, sender: 'u-caio', body: '<img src=x onerror="window.__xss=1">', created_at: '' };
  await page.evaluate(m => window.__FAKE.push(3, m), evil);
  await page.waitForFunction(() => document.querySelectorAll('#mensagens li').length === 3);
  await page.evaluate(m => window.__FAKE.push(3, m), evil);
  await page.waitForTimeout(200);
  assert.equal(await count(page), 3, 'a repeated message id is shown once');
  assert.equal(await page.$$eval('#mensagens img', x => x.length), 0, 'message bodies are text, never HTML');
  assert.equal(await page.evaluate(() => window.__xss), undefined);

  await page.fill('#texto', 'Tudo bem?');
  await page.click('#form-mensagem button');
  await page.waitForFunction(() => document.querySelectorAll('#mensagens li').length === 4);
  assert.equal(await page.inputValue('#texto'), '');
  assert.deepEqual((await calls(page)).filter(c => c[0] === 'send'), [['send', 3, 'Tudo bem?']]);

  await page.evaluate(() => window.__FAKE.status(3, 'SUBSCRIBED'));
  await page.waitForFunction(() => window.__FAKE.calls.some(c => c[0] === 'messages' && c[2] === 4));

  await page.click('nav a[href="#matches"]');
  await screen(page, 'matches');
  assert.ok((await calls(page)).some(c => c[0] === 'unsubscribe' && c[1] === 3));
});

await scenario('closed chat sends you back', { state: base, hash: '#conversa/2' }, async ({ page }) => {
  await screen(page, 'matches');
  await expectAviso(page, NAO_FOI);
  assert.ok(!(await calls(page)).some(c => c[0] === 'subscribe'));
});

await scenario('block', { state: base, hash: '#conversa/3' }, async ({ page }) => {
  await screen(page, 'conversa');
  await page.click('#bloquear');
  await screen(page, 'matches');
  await expectAviso(page, 'Pessoa bloqueada.');
  assert.deepEqual((await calls(page)).filter(c => c[0] === 'block'), [['block', 'u-caio']]);
});

await scenario('report', { state: base, hash: '#conversa/3' }, async ({ page }) => {
  await screen(page, 'conversa');
  assert.equal(await page.isVisible('#form-denuncia'), false);
  await page.click('#denunciar');
  await page.waitForSelector('#form-denuncia:not([hidden])');
  await page.click('#form-denuncia button');
  await expectAviso(page, 'Descreva o que aconteceu.');
  await page.fill('#motivo', 'Mensagens insistentes.');
  await page.click('#form-denuncia button');
  await screen(page, 'matches');
  await expectAviso(page, 'Denúncia enviada. Você não verá mais essa pessoa.');
  assert.deepEqual((await calls(page)).filter(c => c[0] === 'report'), [['report', 3, 'Mensagens insistentes.']]);
});

await scenario('revisiting a conversation keeps one subscription and no duplicates', { state: base, hash: '#conversa/3' }, async ({ page }) => {
  await screen(page, 'conversa');
  await page.waitForFunction(() => document.querySelectorAll('#mensagens li').length === 2);
  await page.click('nav a[href="#matches"]');
  await screen(page, 'matches');
  await page.evaluate(() => { location.hash = '#conversa/3'; });
  await screen(page, 'conversa');
  await page.waitForFunction(() => document.querySelectorAll('#mensagens li').length === 2);
  await page.waitForTimeout(300);
  const c = await calls(page);
  const n = name => c.filter(x => x[0] === name && x[1] === 3).length;
  assert.equal(n('subscribe') - n('unsubscribe'), 1, 'exactly one active subscription');
  assert.equal(await count(page), 2, 'messages are not duplicated');
});

await scenario('nothing from a previous conversation remains', { state: base, hash: '#conversa/3' }, async ({ page }) => {
  await screen(page, 'conversa');
  await page.fill('#texto', 'rascunho');
  await page.click('#denunciar');
  await page.fill('#motivo', 'motivo antigo');
  await page.click('nav a[href="#matches"]');
  await screen(page, 'matches');
  await page.evaluate(() => { location.hash = '#conversa/3'; });
  await screen(page, 'conversa');
  assert.equal(await page.inputValue('#texto'), '');
  assert.equal(await page.inputValue('#motivo'), '');
});

await scenario('a send refused by the server reloads server state', { state: base, hash: '#conversa/3' }, async ({ page }) => {
  await screen(page, 'conversa');
  await page.waitForFunction(() => document.querySelectorAll('#mensagens li').length === 2);
  // The other person blocked meanwhile: the server refuses and the match is gone.
  await page.evaluate(() => {
    window.__FAKE.state.fail.send = 'x';
    window.__FAKE.state.matches = window.__FAKE.state.matches.filter(m => m.match_id !== 3);
  });
  await page.fill('#texto', 'oi?');
  await page.click('#form-mensagem button');
  await screen(page, 'matches');
  await expectAviso(page, NAO_FOI);
});

await scenario('a send that fails offline keeps the draft and the messages', { state: base, hash: '#conversa/3' }, async ({ page }) => {
  await screen(page, 'conversa');
  await page.waitForFunction(() => document.querySelectorAll('#mensagens li').length === 2);
  await page.fill('#texto', 'Rascunho');
  await page.evaluate(() => { window.__FAKE.state.fail.send = 'rede'; window.__FAKE.state.fail.myMatches = 'rede'; });
  await page.click('#form-mensagem button');
  await expectAviso(page, NAO_FOI);
  await screen(page, 'conversa');
  assert.equal(await page.inputValue('#texto'), 'Rascunho');
  assert.equal(await count(page), 2);
});

await scenario('a failed send with the chat still open keeps the draft', { state: base, hash: '#conversa/3' }, async ({ page }) => {
  await screen(page, 'conversa');
  await page.waitForFunction(() => document.querySelectorAll('#mensagens li').length === 2);
  await page.fill('#texto', 'Rascunho');
  await page.evaluate(() => { window.__FAKE.state.fail.send = 'servidor'; });
  await page.click('#form-mensagem button');
  await expectAviso(page, NAO_FOI);
  assert.equal(await page.inputValue('#texto'), 'Rascunho');
  assert.equal(await count(page), 2);
});

// Slow myMatches so the visit is still loading when the user leaves.
const FAKE = await readFile(new URL('./app/fake-api.js', import.meta.url), 'utf8');
const SLOW = {
  'js/fake-api.js': FAKE,
  'js/api.js': `export * from './fake-api.js';
import { myMatches as real } from './fake-api.js';
export async function myMatches() { await new Promise(r => setTimeout(r, 400)); return real(); }`,
};
await scenario('a double-clicked report is sent once', {
  state: base, hash: '#conversa/3',
  overrides: {
    'js/fake-api.js': FAKE,
    'js/api.js': `export * from './fake-api.js';
import { report as real } from './fake-api.js';
export async function report(...a) { await new Promise(r => setTimeout(r, 300)); return real(...a); }`,
  },
}, async ({ page }) => {
  await screen(page, 'conversa');
  await page.click('#denunciar');
  await page.fill('#motivo', 'Mensagens insistentes.');
  await page.dblclick('#form-denuncia button');
  await screen(page, 'matches');
  await page.waitForTimeout(500);
  assert.equal((await calls(page)).filter(c => c[0] === 'report').length, 1);
});

await scenario('leaving while the visit is still loading never subscribes', { state: base, hash: '#matches', overrides: SLOW }, async ({ page }) => {
  await screen(page, 'matches');
  await page.waitForTimeout(600);
  await page.evaluate(() => { location.hash = '#conversa/3'; });
  await page.waitForTimeout(100);
  await page.evaluate(() => { location.hash = '#matches'; });
  await page.waitForTimeout(900);
  assert.ok(!(await calls(page)).some(c => c[0] === 'subscribe'), 'a stale visit does not subscribe');
  assert.equal(await page.textContent('#conversa-nome'), 'Conversa');
});

console.log('app-conversa: all assertions passed');
