import { answer, sanitizeMessages } from '../_lib/answer.js';
import { readTextLimited } from '../_lib/http.js';
import { rateLimit } from '../_lib/ratelimit.js';

const ALLOWED_ORIGINS = [
  'https://stephantaljaard.com',
  'https://www.stephantaljaard.com',
  'https://consulting.stephantaljaard.com'
];

// Requests per IP per minute. Keep in step with CHAT_RATE_LIMITER in wrangler.jsonc.
const RATE_LIMIT = 12;

// Room for 20 messages of 2,000 characters, at up to 3 bytes each.
const MAX_BODY_BYTES = 128 * 1024;

// Browsers send Origin on every POST. The page's own origin covers local development.
function isForeignOrigin(request) {
  const origin = request.headers.get('Origin');
  return Boolean(origin) && !ALLOWED_ORIGINS.includes(origin) && origin !== new URL(request.url).origin;
}

function corsHeaders(request) {
  const origin = request.headers.get('Origin');
  const headers = {
    'Content-Type': 'application/json',
    'X-Content-Type-Options': 'nosniff',
    'Strict-Transport-Security': 'max-age=31536000',
    'Vary': 'Origin'
  };
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type';
  }
  return headers;
}

function json(request, data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: corsHeaders(request) });
}

export async function onRequestOptions({ request }) {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

export async function onRequestPost({ request, env }) {
  if (isForeignOrigin(request)) return json(request, { error: 'Forbidden' }, 403);

  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (!(await rateLimit(env, `web:${ip}`, RATE_LIMIT, 60, env.CHAT_RATE_LIMITER))) {
    return json(request, { error: 'Too many messages — please wait a minute and try again.' }, 429);
  }

  const raw = await readTextLimited(request, MAX_BODY_BYTES);
  if (raw === null) return json(request, { error: 'That message is too long.' }, 413);

  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json(request, { error: 'Invalid JSON body' }, 400);
  }

  const messages = sanitizeMessages(body?.messages);
  if (messages.at(-1)?.role !== 'user') {
    return json(request, { error: 'messages must end with a user message' }, 400);
  }

  try {
    const text = await answer({ messages, channel: 'web', env });
    // Same response shape the widget already reads: data.choices[0].message.content
    return json(request, { choices: [{ message: { role: 'assistant', content: text } }] });
  } catch (err) {
    console.error('chat error:', err.message);
    const status = err.status === 429 ? 429 : 502;
    const message = status === 429
      ? 'The assistant is busy right now — please try again shortly.'
      : 'The assistant is unavailable right now. Please email stephantaljaard24@gmail.com.';
    return json(request, { error: message }, status);
  }
}
