// Prefers a Cloudflare rate limiting binding when one is passed in: KV is eventually
// consistent, so parallel requests can all read the same count and slip through.
// The KV counter handles windows the binding can't (it only supports 10 or 60 seconds),
// with per-isolate memory as a last resort.
const memory = new Map();

export async function rateLimit(env, key, limit, windowSeconds, binding) {
  if (binding) return (await binding.limit({ key })).success;

  const bucket = Math.floor(Date.now() / 1000 / windowSeconds);
  const k = `rl:${key}:${bucket}`;

  if (env.CHAT_KV) {
    const current = parseInt((await env.CHAT_KV.get(k)) || '0', 10);
    if (current >= limit) return false;
    await env.CHAT_KV.put(k, String(current + 1), { expirationTtl: Math.max(60, windowSeconds * 2) });
    return true;
  }

  const current = memory.get(k) || 0;
  if (current >= limit) return false;
  memory.set(k, current + 1);
  if (memory.size > 5000) memory.clear();
  return true;
}
