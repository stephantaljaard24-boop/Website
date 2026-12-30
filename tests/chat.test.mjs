// Run with:  node --experimental-default-type=module --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';

import worker from '../src/worker.js';
import { processUpdate } from '../src/_lib/telegram-webhook.js';

const ctx = { waitUntil() {} };
const ok = () => Response.json({ choices: [{ message: { content: 'hi' } }] });
const valid = JSON.stringify({ messages: [{ role: 'user', content: 'q' }] });

// A fresh IP per request keeps the in-memory rate limiter out of the way.
let ip = 0;
function post(body, headers = {}) {
  return new Request('https://stephantaljaard.com/api/chat', {
    method: 'POST', body, duplex: 'half',
    headers: { 'CF-Connecting-IP': `10.0.0.${++ip}`, ...headers }
  });
}

async function send(request, { env = {}, upstream = ok } = {}) {
  const sent = [];
  globalThis.fetch = async (url, opts) => { sent.push(JSON.parse(opts.body)); return upstream(); };
  const res = await worker.fetch(request, { OPENROUTER_API_KEY: 'k', ...env }, ctx);
  return { status: res.status, headers: res.headers, body: await res.json(), sent };
}

test('malformed bodies get a 400 and never reach the model', async () => {
  const bad = ['null', '{', '5', '[]', '{}', '{"messages":[]}', '{"messages":"x"}', '{"messages":[null]}',
    '{"messages":[{"role":"user","content":5}]}', '{"messages":[{"role":"system","content":"x"}]}',
    '{"messages":[{"role":"assistant","content":"x"}]}'];
  for (const body of bad) {
    const r = await send(post(body));
    assert.equal(r.status, 400, body);
    assert.equal(r.sent.length, 0, body);
  }
});

test('oversized bodies get a 413, with or without Content-Length', async () => {
  const big = JSON.stringify({ messages: [{ role: 'user', content: 'x'.repeat(200_000) }] });
  assert.equal((await send(post(big, { 'Content-Length': String(big.length) }))).status, 413);
  assert.equal((await send(post(new Blob([big]).stream()))).status, 413);
});

test('the longest conversation the widget can send fits, multi-byte text included', async () => {
  const messages = Array.from({ length: 20 }, (_, i) => ({ role: i % 2 ? 'user' : 'assistant', content: '€'.repeat(2000) }));
  const r = await send(post(JSON.stringify({ messages })));
  assert.equal(r.status, 200);
  assert.equal(r.sent[0].messages.at(-1).content, '€'.repeat(2000));
});

test('foreign origins are refused; own, same-origin and absent origins work', async () => {
  const evil = await send(post(valid, { Origin: 'https://evil.example' }));
  assert.equal(evil.status, 403);
  assert.equal(evil.sent.length, 0);
  assert.equal((await send(post(valid, { Origin: 'https://www.stephantaljaard.com' }))).status, 200);
  assert.equal((await send(post(valid))).status, 200);
  const local = new Request('http://localhost:8787/api/chat', { method: 'POST', body: valid, headers: { Origin: 'http://localhost:8787' } });
  assert.equal((await send(local)).status, 200);
});

test('the rate limiting binding decides when present', async () => {
  const keys = [];
  const env = { CHAT_RATE_LIMITER: { limit: async ({ key }) => { keys.push(key); return { success: false }; } } };
  const r = await send(post(valid, { 'CF-Connecting-IP': '9.9.9.9' }), { env });
  assert.equal(r.status, 429);
  assert.equal(r.sent.length, 0);
  assert.deepEqual(keys, ['web:9.9.9.9']);
});

test('reply length is capped', async () => {
  assert.equal((await send(post(valid))).sent[0].max_tokens, 2000);
});

test('upstream failures are generic: 429 stays 429, everything else is 502', async () => {
  const fail = status => () => Response.json({ error: { message: 'secret detail' } }, { status });
  for (const [upstream, expected] of [[401, 502], [402, 502], [500, 502], [429, 429]]) {
    const r = await send(post(valid), { upstream: fail(upstream) });
    assert.equal(r.status, expected);
    assert.doesNotMatch(JSON.stringify(r.body), /secret/);
  }
});

test('an unexpected crash returns generic JSON with security headers', async () => {
  const env = { CHAT_RATE_LIMITER: { limit: async () => { throw new Error('secret detail'); } } };
  const r = await send(post(valid), { env });
  assert.equal(r.status, 500);
  assert.doesNotMatch(JSON.stringify(r.body), /secret/);
  assert.equal(r.headers.get('X-Content-Type-Options'), 'nosniff');
});

test('Telegram commands and non-text messages count towards the hourly limit', async () => {
  let sent = 0;
  globalThis.fetch = async () => { sent++; return Response.json({ ok: true, result: {} }); };
  const store = new Map();
  const env = {
    TELEGRAM_BOT_TOKEN: 't',
    CHAT_KV: { get: async k => store.get(k) ?? null, put: async (k, v) => { store.set(k, v); } }
  };
  const texts = ['/start', '/myid', undefined];
  for (let i = 0; i < 45; i++) {
    await processUpdate(env, { update_id: i, message: { chat: { id: 7, type: 'private' }, from: { id: 7 }, text: texts[i % 3] } });
  }
  assert.equal(sent, 30);
});
