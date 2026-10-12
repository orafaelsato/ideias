// lume/tests/app-a11y.test.mjs — axe on every screen, in a realistic state.
import assert from 'node:assert/strict';
import { AxeBuilder } from '@axe-core/playwright';
import { openApp, screen, PERFIL } from './app/harness.mjs';

const CARD = { id: 'u-beto', nickname: 'Beto', age: 30, answer_trust: 'a', answer_conversation: 'b', answer_sunday: 'c' };
const MATCH = { match_id: 3, user_id: 'u-caio', nickname: 'Caio', age: 33, answer_trust: 'a', answer_conversation: 'b', answer_sunday: 'c', i_want_chat: true, chat_open: true };
const MSGS = { 3: [{ id: 1, match_id: 3, sender: 'u-caio', body: 'Oi', created_at: '' }, { id: 2, match_id: 3, sender: 'u-ana', body: 'Oi!', created_at: '' }] };

const CASES = [
  ['config', { configured: false }],
  ['entrar', { state: { userId: null } }],
  ['consentimento', { state: { profile: null } }],
  ['perfil', { state: { profile: PERFIL }, hash: '#perfil' }],
  ['descobrir', { state: { profile: PERFIL, deck: [CARD] } }],
  ['matches', { state: { profile: PERFIL, matches: [MATCH, { ...MATCH, match_id: 4, i_want_chat: false, chat_open: false }] }, hash: '#matches' }],
  ['conversa', { state: { profile: PERFIL, matches: [MATCH], messages: MSGS }, hash: '#conversa/3' }],
  ['conta', { state: { profile: PERFIL }, hash: '#conta' }],
  ['suspensa', { state: { profile: { ...PERFIL, status: 'suspenso' } } }],
  ['erro', { state: { fail: { getMyProfile: 'x' } } }],
];

for (const [name, opts] of CASES) {
  // bypassCSP lets axe inject its script; the CSP itself is checked elsewhere.
  const { browser, page } = await openApp({ ...opts, bypassCSP: true });
  try {
    await screen(page, name);
    await page.waitForTimeout(300);
    const { violations } = await new AxeBuilder({ page }).analyze();
    assert.deepEqual(violations.map(v => `${v.id}: ${v.nodes.map(n => n.target).join(', ')}`), [], `axe on ${name}`);
  } finally {
    await browser.close();
  }
}
console.log('app-a11y: all assertions passed');
