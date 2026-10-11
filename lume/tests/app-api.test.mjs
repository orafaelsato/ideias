// lume/tests/app-api.test.mjs — the real api.js and vendored supabase-js send
// exactly the RPC names and arguments the SQL functions declare.
import assert from 'node:assert/strict';
import { openApp } from './app/harness.mjs';

const { browser, context, page } = await openApp({ realApi: true, state: {} });
try {
  const seen = [];
  await context.route('https://teste.supabase.co/**', async route => {
    const r = route.request();
    seen.push({ method: r.method(), url: r.url(), body: r.postData(), headers: r.headers() });
    const isList = r.method() === 'GET' && r.url().includes('/rest/v1/messages');
    await route.fulfill({ status: 200, contentType: 'application/json', body: isList ? '[]' : '{}' });
  });
  await page.evaluate(async () => {
    const api = await import(new URL('js/api.js', location.href));
    await api.sendLink('ana@exemplo.com');
    await api.block('u-x');
    await api.report(3, 'motivo');
    await api.wantToChat(3);
    await api.send(3, 'oi');
    await api.messages(3, 5);
  });
  const find = (method, pathname) => seen.find(s => s.method === method && new URL(s.url).pathname === pathname);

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

  assert.ok(seen.length >= 6, 'every call reached the intercepted backend');
  for (const s of seen) {
    assert.equal(s.headers.apikey, 'chave-anon-de-teste', `apikey header on ${s.method} ${new URL(s.url).pathname}`);
    assert.ok(!(s.body ?? '').includes('"sender"'), `no sender field on ${new URL(s.url).pathname}`);
  }
} finally {
  await browser.close();
}
console.log('app-api: all assertions passed');
