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

const DECK = [{ id: 'u-beto', nickname: 'Beto', age: 30, answer_trust: 'Com tempo.', answer_conversation: 'Sobre livros.', answer_sunday: 'Feira e cinema.' }];
const MATCHES = [
  { match_id: 3, user_id: 'u-caio', nickname: 'Caio', age: 33, answer_trust: 'a', answer_conversation: 'b', answer_sunday: 'c', i_want_chat: true, chat_open: true },
  { match_id: 4, user_id: 'u-hugo', nickname: 'Hugo', age: 28, answer_trust: 'a', answer_conversation: 'b', answer_sunday: 'c', i_want_chat: false, chat_open: false },
];
const MESSAGES = { 3: [{ id: 1, match_id: 3, sender: 'u-caio', body: 'segredo-da-conversa', created_at: '2026-10-11T10:00:00Z' }] };

await scenario('sign out leaves nothing of the account in the page', {
  state: { profile: PERFIL, deck: DECK, matches: MATCHES, messages: MESSAGES },
}, async ({ page }) => {
  await screen(page, 'descobrir');
  await page.waitForSelector('#card:not([hidden])');
  for (const [hash, tela] of [['#matches', 'matches'], ['#conversa/3', 'conversa'], ['#perfil', 'perfil'], ['#conta', 'conta']]) {
    await page.evaluate(h => { location.hash = h; }, hash);
    await screen(page, tela);
    if (tela === 'conversa') await page.waitForFunction(() => document.querySelectorAll('#mensagens li').length === 1);
  }
  await page.click('#tela-conta .sair');
  await screen(page, 'entrar');
  const texto = await page.textContent('main');
  for (const s of ['Beto', 'Com tempo.', 'Caio', 'Hugo', 'segredo-da-conversa', 'Ana']) {
    assert.ok(!texto.includes(s), `"${s}" is gone from the page`);
  }
  assert.equal(await page.$$eval('#mensagens li, #lista-matches li', l => l.length), 0);
  assert.equal(await page.isHidden('#card'), true);
  assert.equal(await page.getAttribute('#card-foto', 'src'), null);
  assert.equal(await page.textContent('#conversa-nome'), 'Conversa');
  assert.equal(await page.$$eval('#form-perfil input:checked', i => i.length), 0, 'gender and interests unchecked');
  assert.deepEqual(await page.$$eval('#form-perfil input:not([type=radio]):not([type=checkbox]):not([type=file]), #form-perfil textarea', f => f.map(x => x.value).filter(Boolean)), []);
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
