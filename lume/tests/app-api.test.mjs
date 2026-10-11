// lume/tests/app-api.test.mjs — the real api.js and vendored supabase-js send
// exactly the RPC names and arguments the SQL functions declare.
import assert from 'node:assert/strict';
import { openApp, screen } from './app/harness.mjs';

const { browser, context, page } = await openApp({ realApi: true, state: {} });
try {
  await screen(page, 'entrar'); // the app's own boot requests are over
  const seen = [];
  await context.route('https://teste.supabase.co/**', async route => {
    const r = route.request();
    seen.push({ method: r.method(), url: r.url(), body: r.postData(), headers: r.headers() });
    const isList = r.method() === 'GET' && r.url().includes('/rest/v1/messages');
    const isArray = isList || new URL(r.url()).pathname.startsWith('/storage/v1/object/');
    await route.fulfill({ status: 200, contentType: 'application/json', body: isArray ? '[]' : '{}' });
  });
  // A far-future session so getUserId() returns a real id and nothing refreshes.
  await page.evaluate(() => {
    localStorage.setItem('sb-teste-auth-token', JSON.stringify({
      access_token: 'a.b.c', refresh_token: 'r', token_type: 'bearer', expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 86400, user: { id: 'u-ana', aud: 'authenticated' },
    }));
  });
  await page.evaluate(async () => {
    const api = await import(new URL('js/api.js', location.href));
    await api.sendLink('ana@exemplo.com');
    await api.block('u-x');
    await api.report(3, 'motivo');
    await api.wantToChat(3);
    await api.send(3, 'oi');
    await api.messages(3, 5);
    await api.deck();
    await api.myMatches();
    await api.touch();
    await api.like('u-y');
    await api.pass('u-z');
    await api.saveProfile({ nickname: 'Ana' }, false);
    await api.deleteAccount();
  });
  const label = s => `${s.method} ${new URL(s.url).pathname}`;
  const find = (method, pathname) => {
    const hit = seen.find(s => s.method === method && new URL(s.url).pathname === pathname);
    assert.ok(hit, `missing request ${method} ${pathname}; saw: ${seen.map(label).join(', ')}`);
    return hit;
  };
  const count = (method, pathname) => seen.filter(s => s.method === method && new URL(s.url).pathname === pathname).length;

  const otp = find('POST', '/auth/v1/otp');
  assert.ok(otp, 'magic link request sent');
  const otpBody = JSON.parse(otp.body);
  assert.equal(otpBody.email, 'ana@exemplo.com');
  assert.equal(otpBody.create_user, false, 'login never creates users');

  assert.deepEqual(JSON.parse(find('POST', '/rest/v1/rpc/block').body), { target: 'u-x' });
  assert.deepEqual(JSON.parse(find('POST', '/rest/v1/rpc/report').body), { target_match: 3, reason: 'motivo' });
  assert.deepEqual(JSON.parse(find('POST', '/rest/v1/rpc/want_to_chat').body), { target_match: 3 });
  assert.deepEqual(JSON.parse(find('POST', '/rest/v1/messages').body), { match_id: 3, body: 'oi' }, 'sender is never sent');

  const list = new URL(find('GET', '/rest/v1/messages').url);
  assert.equal(list.searchParams.get('match_id'), 'eq.3');
  assert.equal(list.searchParams.get('id'), 'gt.5');
  assert.equal(list.searchParams.get('order'), 'id.asc');

  // Calls without arguments: the client posts an empty JSON object.
  for (const fn of ['deck', 'my_matches', 'touch', 'delete_my_account']) {
    assert.equal(count('POST', `/rest/v1/rpc/${fn}`), 1, `${fn} sent exactly once`);
    assert.deepEqual(JSON.parse(find('POST', `/rest/v1/rpc/${fn}`).body), {}, `${fn} body`);
  }

  for (const [table, to] of [['likes', 'u-y'], ['passes', 'u-z']]) {
    const body = JSON.parse(find('POST', `/rest/v1/${table}`).body);
    assert.deepEqual(Object.keys(body).sort(), ['from_user', 'to_user'], `${table} columns`);
    assert.equal(body.to_user, to);
  }

  const patch = find('PATCH', '/rest/v1/profiles');
  assert.deepEqual(JSON.parse(patch.body), { nickname: 'Ana' });
  assert.ok(new URL(patch.url).searchParams.get('id')?.startsWith('eq.'), 'update is filtered by id');

  const remove = find('DELETE', '/storage/v1/object/fotos');
  const prefixes = JSON.parse(remove.body).prefixes;
  assert.equal(prefixes.length, 2);
  assert.ok(prefixes.some(p => p.endsWith('/borrada.jpg')) && prefixes.some(p => p.endsWith('/nitida.jpg')));
  assert.equal(new Set(prefixes.map(p => p.split('/')[0])).size, 1, 'both photos belong to one user');
  assert.ok(seen.indexOf(remove) < seen.indexOf(find('POST', '/rest/v1/rpc/delete_my_account')), 'photos are removed before the account row');

  assert.deepEqual(seen.map(label), [
    'POST /auth/v1/otp',
    'POST /rest/v1/rpc/block',
    'POST /rest/v1/rpc/report',
    'POST /rest/v1/rpc/want_to_chat',
    'POST /rest/v1/messages',
    'GET /rest/v1/messages',
    'POST /rest/v1/rpc/deck',
    'POST /rest/v1/rpc/my_matches',
    'POST /rest/v1/rpc/touch',
    'POST /rest/v1/likes',
    'POST /rest/v1/passes',
    'PATCH /rest/v1/profiles',
    'DELETE /storage/v1/object/fotos',
    'POST /rest/v1/rpc/delete_my_account',
    'POST /auth/v1/logout',
  ], 'exactly these requests, in order');
  for (const s of seen) {
    assert.equal(s.headers.apikey, 'chave-anon-de-teste', `apikey header on ${s.method} ${new URL(s.url).pathname}`);
    assert.ok(!(s.body ?? '').includes('"sender"'), `no sender field on ${new URL(s.url).pathname}`);
  }
} finally {
  await browser.close();
}
console.log('app-api: all assertions passed');
