#!/usr/bin/env node
/**
 * Canlı doğruluk denetimi: her sağlayıcı istenen yapımı mı açıyor?
 *
 * Ağ gerektirir ve TMDB anahtarı ister; CI'da çalışmaz, elle çalıştırılır:
 *   TMDB_API_KEY=... node tests/live_match_audit.js [sağlayıcı ...]
 *
 * Her sağlayıcı bilinen film ve dizilerle çağrılır. Kaynak dönerse, sağlayıcının sitede açtığı son
 * içerik sayfasının adresi (arama, API ve oynatıcı adresleri hariç) kelimelere bölünür. Kalıp
 * kelimeler (izle, hd, sezon, bölüm, yıl, sıra numarası…) atıldıktan sonra kalan her kelime,
 * yapımın Türkçe veya özgün adında geçmeli. "x-men-baslangic-wolverine" (Inception için) ya da
 * "baba-3" (Baba için) bu yüzden YANLIŞ sayılır. Sayfa açmadan doğrudan kimlikle çalışan
 * sağlayıcılar (Vidlink, Vidmody…) "kimlikle" olarak işaretlenir.
 *
 * Çıkış kodu: herhangi bir YANLIŞ varsa 1.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const KEY = process.env.TMDB_API_KEY || process.env.TMDB_KEY || '';
if (!KEY) {
  console.error('TMDB_API_KEY gerekli.');
  process.exit(2);
}

const CASES = [
  { id: '27205', type: 'movie' },  // Inception / Başlangıç (sitede "Başlangıç" adlı başka filmler de var)
  { id: '155', type: 'movie' },    // The Dark Knight / Kara Şövalye (devam filmi "Yükseliyor" var)
  { id: '238', type: 'movie' },    // The Godfather / Baba (Baba 2, Baba 3 var)
  { id: '603', type: 'movie' },    // The Matrix / Matrix (devam filmleri var)
  { id: '550', type: 'movie' },    // Fight Club / Dövüş Kulübü
  { id: '346648', type: 'movie' }, // Paddington 2
  { id: '1396', type: 'tv', s: 2, e: 3 },  // Breaking Bad (El Camino filmi var)
  { id: '70523', type: 'tv', s: 1, e: 1 }, // Dark (adında "dark" geçen çok yapım var)
  { id: '1668', type: 'tv', s: 1, e: 1 },  // Friends / Sıkı Dostlar (Goodfellas da "Sıkı Dostlar")
  { id: '61828', type: 'tv', s: 1, e: 1 }, // Detectorists (Türk sitelerinde genelde yok)
  { id: '80411', type: 'tv', s: 1, e: 1 }, // Erkenci Kuş (Türk dizisi)
];

const STOP = new Set(('izle hd full film filmi dizi dizisi tum bolumleri bolum sezon turkce dublaj altyazili ' +
  'altyazi tr en the a an ve and of 1080p 720p 4k fhd online seyret watch hdizle bluray movie movies series ' +
  'season episode sezonlar bolumler').split(' '));
// Alan adı taşınmaları (jetfilmizle.net → .eu) yönlendirme sayılmaz; yalnızca yol karşılaştırılır.
function pathOf(u) {
  try { return new URL(u).pathname.replace(/\/+$/, ''); } catch { return u; }
}
function sameSite(a, b) {
  try {
    const base = h => new URL(h).host.split('.').slice(-2, -1)[0];
    return base(a) === base(b);
  } catch { return false; }
}
const IGNORE_HOSTS = /themoviedb|githubusercontent|youtube\.com|googlevideo|vixolity|enc-dec|vidlink|vidmody|player|embed|vidmoly|ok\.ru|sibnet|pilavyer|vidpapi|vidrame|vidmoxy|fastplay|setplay|filmizle\.in|eksenload|ksdpictures|pixeldrain|dzen|rapidplay|okcdn|cdn/i;

const norm = t => String(t || '').toLocaleLowerCase('tr-TR')
  .replace(/[ıi̇]/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c')
  .replace(/[âà]/g, 'a').replace(/[îì]/g, 'i').replace(/[ûù]/g, 'u')
  .replace(/[^a-z0-9]+/g, ' ').trim();

function slugTokens(url) {
  let p;
  try { p = decodeURIComponent(new URL(url).pathname); } catch { return []; }
  const parts = norm(p.replace(/\.(html?|php)$/, '')).split(' ').filter(Boolean);
  const out = [];
  for (let i = 0; i < parts.length; i++) {
    const w = parts[i];
    const prev = parts[i - 1] || '', next = parts[i + 1] || '';
    if (STOP.has(w)) continue;
    if (/^(19|20)\d{2}$/.test(w)) continue;                       // yıl
    if (/^\d+$/.test(w) && (STOP.has(prev) || STOP.has(next) || i === parts.length - 1 && STOP.has(prev))) continue; // sezon/bölüm/sıra no
    if (/^\d+$/.test(w) && i === parts.length - 1 && parts.length > 1 && /^(izle|hd)$/.test(prev)) continue;
    if (/^hd\d+$/.test(w)) continue;                                // sıra eki: friends-hd3, ...-hd08
    if (w === '1' && i === parts.length - 1) continue;               // sıra eki: baba-1 (ama baba-3 değil)
    out.push(w);
  }
  return out;
}

async function tmdbNames(c) {
  const kind = c.type === 'movie' ? 'movie' : 'tv';
  const names = [];
  let year = '';
  for (const lang of ['tr-TR', 'en-US']) {
    const d = await (await fetch(`https://api.themoviedb.org/3/${kind}/${c.id}?api_key=${KEY}&language=${lang}&append_to_response=alternative_titles`)).json();
    names.push(d.title || d.name, d.original_title || d.original_name);
    // Resmî alternatif adlar da geçerli ("Batman 2: Kara Şövalye" = The Dark Knight). Yalnız TR/US/GB kayıtları.
    const alts = (d.alternative_titles && (d.alternative_titles.titles || d.alternative_titles.results)) || [];
    for (const a of alts) if (/^(TR|US|GB)$/.test(a.iso_3166_1 || '')) names.push(a.title);
    year = String(d.release_date || d.first_air_date || '').slice(0, 4);
  }
  return { names: [...new Set(names.filter(Boolean))], year };
}

async function runProvider(file, c) {
  const pages = [];
  const f = async (u, o = {}) => {
    const url = String(u).replace('__TMDBKEY__', KEY);
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 20000);
    try {
      const r = await fetch(url, { ...o, signal: o.signal || ctl.signal });
      const finalUrl = r.url || url;
      const isContentPage = r.ok &&
        !IGNORE_HOSTS.test(new URL(finalUrl).host) &&
        !/[?&](s|q|ara|search|op)=|\/search|\/ara\b|admin-ajax|\/api\/|\/player\/|\/list\/|\/dl\b|\/embed/i.test(finalUrl) &&
        /text\/html/i.test(r.headers.get('content-type') || '') &&
        (pages.length === 0 || sameSite(pages[0].url, finalUrl));
      if (isContentPage) pages.push({ url: finalUrl, redirected: pathOf(finalUrl) !== pathOf(url) });
      return r;
    } finally { clearTimeout(t); }
  };
  const mod = { exports: {} };
  const ctx = vm.createContext({
    module: mod, exports: mod.exports, fetch: f,
    require: n => (/cheerio/.test(n) ? require('cheerio') : require(n)),
    console: { log() {}, warn() {}, error() {}, info() {}, debug() {} },
    setTimeout, clearTimeout, setInterval, clearInterval, AbortController, AbortSignal, URL, URLSearchParams,
    atob, btoa, Buffer, Headers, Response, Request, FormData,
    TMDB_API_KEY: '__TMDBKEY__', SCRAPER_SETTINGS: {}, process: { env: {} },
  });
  ctx.globalThis = ctx; ctx.window = ctx; ctx.global = ctx; ctx.self = ctx;
  vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: file });
  const gs = mod.exports.getStreams || ctx.getStreams;
  const timeout = new Promise(res => setTimeout(() => res('TIMEOUT'), 75000));
  const res = await Promise.race([gs(c.id, c.type, c.s, c.e), timeout]);
  if (res === 'TIMEOUT') return { verdict: 'zaman aşımı' };
  const streams = (Array.isArray(res) ? res : []).filter(x => x && (x.url || x.ytId));
  if (!streams.length) return { verdict: '-' };
  // Sağlayıcının reddettiği yönlendirmeler yerine doğrudan açılan son sayfa esas alınır.
  const direct = pages.filter(p => !p.redirected);
  const chosen = (direct.length ? direct : pages)[(direct.length ? direct : pages).length - 1];
  const page = chosen && chosen.url;
  return { verdict: 'kaynak', page, streams: streams.length };
}

(async () => {
  let manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8')).scrapers;
  const only = process.argv.slice(2);
  if (only.length) manifest = manifest.filter(s => only.some(o => s.id.includes(o) || s.filename.includes(o)));
  let wrong = 0;
  for (const c of CASES) {
    const { names, year } = await tmdbNames(c);
    const allowed = new Set(names.flatMap(n => norm(n).split(' ')));
    console.log(`\n### ${c.type} ${c.id}: ${names.join(' / ')} (${year})`);
    const eligible = manifest.filter(s => (s.supportedTypes || []).includes(c.type === 'movie' ? 'movie' : 'tv'));
    const results = await Promise.all(eligible.map(async s => {
      try { return { s, ...(await runProvider(path.join(ROOT, s.filename), c)) }; }
      catch (e) { return { s, verdict: 'hata', err: e.message }; }
    }));
    for (const r of results) {
      if (r.verdict !== 'kaynak') continue;
      if (!r.page) { console.log(`  kimlikle  ${r.s.id}`); continue; }
      const extra = slugTokens(r.page).filter(w => !allowed.has(w));
      const ok = extra.length === 0;
      if (!ok) wrong++;
      console.log(`  ${ok ? 'doğru    ' : 'YANLIŞ   '} ${r.s.id.padEnd(22)} ${r.page.slice(0, 90)}${ok ? '' : '  fazla: ' + extra.join(',')}`);
    }
  }
  console.log(`\nYanlış eşleşme: ${wrong}`);
  process.exit(wrong ? 1 : 0);
})();
