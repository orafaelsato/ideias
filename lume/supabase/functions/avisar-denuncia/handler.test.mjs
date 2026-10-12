// Runs on Node with type stripping: node --experimental-strip-types handler.test.mjs
import assert from 'node:assert/strict';
import { handle, SUBJECT, TEXT } from './handler.ts';

const env = { RESEND_API_KEY: 'chave', ADMIN_EMAIL: 'dono@exemplo.com', WEBHOOK_SECRET: 's3cr3t' };

function spy(ok = true) {
  const calls = [];
  const f = async (url, init) => { calls.push({ url, init }); return new Response(null, { status: ok ? 200 : 500 }); };
  f.calls = calls;
  return f;
}
const request = (secret, method = 'POST') => new Request('http://localhost/', {
  method,
  headers: secret ? { 'x-webhook-secret': secret } : {},
  body: method === 'POST'
    ? JSON.stringify({ type: 'INSERT', record: { reason: 'MOTIVO-SECRETO', reporter: 'REPORTER-ID-XYZ' } })
    : undefined,
});

let s = spy();
assert.equal((await handle(request('errado'), env, s)).status, 401);
assert.equal((await handle(request(null), env, s)).status, 401);
assert.equal((await handle(request('s3cr3t'), { ...env, WEBHOOK_SECRET: '' }, s)).status, 401);
assert.equal((await handle(request('s3cr3t', 'GET'), env, s)).status, 405);
assert.equal(s.calls.length, 0, 'nothing is sent without the right secret and method');

s = spy();
const ok = await handle(request('s3cr3t'), env, s);
assert.equal(ok.status, 200);
assert.equal(s.calls.length, 1);
assert.equal(s.calls[0].url, 'https://api.resend.com/emails');
assert.equal(s.calls[0].init.headers.Authorization, 'Bearer chave');
const body = JSON.parse(s.calls[0].init.body);
assert.deepEqual(body.to, ['dono@exemplo.com']);
assert.equal(body.subject, SUBJECT);
assert.equal(body.text, TEXT);
assert.equal(SUBJECT, 'Nova denúncia no Lume');
assert.equal(TEXT, 'Nova denúncia no Lume. Abra o painel do Supabase.');
assert.ok(!s.calls[0].init.body.includes('MOTIVO-SECRETO'), 'reason must not leave the database');
assert.ok(!s.calls[0].init.body.includes('REPORTER-ID-XYZ'), 'ids must not leave the database');

assert.equal((await handle(request('s3cr3t'), env, spy(false))).status, 502);

console.log('avisar-denuncia: all assertions passed');
