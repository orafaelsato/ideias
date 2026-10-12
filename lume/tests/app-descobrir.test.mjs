// lume/tests/app-descobrir.test.mjs — deck, like/pass, matches and chat opt-in.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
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

const MATCHES_B = [MATCHES[0]];
const likes = async page => (await calls(page)).filter(x => x[0] === 'like');

// Signs account A out and account B in on the same tab, applying `patch` to the fake state.
// B lands on #descobrir; when `destino` is 'matches' it then moves there.
async function trocarConta(page, patch, destino) {
  await page.evaluate(async patch => {
    const api = await import(new URL('js/api.js', location.href));
    await api.signOut();
    const st = window.__FAKE.state;
    st.userId = 'u-bia';
    Object.assign(st, patch);
    location.hash = '#descobrir';
  }, patch);
  await screen(page, 'descobrir');
  if (destino === 'matches') {
    await page.evaluate(() => { location.hash = '#matches'; });
    await screen(page, 'matches');
  }
}

// The fake api with `nomes` gated: each call computes its result at once, then waits for window.__GATE[nome].shift() (if any).
async function overrideComPortao(...nomes) {
  let src = await readFile(new URL('./app/fake-api.js', import.meta.url), 'utf8');
  for (const n of nomes) {
    const antes = `export async function ${n}(`;
    assert.ok(src.includes(antes), `fake exports ${n}`);
    src = src.replace(antes, `async function ${n}Base(`)
      + `\nexport async function ${n}(...a) { const r = await ${n}Base(...a); await (window.__GATE?.${n}?.shift() ?? null); return r; }\n`;
  }
  return { 'js/api.js': src };
}

await scenario('deck: like, pass, empty', { state: { profile: PERFIL, deck: CARDS } }, async ({ page }) => {
  await screen(page, 'descobrir');
  await page.waitForSelector('#card:not([hidden])');
  assert.equal(await page.isHidden('#deck-vazio'), true, 'no empty-state message next to a card');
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
  assert.equal(await page.isEnabled('#curtir'), true, 'buttons are enabled again after the failure');
  assert.equal((await likes(page)).length, 1);
});

await scenario('matches: three states and opt-in', { state: { profile: PERFIL, matches: MATCHES }, hash: '#matches' }, async ({ page }) => {
  await screen(page, 'matches');
  await page.waitForFunction(() => document.querySelectorAll('#lista-matches li').length === 3);
  const items = await page.$$eval('#lista-matches li', lis => lis.map(li => li.textContent.replace(/\s+/g, ' ').trim()));
  assert.equal(await page.isHidden('#matches-vazio'), true, 'no empty-state message next to items');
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

await scenario('deck: another account sees nothing of the previous one while loading', { state: { profile: PERFIL, deck: CARDS } }, async ({ page }) => {
  await screen(page, 'descobrir');
  await page.waitForSelector('#card:not([hidden])');
  await page.waitForFunction(() => document.querySelector('#card-foto').src.startsWith('blob:'));
  // Reads the DOM synchronously when the fake deck() is called: what a user sees while the request is in flight.
  await page.evaluate(() => {
    Object.defineProperty(window.__FAKE.state.fail, 'deck', {
      configurable: true,
      get() {
        window.__SNAP = {
          card: document.getElementById('card').hidden,
          vazio: document.getElementById('deck-vazio').hidden,
          foto: document.getElementById('card-foto').getAttribute('src'),
          visivel: document.getElementById('tela-descobrir').innerText,
        };
        return undefined;
      },
    });
  });
  await trocarConta(page, { deck: [] });
  await page.waitForSelector('#deck-vazio:not([hidden])');
  const snap = await page.evaluate(() => window.__SNAP);
  assert.deepEqual([snap.card, snap.vazio, snap.foto], [true, true, null], 'cleared before the request');
  assert.ok(!snap.visivel.includes('Beto'), 'the previous card is not visible while loading');
});

await scenario('deck: failed load for another account leaves no card to act on', { state: { profile: PERFIL, deck: CARDS } }, async ({ page }) => {
  await screen(page, 'descobrir');
  await page.waitForSelector('#card:not([hidden])');
  await trocarConta(page, { deck: [], fail: { deck: 'x' } });
  await expectAviso(page, NAO_FOI);
  assert.equal(await page.isHidden('#card'), true);
  assert.equal(await page.isHidden('#deck-vazio'), true);
  assert.equal(await page.getAttribute('#card-foto', 'src'), null);
  assert.ok(!(await page.innerText('#tela-descobrir')).includes('Beto'));
  await page.evaluate(() => document.getElementById('curtir').click());
  await page.evaluate(() => document.getElementById('passar').click());
  await page.evaluate(() => new Promise(r => setTimeout(r, 100)));
  const c = await calls(page);
  assert.deepEqual(c.filter(x => x[0] === 'like' || x[0] === 'pass'), [], 'nothing is decided as the new account');
});

await scenario('deck: a failed reload after a like shows the empty state', { state: { profile: PERFIL, deck: [CARDS[0]] } }, async ({ page }) => {
  await screen(page, 'descobrir');
  await page.waitForSelector('#card:not([hidden])');
  await page.evaluate(() => { window.__FAKE.state.fail.deck = 'x'; });
  await page.click('#curtir');
  await page.waitForSelector('#deck-vazio:not([hidden])');
  await expectAviso(page, NAO_FOI);
  assert.equal(await page.isHidden('#card'), true);
  assert.equal((await likes(page)).length, 1);
});

await scenario('deck: a slow older load does not overwrite a newer one', {
  state: { profile: PERFIL, deck: CARDS }, hash: '#matches', overrides: await overrideComPortao('deck'),
}, async ({ page }) => {
  await screen(page, 'matches');
  await page.evaluate(() => {
    window.__GATE = { deck: [new Promise(r => { window.__soltar = r; }), null] };
    location.hash = '#descobrir';
  });
  await page.waitForFunction(() => window.__FAKE.calls.filter(x => x[0] === 'deck').length === 1);
  await page.evaluate(() => {
    window.__FAKE.state.deck = [{ id: 'u-zeca', nickname: 'Zeca', age: 25, answer_trust: 'a', answer_conversation: 'b', answer_sunday: 'c' }];
    location.hash = '#matches';
  });
  await screen(page, 'matches');
  await page.evaluate(() => { location.hash = '#descobrir'; });
  await page.waitForFunction(() => document.querySelector('#card-nome').textContent === 'Zeca, 25');
  await page.evaluate(() => window.__soltar());
  await page.evaluate(() => new Promise(r => setTimeout(r, 100)));
  assert.equal(await page.textContent('#card-nome'), 'Zeca, 25', 'the stale deck was discarded');
});

await scenario('deck: a like that finishes after a newer load does not touch the new queue', {
  state: { profile: PERFIL, deck: [...CARDS, { id: 'u-caio', nickname: 'Caio', age: 33, answer_trust: 'a', answer_conversation: 'b', answer_sunday: 'c' }] },
  overrides: await overrideComPortao('like'),
}, async ({ page }) => {
  await screen(page, 'descobrir');
  await page.waitForSelector('#card:not([hidden])');
  await page.evaluate(() => { window.__GATE = { like: [new Promise(r => { window.__soltar = r; })] }; });
  await page.click('#curtir');
  await page.waitForFunction(() => window.__FAKE.calls.some(x => x[0] === 'like'));
  await page.evaluate(() => { location.hash = '#matches'; });
  await screen(page, 'matches');
  await page.evaluate(() => { location.hash = '#descobrir'; });
  await page.waitForFunction(() => document.querySelector('#card-nome').textContent === 'Hugo, 28');
  await page.evaluate(() => window.__soltar());
  await page.evaluate(() => new Promise(r => setTimeout(r, 100)));
  assert.equal(await page.textContent('#card-nome'), 'Hugo, 28', 'the late like did not drop the new first card');
});

await scenario('matches: empty', { state: { profile: PERFIL, matches: [] }, hash: '#matches' }, async ({ page }) => {
  await screen(page, 'matches');
  await page.waitForSelector('#matches-vazio:not([hidden])');
  assert.equal(await page.textContent('#matches-vazio'), 'Nenhum match ainda.');
});

await scenario('matches: another account sees nothing of the previous one while loading', { state: { profile: PERFIL, matches: MATCHES }, hash: '#matches' }, async ({ page }) => {
  await page.waitForFunction(() => document.querySelectorAll('#lista-matches li').length === 3);
  // Reads the DOM synchronously when the fake myMatches() is called.
  await page.evaluate(() => {
    Object.defineProperty(window.__FAKE.state.fail, 'myMatches', {
      configurable: true,
      get() {
        window.__SNAP = {
          itens: document.querySelectorAll('#lista-matches li').length,
          vazio: document.getElementById('matches-vazio').hidden,
        };
        return undefined;
      },
    });
  });
  await trocarConta(page, { matches: [] }, 'matches');
  await page.waitForSelector('#matches-vazio:not([hidden])');
  const snap = await page.evaluate(() => window.__SNAP);
  assert.deepEqual(snap, { itens: 0, vazio: true }, 'cleared before the request');
});

await scenario('matches: the empty message of the previous account is hidden while loading', { state: { profile: PERFIL, matches: [] }, hash: '#matches' }, async ({ page }) => {
  await page.waitForSelector('#matches-vazio:not([hidden])');
  await page.evaluate(() => {
    Object.defineProperty(window.__FAKE.state.fail, 'myMatches', {
      configurable: true,
      get() { window.__SNAP = document.getElementById('matches-vazio').hidden; return undefined; },
    });
  });
  await trocarConta(page, { matches: MATCHES_B }, 'matches');
  await page.waitForFunction(() => document.querySelectorAll('#lista-matches li').length === 1);
  assert.equal(await page.evaluate(() => window.__SNAP), true, 'hidden before the request');
  assert.equal(await page.isHidden('#matches-vazio'), true);
});

await scenario('matches: failed load for another account leaves an empty list', { state: { profile: PERFIL, matches: MATCHES }, hash: '#matches' }, async ({ page }) => {
  await page.waitForFunction(() => document.querySelectorAll('#lista-matches li').length === 3);
  await trocarConta(page, { matches: [], fail: { myMatches: 'x' } }, 'matches');
  await expectAviso(page, NAO_FOI);
  assert.equal(await page.locator('#lista-matches li').count(), 0);
  assert.equal(await page.isHidden('#matches-vazio'), true);
});

await scenario('matches: a slow older load does not overwrite a newer one', {
  state: { profile: PERFIL, matches: MATCHES.slice(0, 1) }, hash: '#descobrir', overrides: await overrideComPortao('myMatches'),
}, async ({ page }) => {
  await screen(page, 'descobrir');
  await page.evaluate(() => {
    window.__GATE = { myMatches: [new Promise(r => { window.__soltar = r; }), null] };
    location.hash = '#matches';
  });
  await page.waitForFunction(() => window.__FAKE.calls.filter(x => x[0] === 'myMatches').length === 1);
  await page.evaluate(() => {
    window.__FAKE.state.matches = [];
    location.hash = '#descobrir';
  });
  await screen(page, 'descobrir');
  await page.evaluate(() => { location.hash = '#matches'; });
  await page.waitForSelector('#matches-vazio:not([hidden])');
  await page.evaluate(() => window.__soltar());
  await page.evaluate(() => new Promise(r => setTimeout(r, 100)));
  assert.equal(await page.locator('#lista-matches li').count(), 0, 'the stale list was discarded');
  assert.equal(await page.isHidden('#matches-vazio'), false);
});

console.log('app-descobrir: all assertions passed');
