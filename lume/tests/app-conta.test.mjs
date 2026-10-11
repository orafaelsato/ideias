// lume/tests/app-conta.test.mjs — delete account, sign out.
import assert from 'node:assert/strict';
import { scenario, screen, calls, expectAviso, PERFIL } from './app/harness.mjs';

await scenario('delete needs the word', { state: { profile: PERFIL }, hash: '#conta' }, async ({ page }) => {
  await screen(page, 'conta');
  await page.fill('#confirmacao', 'apaga');
  await page.click('#form-apagar button');
  await expectAviso(page, 'Digite apagar para confirmar.');
  assert.ok(!(await calls(page)).some(c => c[0] === 'deleteAccount'));
  await page.fill('#confirmacao', '  APAGAR ');
  await page.click('#form-apagar button');
  await screen(page, 'entrar');
  await expectAviso(page, 'Sua conta foi apagada.');
  assert.equal((await calls(page)).filter(c => c[0] === 'deleteAccount').length, 1);
});

await scenario('sign out from conta', { state: { profile: PERFIL }, hash: '#conta' }, async ({ page }) => {
  await screen(page, 'conta');
  await page.click('#tela-conta .sair');
  await screen(page, 'entrar');
  assert.ok((await calls(page)).some(c => c[0] === 'signOut'));
});

await scenario('sign out while suspended', { state: { profile: { ...PERFIL, status: 'suspenso' } } }, async ({ page }) => {
  await screen(page, 'suspensa');
  await page.click('#tela-suspensa .sair');
  await screen(page, 'entrar');
});

await scenario('confirmation is cleared on every visit', { state: { profile: PERFIL }, hash: '#conta' }, async ({ page }) => {
  await screen(page, 'conta');
  await page.fill('#confirmacao', 'apagar');
  await page.evaluate(() => { location.hash = '#matches'; });
  await screen(page, 'matches');
  await page.evaluate(() => { location.hash = '#conta'; });
  await screen(page, 'conta');
  assert.equal(await page.inputValue('#confirmacao'), '');
});

console.log('app-conta: all assertions passed');
