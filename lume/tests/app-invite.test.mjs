// lume/tests/app-invite.test.mjs — real api.js and vendored client: the link in
// an invite sent from the Supabase dashboard (implicit grant: tokens in the
// hash) signs the person in and leaves no token in the URL.
import assert from 'node:assert/strict';
import { scenario, screen } from './app/harness.mjs';

const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const exp = Math.floor(Date.now() / 1000) + 3600;
const HASH = `#access_token=a.b.c&refresh_token=R&expires_in=3600&expires_at=${exp}&token_type=bearer&type=invite`;
const seen = [];

await scenario('dashboard invite link signs in and cleans the hash', {
  realApi: true,
  hash: HASH,
  before: context => context.route('https://teste.supabase.co/**', route => {
    const r = route.request();
    const { pathname } = new URL(r.url());
    seen.push(`${r.method()} ${pathname}`);
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const body = pathname === '/auth/v1/user'
      ? { id: 'u-ana', aud: 'authenticated', role: 'authenticated', email: 'ana@exemplo.com' }
      : [];
    return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(body) });
  }),
}, async ({ page }) => {
  await screen(page, 'consentimento');
  assert.ok(!(await page.evaluate(() => location.hash)).includes('access_token'), 'token removed from the URL');
  assert.ok(seen.includes('GET /rest/v1/profiles'), 'profile looked up as a signed-in user');
});

console.log('app-invite: all assertions passed');
