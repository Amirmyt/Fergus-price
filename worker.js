const UPSTREAM =
  'https://backend.gheymat.online/api/prices?quote_currency=IRT&price_source=GHEYMAT';
const TTL = 360; // 6 minutes

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === '/api/prices') {
      const cache = caches.default;
      const key = new Request(url.origin + '/api/prices');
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
          },
        });
        ctx.waitUntil(cache.put(key, res.clone()));
        return res;
      } catch (e) {
        return new Response(JSON.stringify({ error: 'upstream' }), {
          status: 502,
          headers: { 'content-type': 'application/json' },
        });
      }
    }

    return env.ASSETS.fetch(request);
  },
};
