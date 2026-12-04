/**
 * FilmEkseni - Nuvio Provider
 * Kaynak: filmekseni.pro (Türkçe Film & Dizi; eski adres filmekseni.cc)
 * Reverse engineered from FilmEkseni.cs3 CloudStream3 plugin
 *
 * 1.1.0: Site yeni altyapıya geçti. Arama /api/search (JSON), video listesi
 * sayfadaki videoPlayerData(JSON.parse('...')) içinde; her video EksenLoad
 * oynatıcısına (eksenload.top/eplayer/<link>) gider.
 */

const PROVIDER_ID = 'filmekseni';
const PROVIDER_NAME = 'Film Ekseni';
const MAIN_URL = 'https://filmekseni.pro';
const TMDB_API_KEY = (typeof globalThis !== "undefined" && globalThis.TMDB_API_KEY ? String(globalThis.TMDB_API_KEY) : "");
const TMDB_BASE = 'https://api.themoviedb.org/3';

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:150.0) Gecko/20100101 Firefox/150.0',
  'Referer': MAIN_URL + '/',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'tr-TR,tr;q=0.9,en;q=0.8',
};

const LANGUAGE_LABELS = {
  dual: 'Dublaj & Altyazı',
  tr: 'Türkçe Dublaj',
  dublaj: 'Türkçe Dublaj',
  altyazi: 'Türkçe Altyazı',
  en: 'Altyazı',
};

// ─── Yardımcı Fonksiyonlar ───────────────────────────────────────────────────

async function safeFetch(url, options = {}) {
  const merged = {
    headers: { ...HEADERS, ...(options.headers || {}) },
    skipSizeCheck: true,
    ...options,
  };
  merged.headers = { ...HEADERS, ...(options.headers || {}) };
  if (typeof fetchv2 === 'function') {
    try {
      return await fetchv2(
        url,
        merged.headers,
        merged.method || 'GET',
        merged.body || null,
        true,
        'utf-8'
      );
    } catch {}
  }
  return fetch(url, merged);
}

async function fetchText(url, options = {}) {
  const res = await safeFetch(url, options);
  return res && res.ok ? res.text() : '';
}

async function fetchJson(url, options = {}) {
  const res = await safeFetch(url, options);
  return res && res.ok ? res.json() : null;
}

function normalizeTitle(s) {
  return String(s || '')
    .toLocaleLowerCase('tr-TR')
    .replace(/[ıİ]/g, 'i').replace(/[şŞ]/g, 's').replace(/[ğĞ]/g, 'g')
    .replace(/[üÜ]/g, 'u').replace(/[öÖ]/g, 'o').replace(/[çÇ]/g, 'c')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function decodeBase64(value) {
  try {
    // Uygulamanın QuickJS ortamında TextDecoder yok; atob + percent-decode UTF-8'i çözer.
    const binary = atob(value || '');
    try {
      return decodeURIComponent(binary.split('').map(c => '%' + ('0' + c.charCodeAt(0).toString(16)).slice(-2)).join(''));
    } catch {
      return binary;
    }
  } catch {
    return '';
  }
}

function originOf(url) {
  const m = String(url || '').match(/^(https?:\/\/[^\/?#]+)/i);
  return m ? m[1] : '';
}

function decodeJsString(raw) {
  return String(raw || '')
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\\//g, '/')
    .replace(/\\'/g, "'");
}

// ─── TMDB Yardımcıları ───────────────────────────────────────────────────────

async function getTmdbInfo(tmdbId, mediaType) {
  const type = mediaType === 'tv' ? 'tv' : 'movie';
  const url =
    `${TMDB_BASE}/${type}/${tmdbId}` +
    `?api_key=${TMDB_API_KEY}` +
    `&language=tr-TR` +
    `&append_to_response=external_ids`;
  const data = await fetchJson(url);
  if (!data) return null;
  return {
    title: data.title || data.name || '',
    originalTitle: data.original_title || data.original_name || '',
    imdbId: data.imdb_id || (data.external_ids && data.external_ids.imdb_id) || null,
    year: (data.release_date || data.first_air_date || '').slice(0, 4),
  };
}

// ─── Arama ──────────────────────────────────────────────────────────────────

/**
 * /api/search?q= → { data: [{ id, title, slug, contentableType, releaseYear }] }
 * contentableType: App\Models\Movie | App\Models\TVSeries
 */
async function searchFilmEkseni(query) {
  const url = `${MAIN_URL}/api/search?q=${encodeURIComponent(query)}`;
  const data = await fetchJson(url, { headers: { Accept: 'application/json' } });
  return (data && Array.isArray(data.data)) ? data.data : [];
}

function isSeriesItem(item) {
  return /TVSeries|Series/i.test(item.contentableType || '') || /^dizi\//.test(item.slug || '');
}

function pickBest(results, mediaType, title, originalTitle, year) {
  const wantSeries = mediaType === 'tv';
  const typed = results.filter(item => isSeriesItem(item) === wantSeries);
  if (!typed.length) return null;
  const names = [normalizeTitle(title), normalizeTitle(originalTitle)].filter(Boolean);
  const sameName = typed.filter(item => names.includes(normalizeTitle(item.title)));
  const yearOk = item => !year || !item.releaseYear || Math.abs(Number(item.releaseYear) - Number(year)) <= 1;
  return sameName.find(yearOk) || (sameName.length && !year ? sameName[0] : null) ||
    typed.find(item => yearOk(item) && names.some(n => normalizeTitle(item.title).includes(n) && n.length > 3)) ||
    null;
}

// ─── Sayfadaki video listesi ─────────────────────────────────────────────────

/** videoPlayerData(JSON.parse('...')) → [{ lang, link, serviceName, quality, template }] */
function parseVideoList(html) {
  const match = html.match(/videoPlayerData\(JSON\.parse\('((?:[^'\\]|\\.)*)'\)/);
  if (!match) return [];
  let data;
  try {
    data = JSON.parse(decodeJsString(match[1]));
  } catch {
    return [];
  }
  const videos = [];
  for (const lang of Object.keys(data || {})) {
    const list = Array.isArray(data[lang]) ? data[lang] : [];
    for (const video of list) {
      if (!video || !video.link) continue;
      videos.push({
        lang,
        link: String(video.link),
        serviceName: video.service_name || video.service_slug || '',
        quality: video.quality || '',
        template: decodeBase64(video.template),
      });
    }
  }
  return videos;
}

function playerUrlFor(video) {
  if (/^https?:\/\//i.test(video.link)) return video.link;
  const src = (video.template.match(/(?:data-src|src)="([^"]+)"/i) || [])[1];
  if (!src) return null;
  const url = src.replace('{url}', encodeURIComponent(video.link));
  return url.startsWith('//') ? 'https:' + url : url;
}

// ─── EksenLoad Video Extractor ───────────────────────────────────────────────

/** eksenload.top/eplayer/<id> sayfasındaki jwplayer ayarından HLS adresi. */
async function extractEksenLoad(playerUrl) {
  const html = await fetchText(playerUrl, {
    headers: { Referer: MAIN_URL + '/' },
  });
  if (!html) return [];
  const text = decodeJsString(html).replace(/\\+\//g, '/').replace(/\\"/g, '"');
  const files = text.match(/https?:\/\/[^\s"'<>\\]+\.(?:m3u8|mp4)[^\s"'<>\\]*/gi) || [];
  const urls = Array.from(new Set(files));
  const master = urls.find(u => /master\.m3u8/i.test(u)) || urls.find(u => /\.m3u8/i.test(u)) || urls[0];
  if (!master) return [];
  return [{
    url: master,
    headers: { Referer: playerUrl, Origin: originOf(playerUrl), 'User-Agent': HEADERS['User-Agent'] },
  }];
}

// ─── Sayfa Yükleyici ─────────────────────────────────────────────────────────

async function loadStreamsFromPage(pageUrl) {
  const html = await fetchText(pageUrl);
  if (!html) return [];
  const videos = parseVideoList(html);
  const streams = [];
  for (const video of videos) {
    const playerUrl = playerUrlFor(video);
    if (!playerUrl) continue;
    const found = await extractEksenLoad(playerUrl);
    const langLabel = LANGUAGE_LABELS[video.lang] || video.lang;
    for (const s of found) {
      const quality = video.quality || 'Auto';
      streams.push({
        name: PROVIDER_NAME,
        title: `${PROVIDER_NAME} | ${video.serviceName || 'Sunucu'} · ${langLabel} (${quality})`,
        url: s.url,
        quality,
        isHls: /\.m3u8/i.test(s.url),
        format: /\.m3u8/i.test(s.url) ? 'hls' : 'mp4',
        provider: PROVIDER_ID,
        headers: s.headers,
        behaviorHints: { headers: s.headers },
      });
    }
  }
  return streams;
}

// ─── Ana getStreams Fonksiyonu ────────────────────────────────────────────────

async function getStreams(tmdbId, mediaType, seasonNum, episodeNum) {
  try {
    const isTv = mediaType === 'tv' || mediaType === 'series';
    const tmdbInfo = await getTmdbInfo(tmdbId, isTv ? 'tv' : 'movie');
    if (!tmdbInfo || !tmdbInfo.title) return [];

    const { title, originalTitle, year } = tmdbInfo;
    const type = isTv ? 'tv' : 'movie';

    let best = pickBest(await searchFilmEkseni(title), type, title, originalTitle, year);
    if (!best && originalTitle && originalTitle !== title) {
      best = pickBest(await searchFilmEkseni(originalTitle), type, title, originalTitle, year);
    }
    if (!best || !best.slug) return [];

    const slug = String(best.slug).replace(/^\/+|\/+$/g, '');
    const pageUrl = isTv
      ? `${MAIN_URL}/${slug}/sezon-${Number(seasonNum) || 1}/bolum-${Number(episodeNum) || 1}/`
      : `${MAIN_URL}/${slug}/`;

    return await loadStreamsFromPage(pageUrl);
  } catch (err) {
    return [];
  }
}

// ─── Export ──────────────────────────────────────────────────────────────────

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { getStreams };
} else {
  global.getStreams = getStreams;
}
