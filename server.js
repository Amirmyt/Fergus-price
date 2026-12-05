// Fergus Price - server (Node 18+, no dependencies)
// Run: node server.js   (PORT is read from the environment)
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const TTL = 6 * 60 * 1000; // 6 min => ~240 requests/day, under the 250 free limit
const URL_ALL =
  'https://backend.gheymat.online/api/prices?quote_currency=IRT&price_source=GHEYMAT';

let cache = { at: 0, body: null };

async function getPrices() {
  if (cache.body && Date.now() - cache.at < TTL) return cache;
  try {
    const r = await fetch(URL_ALL, { headers: { accept: 'application/json' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const json = await r.json();
    const map = {};
    for (const p of json.data || []) {
      map[p.base_currency?.symbol || p.symbol.split('-')[0]] = {
        price: Number(p.buy_price),
        change: Number(p.change),
        fresh: p.is_up_to_date,
      };
    }
    cache = { at: Date.now(), body: { updated: Date.now(), prices: map } };
  } catch (e) {
    console.error('fetch failed:', e.message); // keep serving the old cache
    if (!cache.body) throw e;
  }
  return cache;
}

http
  .createServer(async (req, res) => {
    if (req.url.startsWith('/api/prices')) {
      try {
        const c = await getPrices();
        res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
        res.end(JSON.stringify(c.body));
      } catch {
        res.writeHead(502, { 'content-type': 'application/json' });
        res.end('{"error":"upstream"}');
      }
      return;
    }
    fs.readFile(path.join(__dirname, 'index.html'), (err, data) => {
      if (err) { res.writeHead(500); return res.end('missing index.html'); }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(data);
    });
  })
  .listen(PORT, () => console.log('Fergus Price on :' + PORT));
