// lume/tests/app-shell.test.mjs — config guard, routing, login, consent, offline.
import assert from 'node:assert/strict';
import { scenario, screen, calls, PERFIL, ORIGIN } from './app/harness.mjs';

const NAO_FOI = 'Não foi possível fazer isso agora.';

await scenario('unconfigured app makes no backend call', { configured: false }, async ({ page, requests }) => {
  await screen(page, 'config');
  assert.match(await page.textContent('#tela-config'), /Este app ainda não está configurado\./);
  assert.ok(!requests.some(u => u.endsWith('/js/api.js')), 'api.js must not load');
});

await scenario('signed out shows login', { state: { userId: null } }, async ({ page }) => {
  await screen(page, 'entrar');
  assert.equal(await page.isVisible('#nav'), false);
  await page.fill('#entrar-email', 'nao-e-email');
  await page.click('#form-entrar button');
  assert.equal(await page.textContent('#entrar-status'), 'Digite um e-mail válido.');
  assert.equal((await calls(page)).filter(c => c[0] === 'sendLink').length, 0);
  await page.fill('#entrar-email', 'ana@exemplo.com');
  await page.click('#form-entrar button');
  await page.waitForFunction(() => document.querySelector('#entrar-status').textContent.startsWith('Se esse'));
  assert.equal(await page.textContent('#entrar-status'), 'Se esse e-mail foi convidado, o link chega em instantes.');
  assert.deepEqual((await calls(page)).filter(c => c[0] === 'sendLink'), [['sendLink', 'ana@exemplo.com']]);
});

await scenario('login failure stays generic', { state: { userId: null, fail: { sendLink: 'rede' } } }, async ({ page }) => {
  await screen(page, 'entrar');
  await page.fill('#entrar-email', 'ana@exemplo.com');
  await page.click('#form-entrar button');
  await page.waitForFunction(t => document.querySelector('#entrar-status').textContent === t, NAO_FOI);
});

await scenario('consent comes before any write', { state: { profile: null } }, async ({ page }) => {
  await screen(page, 'consentimento');
  assert.ok(!(await calls(page)).some(c => c[0] === 'saveProfile' || c[0] === 'uploadPhotos'));
  await page.click('#consentir');
  await screen(page, 'perfil');
});

await scenario('refusing consent signs out', { state: { profile: null } }, async ({ page }) => {
  await screen(page, 'consentimento');
  await page.click('#recusar');
  await screen(page, 'entrar');
  assert.ok((await calls(page)).some(c => c[0] === 'signOut'));
});

await scenario('suspended account', { state: { profile: { ...PERFIL, status: 'suspenso' } } }, async ({ page }) => {
  await screen(page, 'suspensa');
  assert.equal(await page.isVisible('#nav'), false);
});

await scenario('profile without photo stays on perfil', { state: { profile: { ...PERFIL, has_photo: false } } }, async ({ page }) => {
  await screen(page, 'perfil');
  await page.evaluate(() => { location.hash = '#descobrir'; });
  await screen(page, 'perfil');
  assert.equal(await page.isVisible('#nav'), false);
});

await scenario('complete profile lands on descobrir', { state: { profile: PERFIL } }, async ({ page, requests }) => {
  await screen(page, 'descobrir');
  assert.equal(await page.isVisible('#nav'), true);
  await page.click('nav a[href="#conta"]');
  await screen(page, 'conta');
  await page.click('nav a[href="#matches"]');
  await screen(page, 'matches');
  assert.ok((await calls(page)).some(c => c[0] === 'touch'));
  const foreign = requests.filter(u => !u.startsWith(ORIGIN + '/') && !u.startsWith('blob:'));
  assert.deepEqual(foreign, [], 'no request leaves the app origin');
});

await scenario('offline banner', { state: { profile: PERFIL } }, async ({ page, context }) => {
  await screen(page, 'descobrir');
  assert.equal(await page.isVisible('#offline'), false);
  await context.setOffline(true);
  await page.waitForSelector('#offline:not([hidden])');
  assert.equal(await page.textContent('#offline'), 'Você está sem internet.');
  await context.setOffline(false);
  await page.waitForSelector('#offline', { state: 'hidden' });
});

console.log('app-shell: all assertions passed');
