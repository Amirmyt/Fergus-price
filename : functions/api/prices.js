// Cloudflare Pages Function -> served at /api/prices
const UPSTREAM =
  'https://backend.gheymat.online/api/prices?quote_currency=IRT&price_source=GHEYMAT';
const TTL = 360; // seconds (6 min)

export async function onRequestGet({ request, waitUntil }) {
  const cache = caches.default;
  const key = new Request(new URL('/api/prices', request.url).toString());

  const hit = await cache.match(key);
  if (hit) return hit;

  try {
    const r = await fetch(UPSTREAM, { headers: { accept: 'application/json' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const json = await r.json();

    const prices = {};
    for (const p of json.data || []) {
      const sym = p.base_currency?.symbol || String(p.symbol || '').split('-')[0];
      prices[sym] = { price: Number(p.buy_price), change: Number(p.change) };
    }

    const res = new Response(JSON.stringify({ updated: Date.now(), prices }), {
      headers: {
        'content-type': 'application/json',
        'cache-control': 'public, max-age=' + TTL,
        'access-control-allow-origin': '*',
      },
    });
    waitUntil(cache.put(key, res.clone()));
    return res;
  } catch (e) {
    return new Response(JSON.stringify({ error: 'upstream' }), {
      status: 502,
      headers: { 'content-type': 'application/json' },
    });
  }
}
