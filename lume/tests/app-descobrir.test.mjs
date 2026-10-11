// lume/tests/app-descobrir.test.mjs — deck, like/pass, matches and chat opt-in.
import assert from 'node:assert/strict';
import { scenario, screen, calls, expectAviso, PERFIL } from './app/harness.mjs';

const NAO_FOI = 'Não foi possível fazer isso agora.';
const CARDS = [
  { id: 'u-beto', nickname: 'Beto', age: 30, answer_trust: 'Com tempo.', answer_conversation: 'Sobre livros.', answer_sunday: 'Feira e cinema.' },
  { id: 'u-hugo', nickname: 'Hugo', age: 28, answer_trust: 'Escutando.', answer_conversation: 'Uma madrugada.', answer_sunday: 'Dormir até tarde.' },
];
const MATCHES = [
  { match_id: 1, user_id: 'u-beto', nickname: 'Beto', age: 30, answer_trust: 'a', answer_conversation: 'b', answer_sunday: 'c', i_want_chat: false, chat_open: false, other_wants: true },
  { match_id: 2, user_id: 'u-hugo', nickname: 'Hugo', age: 28, answer_trust: 'a', answer_conversation: 'b', answer_sunday: 'c', i_want_chat: true, chat_open: false },
  { match_id: 3, user_id: 'u-caio', nickname: 'Caio', age: 33, answer_trust: 'a', answer_conversation: 'b', answer_sunday: 'c', i_want_chat: true, chat_open: true },
];

await scenario('deck: like, pass, empty', { state: { profile: PERFIL, deck: CARDS } }, async ({ page }) => {
  await screen(page, 'descobrir');
  await page.waitForSelector('#card:not([hidden])');
  assert.equal(await page.textContent('#card-nome'), 'Beto, 30');
  assert.equal(await page.textContent('#card-trust'), 'Com tempo.');
  assert.equal(await page.textContent('#card-conversation'), 'Sobre livros.');
  assert.equal(await page.textContent('#card-sunday'), 'Feira e cinema.');
  await page.waitForFunction(() => document.querySelector('#card-foto').src.startsWith('blob:'));
  await page.click('#curtir');
  await page.waitForFunction(() => document.querySelector('#card-nome').textContent === 'Hugo, 28');
  await page.click('#passar');
  await page.waitForSelector('#deck-vazio:not([hidden])');
  assert.equal(await page.isVisible('#card'), false);
  assert.equal(await page.textContent('#deck-vazio'), 'Por enquanto é só. Volte depois.');
  const c = await calls(page);
  assert.deepEqual(c.filter(x => x[0] === 'like'), [['like', 'u-beto']]);
  assert.deepEqual(c.filter(x => x[0] === 'pass'), [['pass', 'u-hugo']]);
  assert.ok(c.some(x => x[0] === 'photoUrl' && x[1] === 'u-beto' && x[2] === 'borrada'));
  assert.ok(!c.some(x => x[0] === 'photoUrl' && x[2] === 'nitida'), 'the deck never asks for sharp photos');
});

await scenario('deck: empty from the start', { state: { profile: PERFIL, deck: [] } }, async ({ page }) => {
  await screen(page, 'descobrir');
  await page.waitForSelector('#deck-vazio:not([hidden])');
});

await scenario('deck: failed like keeps the card', { state: { profile: PERFIL, deck: CARDS, fail: { like: 'x' } } }, async ({ page }) => {
  await screen(page, 'descobrir');
  await page.waitForSelector('#card:not([hidden])');
  await page.click('#curtir');
  await expectAviso(page, NAO_FOI);
  assert.equal(await page.textContent('#card-nome'), 'Beto, 30');
});

await scenario('matches: three states and opt-in', { state: { profile: PERFIL, matches: MATCHES }, hash: '#matches' }, async ({ page }) => {
  await screen(page, 'matches');
  await page.waitForFunction(() => document.querySelectorAll('#lista-matches li').length === 3);
  const items = await page.$$eval('#lista-matches li', lis => lis.map(li => li.textContent.replace(/\s+/g, ' ').trim()));
  assert.deepEqual(items, ['Beto, 30Quero conversar', 'Hugo, 28Você topou', 'Caio, 33Abrir conversa']);
  assert.equal(await page.getAttribute('#lista-matches a', 'href'), '#conversa/3');
  const c = await calls(page);
  for (const id of ['u-beto', 'u-hugo', 'u-caio']) {
    assert.ok(c.some(x => x[0] === 'photoUrl' && x[1] === id && x[2] === 'nitida'), `sharp photo for ${id}`);
  }
  await page.click('#lista-matches button[data-match="1"]');
  await page.waitForFunction(() => document.querySelector('#lista-matches li').textContent.includes('Abrir conversa'));
  assert.deepEqual((await calls(page)).filter(x => x[0] === 'wantToChat'), [['wantToChat', 1]]);
});

await scenario('matches: empty', { state: { profile: PERFIL, matches: [] }, hash: '#matches' }, async ({ page }) => {
  await screen(page, 'matches');
  await page.waitForSelector('#matches-vazio:not([hidden])');
  assert.equal(await page.textContent('#matches-vazio'), 'Nenhum match ainda.');
});

console.log('app-descobrir: all assertions passed');
