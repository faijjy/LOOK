/**
 * /api/news — aggregates crypto headlines from public publisher RSS feeds.
 * Returns title, short excerpt-based summary, image, source, category and time.
 * Always links back to the original article. Cached at the edge for 5 minutes.
 */

const FEEDS = [
  { source: 'CoinDesk', url: 'https://www.coindesk.com/arc/outboundfeeds/rss/' },
  { source: 'Cointelegraph', url: 'https://cointelegraph.com/rss' },
  { source: 'Decrypt', url: 'https://decrypt.co/feed' },
  { source: 'Bitcoin Magazine', url: 'https://bitcoinmagazine.com/.rss/full/' },
  { source: 'CryptoSlate', url: 'https://cryptoslate.com/feed/' },
  { source: 'The Block', url: 'https://www.theblock.co/rss.xml' },
  { source: 'Bitcoinist', url: 'https://bitcoinist.com/feed/' },
  { source: 'NewsBTC', url: 'https://www.newsbtc.com/feed/' }
];

const PER_FEED = 20;
const MAX_ITEMS = 60;
const TIMEOUT_MS = 6000;
const SUMMARY_MIN_WORDS = 55;
const SUMMARY_MAX_WORDS = 65;

const CATEGORIES = [
  ['Regulation', /\b(sec|cftc|regulat\w*|lawsuit|court|ban|bill|senate|congress|mica|compliance|tax|legal|lawmakers?|treasury department|etf approval)\b/i],
  ['Bitcoin', /\b(bitcoin|btc|satoshi|halving|spot bitcoin|bitcoin etf)\b/i],
  ['Ethereum', /\b(ethereum|ether|eth|layer[- ]?2|l2|pectra|vitalik)\b/i],
  ['DeFi', /\b(defi|dex|uniswap|aave|lending|liquidity pool|yield|staking|stablecoin|usdc|usdt|tvl)\b/i],
  ['Altcoins', /\b(solana|sol|xrp|ripple|cardano|ada|dogecoin|doge|bnb|avalanche|avax|chainlink|link|polkadot|toncoin|ton|altcoins?|memecoins?|shiba|pepe)\b/i],
  ['Web3', /\b(nft|web3|metaverse|gaming|dao|airdrop|token launch|ai agents?)\b/i],
  ['Markets', /\b(price|prices|market|rally|slides?|drops?|surges?|plunges?|liquidations?|fear|greed|inflows?|outflows?|futures|options)\b/i]
];

/* ---------- small XML helpers (no dependencies) ---------- */

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”' };

function decodeEntities(s) {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => safeFromCode(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => safeFromCode(parseInt(d, 10)))
    .replace(/&([a-z]+);/gi, (m, n) => (ENTITIES[n.toLowerCase()] !== undefined ? ENTITIES[n.toLowerCase()] : m));
}

function safeFromCode(n) {
  try { return String.fromCodePoint(n); } catch (e) { return ''; }
}

function unCdata(s) {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
}

function getTag(xml, name) {
  const m = xml.match(new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + name + '>', 'i'));
  return m ? unCdata(m[1]).trim() : '';
}

function toPlainText(raw) {
  if (!raw) return '';
  const html = raw.includes('<') ? raw : decodeEntities(raw);
  const text = decodeEntities(
    html
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<br\s*\/?>|<\/p>|<\/div>|<\/li>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  );
  return text.replace(/\s+/g, ' ').trim();
}

function cleanUrl(u) {
  if (!u) return '';
  let url = decodeEntities(u.trim());
  if (url.startsWith('//')) url = 'https:' + url;
  if (url.startsWith('http://')) url = 'https://' + url.slice(7);
  return /^https:\/\//i.test(url) ? url : '';
}

function isImageUrl(url, type, medium) {
  if (medium && medium.toLowerCase() === 'image') return true;
  if (type && /^image\//i.test(type)) return true;
  if (type && /^(video|audio)\//i.test(type)) return false;
  return /\.(jpe?g|png|webp|gif|avif)(\?|$)/i.test(url);
}

function extractImage(itemXml) {
  const candidates = [];
  const re = /<(media:content|media:thumbnail|enclosure)\b([^>]*)>/gi;
  let m;
  while ((m = re.exec(itemXml))) {
    const attrs = m[2];
    const url = (attrs.match(/\burl\s*=\s*["']([^"']+)["']/i) || [])[1];
    if (!url) continue;
    const type = (attrs.match(/\btype\s*=\s*["']([^"']+)["']/i) || [])[1];
    const medium = (attrs.match(/\bmedium\s*=\s*["']([^"']+)["']/i) || [])[1];
    const width = parseInt((attrs.match(/\bwidth\s*=\s*["'](\d+)["']/i) || [])[1] || '0', 10);
    if (isImageUrl(url, type, medium) || m[1].toLowerCase() === 'media:thumbnail') {
      candidates.push({ url, width });
    }
  }
  if (candidates.length) {
    candidates.sort((a, b) => b.width - a.width);
    const best = cleanUrl(candidates[0].url);
    if (best) return best;
  }
  const html = unCdata(getTag(itemXml, 'content:encoded') + ' ' + getTag(itemXml, 'description'));
  const img = html.match(/<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/i) || decodeEntities(html).match(/<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/i);
  return img ? cleanUrl(img[1]) : '';
}

/* ---------- summary building ---------- */

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildSummary(descRaw, contentRaw, title, source) {
  let text = toPlainText(descRaw);
  // Excerpts are often short; fall back to the article body to reach ~60 words.
  if (text.split(' ').length < SUMMARY_MIN_WORDS) {
    const alt = toPlainText(contentRaw);
    if (alt.length > text.length) text = alt;
  }
  // Drop a leading publisher name and/or repeated headline.
  if (source) text = text.replace(new RegExp('^' + escapeRe(source) + '\\s+', 'i'), '');
  if (title) text = text.replace(new RegExp('^' + escapeRe(title) + '\\s*[:.\\-–—]?\\s*', 'i'), '');
  text = text
    .replace(/The post .{0,200}? appeared first on .*$/i, '')
    .replace(/\s*(Read more|Continue reading|Click here to read more|Read the full story on)\b.*$/i, '')
    .replace(/\s*Understand the crypto stories that matter.*$/i, '')
    .replace(/\s*\[(…|\.\.\.)\]\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text || text.toLowerCase() === (title || '').toLowerCase()) return '';

  // Split only where punctuation is followed by whitespace (keeps "$7.41" intact).
  const sentences = text.split(/(?<=[.!?]["'”’)]*)\s+(?=[A-Z"“‘'(\d$])/).filter(Boolean);
  let out = '';
  let words = 0;
  for (const s of sentences) {
    const w = s.trim().split(/\s+/).length;
    if (words + w > SUMMARY_MAX_WORDS && words >= SUMMARY_MIN_WORDS) break;
    if (words + w > SUMMARY_MAX_WORDS) {
      const room = SUMMARY_MAX_WORDS - words;
      out += (out ? ' ' : '') + s.trim().split(/\s+/).slice(0, room).join(' ').replace(/[,;:\-–—]+$/, '') + '…';
      words = SUMMARY_MAX_WORDS;
      break;
    }
    out += (out ? ' ' : '') + s.trim();
    words += w;
    if (words >= SUMMARY_MIN_WORDS) break;
  }
  return out.trim();
}

function classify(title, summary) {
  const hay = title + ' ' + summary;
  for (const [name, re] of CATEGORIES) if (re.test(title)) return name;
  for (const [name, re] of CATEGORIES) if (re.test(hay)) return name;
  return 'Markets';
}

function hashId(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/* ---------- fetching ---------- */

async function fetchFeed(feed) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(feed.url, {
      signal: ctrl.signal,
      headers: {
        'user-agent': 'Mozilla/5.0 (compatible; LookCryptoBot/1.0; +https://look-henna.vercel.app)',
        accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.5'
      }
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const xml = await res.text();
    const blocks = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
    const items = [];
    for (const block of blocks.slice(0, PER_FEED)) {
      const title = toPlainText(getTag(block, 'title'));
      let link = cleanUrl(getTag(block, 'link'));
      if (!link) link = cleanUrl((block.match(/<link[^>]*href=["']([^"']+)["']/i) || [])[1] || '');
      const date = new Date(getTag(block, 'pubDate') || getTag(block, 'dc:date') || getTag(block, 'published'));
      if (!title || !link || isNaN(date.getTime())) continue;
      const summary = buildSummary(getTag(block, 'description'), getTag(block, 'content:encoded'), title, feed.source);
      items.push({
        id: hashId(link),
        title,
        summary,
        url: link,
        image: extractImage(block),
        source: feed.source,
        category: classify(title, summary),
        publishedAt: Math.min(date.getTime(), Date.now())
      });
    }
    return items;
  } finally {
    clearTimeout(timer);
  }
}

async function getNews() {
  const results = await Promise.allSettled(FEEDS.map(fetchFeed));
  const okSources = [];
  const failed = [];
  let all = [];
  results.forEach((r, i) => {
    if (r.status === 'fulfilled' && r.value.length) {
      okSources.push(FEEDS[i].source);
      all = all.concat(r.value);
    } else {
      failed.push(FEEDS[i].source);
    }
  });

  const seen = new Set();
  const items = all
    .sort((a, b) => b.publishedAt - a.publishedAt)
    .filter((it) => {
      const key = it.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 70);
      if (seen.has(key) || seen.has(it.url)) return false;
      seen.add(key);
      seen.add(it.url);
      return true;
    })
    .slice(0, MAX_ITEMS);

  return { updatedAt: Date.now(), sources: okSources, failedSources: failed, count: items.length, items };
}

module.exports = async function handler(req, res) {
  try {
    const data = await getNews();
    if (!data.count) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(502).json({ error: 'No news sources reachable right now.', ...data });
    }
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=900');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.status(200).json(data);
  } catch (err) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(500).json({ error: 'Failed to build news feed.' });
  }
};

module.exports.getNews = getNews;
