// Worker entry point. Static files in ./public are served by Cloudflare directly;
// only /api/* requests reach this code (see "run_worker_first" in wrangler.jsonc).
import * as chat from './api/chat.js';
import * as whatsapp from './api/whatsapp.js';
import * as telegram from './api/telegram.js';

const ROUTES = {
  '/api/chat': { OPTIONS: chat.onRequestOptions, POST: chat.onRequestPost },
  '/api/whatsapp': { GET: whatsapp.onRequestGet, POST: whatsapp.onRequestPost },
  '/api/telegram': { POST: telegram.onRequestPost }
};

// public/_headers only covers static files, so API responses set their own.
const API_HEADERS = {
  'Content-Type': 'application/json',
  'X-Content-Type-Options': 'nosniff',
  'Strict-Transport-Security': 'max-age=31536000'
};

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    const route = ROUTES[pathname.replace(/\/+$/, '')];
    const handler = route && route[request.method];

    if (!handler) {
      const status = route ? 405 : 404;
      return new Response(JSON.stringify({ error: route ? 'Method not allowed' : 'Not found' }), {
        status,
        headers: API_HEADERS
      });
    }
    try {
      return await handler({ request, env, waitUntil: p => ctx.waitUntil(p) });
    } catch (err) {
      console.error('Unhandled error:', pathname, err?.message);
      return new Response(JSON.stringify({ error: 'Something went wrong. Please try again later.' }), {
        status: 500,
        headers: API_HEADERS
      });
    }
  }
};
