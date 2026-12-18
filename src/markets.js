/**
 * Live market snapshot for /api/markets (home marquee + Markets page).
 * Tries CoinGecko first; falls back to CoinPaprika (more reliable from Cloudflare Workers IPs).
 */

const GECKO_COINS =
  'https://api.coingecko.com/api/v3/coins/markets' +
  '?vs_currency=usd&order=market_cap_desc&per_page=100&page=1' +
  '&sparkline=true&price_change_percentage=1h%2C24h%2C7d';
const GECKO_GLOBAL = 'https://api.coingecko.com/api/v3/global';
const PAPRIKA_TICKERS = 'https://api.coinpaprika.com/v1/tickers?quotes=USD';
const PAPRIKA_GLOBAL = 'https://api.coinpaprika.com/v1/global';

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function downsample(spark) {
  if (!Array.isArray(spark) || !spark.length) return [];
  const step = Math.max(1, Math.floor(spark.length / 48));
  const out = [];
  for (let i = 0; i < spark.length; i += step) out.push(Math.round(spark[i] * 1e6) / 1e6);
  return out;
}

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: {
      accept: 'application/json',
      'user-agent': 'Mozilla/5.0 (compatible; LookCrypto/1.0)'
    }
  });
  if (!res.ok) throw new Error('HTTP ' + res.status + ' for ' + url.split('?')[0]);
  return res.json();
}

function fromGecko(coins, globalRaw) {
  const g = (globalRaw && globalRaw.data) || {};
  const items = (Array.isArray(coins) ? coins : []).map((c) => ({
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
    sparkline: downsample(c.sparkline_in_7d && c.sparkline_in_7d.price)
  })).filter((c) => c.price != null);

  return {
    source: 'coingecko',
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

function fromPaprika(tickers, globalRaw) {
  const g = globalRaw || {};
  const items = (Array.isArray(tickers) ? tickers : [])
    .slice()
    .sort((a, b) => (a.rank || 9999) - (b.rank || 9999))
    .slice(0, 100)
    .map((c) => {
      const q = (c.quotes && c.quotes.USD) || {};
      return {
        id: c.id,
        rank: c.rank || null,
        name: c.name,
        symbol: String(c.symbol || '').toUpperCase(),
        image: c.id ? 'https://static.coinpaprika.com/coin/' + c.id + '/logo.png' : '',
        price: num(q.price),
        change1h: num(q.percent_change_1h),
        change24h: num(q.percent_change_24h),
        change7d: num(q.percent_change_7d),
        marketCap: num(q.market_cap),
        volume24h: num(q.volume_24h),
        supply: num(c.circulating_supply),
        sparkline: []
      };
    })
    .filter((c) => c.price != null);

  return {
    source: 'coinpaprika',
    updatedAt: Date.now(),
    currency: 'usd',
    global: {
      marketCap: num(g.market_cap_usd),
      marketCapChange24h: num(g.market_cap_change_24h),
      volume24h: num(g.volume_24h_usd),
      btcDominance: num(g.bitcoin_dominance_percentage),
      ethDominance: null,
      coins: num(g.cryptocurrencies_number)
    },
    count: items.length,
    items
  };
}

export async function buildMarkets() {
  try {
    const [coins, globalRaw] = await Promise.all([fetchJson(GECKO_COINS), fetchJson(GECKO_GLOBAL)]);
    const data = fromGecko(coins, globalRaw);
    if (data.count) return data;
  } catch (_) {
    /* fall through */
  }

  const [tickers, globalRaw] = await Promise.all([fetchJson(PAPRIKA_TICKERS), fetchJson(PAPRIKA_GLOBAL)]);
  const data = fromPaprika(tickers, globalRaw);
  if (!data.count) throw new Error('No market rows from providers');
  return data;
}
