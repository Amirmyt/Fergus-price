const GHEYMAT =
  'https://backend.gheymat.online/api/prices?quote_currency=IRT&price_source=GHEYMAT';
const TTL = 360; // 6 minutes

// Crypto list: [symbol shown in the app, CoinGecko id]
const CRYPTO = [
  ['BTC','bitcoin'],['TRX','tron'],['GRAM','the-open-network'],['USDT','tether'],['ETH','ethereum'],
  ['SHIB','shiba-inu'],['XRP','ripple'],['SOL','solana'],['BNB','binancecoin'],['DOGE','dogecoin'],
  ['ADA','cardano'],['BCH','bitcoin-cash'],['LINK','chainlink'],['ZEC','zcash'],['PEPE','pepe'],
  ['TAO','bittensor'],['AAVE','aave'],['BGB','bitget-token'],['OKB','okb'],['NEAR','near'],
  ['ETC','ethereum-classic'],['WLD','worldcoin-wld'],['APT','aptos'],['ONDO','ondo-finance'],
  ['KAS','kaspa'],['ARB','arbitrum'],['GT','gatechain-token'],['ALGO','algorand'],['ATOM','cosmos'],
  ['FIL','filecoin'],['KCS','kucoin-shares'],['VET','vechain'],['BONK','bonk'],['FLR','flare-networks'],
  ['SEI','sei-network'],['OP','optimism'],['CRV','curve-dao-token'],['XTZ','tezos'],['STX','blockstack'],
  ['DASH','dash'],['LDO','lido-dao'],['GRT','the-graph'],['JASMY','jasmycoin'],['WIF','dogwifcoin'],
  ['GALA','gala'],['SAND','the-sandbox'],['THETA','theta-token'],['MANA','decentraland'],['AR','arweave'],
  ['GLM','golem'],['XEC','ecash'],['1INCH','1inch'],['RUNE','thorchain'],['AXS','axie-infinity'],
  ['DYDX','dydx-chain'],['AIOZ','aioz-network'],['AKT','akash-network'],['MINA','mina-protocol'],
  ['ZIL','zilliqa'],['KAVA','kava'],['BLUR','blur'],['NOT','notcoin'],['MKR','maker'],['RENDER','render-token'],
  ['LTC','litecoin'],['AVAX','avalanche-2'],['DOT','polkadot'],['SUI','sui'],
];

async function build() {
  // 1) Iran market: currencies, gold, coins (toman)
  const r = await fetch(GHEYMAT, { headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error('gheymat ' + r.status);
  const json = await r.json();
  const fx = {};
  for (const p of json.data || []) {
    const sym = p.base_currency?.symbol || String(p.symbol || '').split('-')[0];
    fx[sym] = { price: Number(p.buy_price), change: Number(p.change) };
  }
  const usdt = fx.USDT?.price || 0;

  // 2) Crypto: dollar prices from CoinGecko, toman = usd * USDT price
  const crypto = {};
  try {
    const ids = CRYPTO.map(c => c[1]).join(',');
    const cg = await (await fetch(
      'https://api.coingecko.com/api/v3/simple/price?ids=' + ids +
      '&vs_currencies=usd&include_24hr_change=true',
      { headers: { accept: 'application/json', 'user-agent': 'fergus-price-bot' } }
    )).json();
    for (const [sym, id] of CRYPTO) {
      const x = cg[id];
      if (x?.usd) crypto[sym] = { usd: x.usd, change: x.usd_24h_change || 0 };
    }
  } catch (e) { /* fall back below */ }

  // fallback: coins already present in the Iran source, if CoinGecko is down
  if (usdt) {
    for (const [sym] of CRYPTO) {
      if (!crypto[sym] && fx[sym]?.price) crypto[sym] = { usd: fx[sym].price / usdt, change: fx[sym].change };
    }
  }
  return { updated: Date.now(), usdt, fx, crypto };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/api/prices') {
      const cache = caches.default;
      const key = new Request(url.origin + '/api/prices');
      const hit = await cache.match(key);
      if (hit) return hit;
      try {
        const body = await build();
        const res = new Response(JSON.stringify(body), {
          headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=' + TTL },
        });
        ctx.waitUntil(cache.put(key, res.clone()));
        return res;
      } catch (e) {
        return new Response(JSON.stringify({ error: 'upstream' }), {
          status: 502, headers: { 'content-type': 'application/json' },
        });
      }
    }
    return env.ASSETS.fetch(request);
  },
};
