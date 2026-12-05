const UPSTREAM =
  'https://backend.gheymat.online/api/prices?quote_currency=IRT&price_source=GHEYMAT';
const TTL = 360; // 6 minutes

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    
    if (url.pathname === '/telegram') {
      if (request.method !== 'POST') {
        return new Response('Method not allowed', { status: 405 });
      }

      if (
        request.headers.get('X-Telegram-Bot-Api-Secret-Token') !==
        env.TELEGRAM_WEBHOOK_SECRET
      ) {
        return new Response('Unauthorized', { status: 401 });
      }

      const update = await request.json();
      const message = update.message;

      if (!message?.chat?.id || !message.text) {
        return new Response('OK');
      }

      const chatId = message.chat.id;
      const command = message.text.trim().split(/\s+/)[0].split('@')[0];

      let answer;

      if (command === '/start') {
        answer = 'سلام! 👋 به ربات قیمت ارز خوش آمدی.\n\nبرای دریافت قیمت‌ها دستور /price را بفرست.';
      } else if (command === '/price' || command === 'قیمت') {
        try {
          const r = await fetch(UPSTREAM, {
            headers: { accept: 'application/json' }
          });

          if (!r.ok) throw new Error('Price API error');

          const json = await r.json();
          const prices = {};

          for (const p of json.data || []) {
            const sym = p.base_currency?.symbol ||
              String(p.symbol || '').split('-')[0];

            prices[sym] = {
              price: Number(p.buy_price),
              change: Number(p.change)
            };
          }

          answer = '💰 قیمت‌های لحظه‌ای:\n\n' +
            Object.entries(prices).map(([symbol, p]) =>
              `${symbol}: ${p.price.toLocaleString('en-US')}`
            ).join('\n');

        } catch (e) {
          answer = 'دریافت قیمت‌ها با خطا مواجه شد. دوباره تلاش کن.';
        }
      } else {
        answer = 'برای دریافت قیمت‌ها دستور /price را ارسال کن.';
      }

      await fetch(
        `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text: answer
          })
        }
      );

      return new Response('OK');
    }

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
