/**
 * Crypto events calendar for /api/events.
 * Primary: StayTuned topic feeds (sourced from CoinMarketCal — the main crypto event calendar).
 * Optional: CoinMarketCal API when COINMARKETCAL_API_KEY is set (richer window).
 */

const TOPICS = ['crypto-events', 'crypto-holidays'];
const ST_TOPIC = (slug) => 'https://stay-tuned.io/api/topics/' + slug + '/events';
const CMC_API = 'https://api.coinmarketcal.com/v2/events?limit=50&sortBy=date_asc';

function numDate(iso) {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : null;
}

function cmcUrlFromSlug(slug) {
  const m = String(slug || '').match(/cmc(\d+)$/i);
  if (m) return 'https://coinmarketcal.com/en/event/' + m[1];
  return 'https://coinmarketcal.com/en';
}

function mapStayTuned(ev) {
  const start = numDate(ev.starts_at);
  if (!start) return null;
  const title = String(ev.title || '').trim();
  if (!title) return null;
  return {
    id: 'st-' + ev.id,
    title,
    summary: String(ev.ai_summary || ev.description || '').trim(),
    date: start,
    dateEnd: numDate(ev.ends_at),
    displayedDate: null,
    org: ev.org || null,
    coins: Array.isArray(ev.tags) ? ev.tags.filter((t) => t && t !== 'crypto') : [],
    source: 'CoinMarketCal',
    sourceDetail: 'via StayTuned',
    url: ev.source_url || cmcUrlFromSlug(ev.slug) || ('https://stay-tuned.io/en/events/' + ev.slug),
    category: ev.topic_slug === 'crypto-holidays' ? 'Holiday' : 'Market event'
  };
}

function mapCoinMarketCal(ev) {
  const start = numDate(ev.date);
  if (!start) return null;
  const title = String(ev.title || '').trim();
  if (!title) return null;
  const coins = Array.isArray(ev.coins)
    ? ev.coins.map((c) => (c && (c.symbol || c.name || c.fullname)) || null).filter(Boolean)
    : [];
  return {
    id: 'cmc-' + ev.id,
    title,
    summary: String(ev.description || '').trim(),
    date: start,
    dateEnd: numDate(ev.dateEnd) || null,
    displayedDate: ev.displayedDate || null,
    org: coins[0] || null,
    coins,
    source: 'CoinMarketCal',
    sourceDetail: null,
    url: ev.url || ('https://coinmarketcal.com/en/event/' + ev.id),
    category: Array.isArray(ev.categories) && ev.categories[0] ? ev.categories[0] : 'Market event'
  };
}

async function fetchJson(url, headers = {}) {
  const res = await fetch(url, {
    headers: {
      accept: 'application/json',
      'user-agent': 'Mozilla/5.0 (compatible; LookCryptoBot/1.0; +https://look.faijjy.workers.dev)',
      ...headers
    }
  });
  if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + url.split('?')[0]);
  return res.json();
}

async function fromStayTuned() {
  const results = await Promise.allSettled(TOPICS.map((slug) => fetchJson(ST_TOPIC(slug))));
  let all = [];
  const sources = [];
  results.forEach((r, i) => {
    if (r.status === 'fulfilled' && Array.isArray(r.value)) {
      sources.push(TOPICS[i]);
      all = all.concat(r.value.map(mapStayTuned).filter(Boolean));
    }
  });
  return { items: all, sources };
}

async function fromCoinMarketCal(apiKey) {
  const data = await fetchJson(CMC_API, { 'x-api-key': apiKey });
  const list = Array.isArray(data) ? data : Array.isArray(data.body) ? data.body : Array.isArray(data.data) ? data.data : [];
  return list.map(mapCoinMarketCal).filter(Boolean);
}

export async function buildEvents(env = {}) {
  let items = [];
  let feedSources = [];
  let provider = 'staytuned';

  if (env.COINMARKETCAL_API_KEY) {
    try {
      items = await fromCoinMarketCal(env.COINMARKETCAL_API_KEY);
      provider = 'coinmarketcal';
      feedSources = ['CoinMarketCal API'];
    } catch (_) {
      /* fall through */
    }
  }

  if (!items.length) {
    const st = await fromStayTuned();
    items = st.items;
    feedSources = st.sources;
    provider = 'staytuned';
  }

  const now = Date.now() - 12 * 60 * 60 * 1000; // include events from earlier today
  const seen = new Set();
  items = items
    .filter((ev) => ev.date >= now)
    .sort((a, b) => a.date - b.date)
    .filter((ev) => {
      const key = (ev.title + '|' + ev.date).toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 80);

  return {
    updatedAt: Date.now(),
    provider,
    sources: feedSources,
    publishers: ['CoinMarketCal'],
    count: items.length,
    items
  };
}
