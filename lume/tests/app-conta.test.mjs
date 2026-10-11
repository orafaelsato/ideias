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

await scenario('failed deletion keeps the account and shows no success notice', { state: { profile: PERFIL, fail: { deleteAccount: 'x' } }, hash: '#conta' }, async ({ page }) => {
  await screen(page, 'conta');
  // Record every notice that ever appears.
  await page.evaluate(() => {
    window.__avisos = [];
    new MutationObserver(() => window.__avisos.push(document.getElementById('aviso').textContent))
      .observe(document.getElementById('aviso'), { childList: true, characterData: true, subtree: true });
  });
  await page.fill('#confirmacao', 'apagar');
  await page.click('#form-apagar button');
  await expectAviso(page, 'Não foi possível fazer isso agora.');
  await screen(page, 'conta');
  assert.ok(await page.isEnabled('#form-apagar button'), 'button enabled again');
  await page.evaluate(() => { location.hash = '#matches'; });
  await screen(page, 'matches');
  await page.evaluate(() => { location.hash = '#conta'; });
  await screen(page, 'conta');
  await page.waitForTimeout(300);
  const avisos = await page.evaluate(() => window.__avisos);
  assert.ok(avisos.includes('Não foi possível fazer isso agora.'), 'observer saw the failure notice');
  assert.ok(!avisos.includes('Sua conta foi apagada.'), 'the success notice never appears');
});

console.log('app-conta: all assertions passed');
