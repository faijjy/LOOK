/**
 * Live market snapshot from CoinGecko (public API).
 * Used by /api/markets for the home marquee and the Markets page.
 */

const COINS_URL =
  'https://api.coingecko.com/api/v3/coins/markets' +
  '?vs_currency=usd&order=market_cap_desc&per_page=100&page=1' +
  '&sparkline=true&price_change_percentage=1h%2C24h%2C7d';
const GLOBAL_URL = 'https://api.coingecko.com/api/v3/global';

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function mapCoin(c) {
  const spark = c.sparkline_in_7d && Array.isArray(c.sparkline_in_7d.price) ? c.sparkline_in_7d.price : [];
  // Downsample sparkline for a smaller payload (~168 pts -> ~48).
  const step = Math.max(1, Math.floor(spark.length / 48));
  const sparkline = [];
  for (let i = 0; i < spark.length; i += step) sparkline.push(Math.round(spark[i] * 1e6) / 1e6);

  return {
    id: c.id,
    rank: c.market_cap_rank || null,
    name: c.name,
    symbol: String(c.symbol || '').toUpperCase(),
    image: c.image || '',
    price: num(c.current_price),
    change1h: num(c.price_change_percentage_1h_in_currency),
    change24h: num(c.price_change_percentage_24h_in_currency ?? c.price_change_percentage_24h),
    change7d: num(c.price_change_percentage_7d_in_currency),
    marketCap: num(c.market_cap),
    volume24h: num(c.total_volume),
    supply: num(c.circulating_supply),
    sparkline
  };
}

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: {
      accept: 'application/json',
      'user-agent': 'LookCryptoBot/1.0 (+https://look.faijjy.workers.dev)'
    }
  });
  if (!res.ok) throw new Error('CoinGecko HTTP ' + res.status);
  return res.json();
}

export async function buildMarkets() {
  const [coins, globalRaw] = await Promise.all([fetchJson(COINS_URL), fetchJson(GLOBAL_URL)]);
  const g = (globalRaw && globalRaw.data) || {};
  const items = Array.isArray(coins) ? coins.map(mapCoin).filter((c) => c.price != null) : [];

  return {
    updatedAt: Date.now(),
    currency: 'usd',
    global: {
      marketCap: num(g.total_market_cap && g.total_market_cap.usd),
      marketCapChange24h: num(g.market_cap_change_percentage_24h_usd),
      volume24h: num(g.total_volume && g.total_volume.usd),
      btcDominance: num(g.market_cap_percentage && g.market_cap_percentage.btc),
      ethDominance: num(g.market_cap_percentage && g.market_cap_percentage.eth),
      coins: num(g.active_cryptocurrencies)
    },
    count: items.length,
    items
  };
}
