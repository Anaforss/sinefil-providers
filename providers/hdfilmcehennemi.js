// HDFilmCehennemi for the Sinefil plugin runtime.
// Adapted from Batuhan4/hdfilmcehennemi-stremio @ c8cb041dba63b472c86e2f842bd0a68d06ac9d79
// Copyright (c) 2024 enXov. MIT License: LICENSE.
// The plugin uses the device's own fetch implementation and returns native playback URLs.

const cheerio = require('cheerio');
const SITE = 'https://www.hdfilmcehennemi.is';
const EMBED = 'https://hdfilmcehennemi.mobi';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const HTML_HEADERS = {
    'User-Agent': UA,
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'tr-TR,tr;q=0.9,en;q=0.8'
};
const imdbPattern = /^tt\d{7,10}$/;
const siteHosts = new Set(['www.hdfilmcehennemi.is', 'hdfilmcehennemi.is']);
const embedHosts = new Set([...siteHosts, 'www.hdfilmcehennemi.mobi', 'hdfilmcehennemi.mobi']);

function httpsUrl(value, base) {
    if (typeof value !== 'string' || !value.trim()) return null;
    value = value.trim();
    if (value.startsWith('//')) value = 'https:' + value;
    if (/^[a-z][a-z0-9+.-]*:/i.test(value) && !/^https:\/\//i.test(value)) return null;
    if (/^https:\/\/[^/\s?#]*@/i.test(value) || value.startsWith('#')) return null;
    try {
        const url = new URL(value, base);
        return url.protocol === 'https:' && url.hostname && !url.username && !url.password ? url : null;
    } catch {
        return null;
    }
}

function isChallenge(body) {
    return /<title>\s*Just a moment|cf-browser-verification|cf-mitigated/i.test(body);
}

async function request(url, headers = HTML_HEADERS, allowedHosts = null) {
    const response = await fetch(url, { headers });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const finalUrl = httpsUrl(response.url || url, url);
    if (!finalUrl || (allowedHosts && !allowedHosts.has(finalUrl.hostname))) throw new Error('Unexpected response host');
    const body = await response.text();
    if (isChallenge(body)) throw new Error('Verification required');
    return { body, url: finalUrl.href, browserMedia: Array.isArray(response.browserMedia) ? response.browserMedia : [] };
}

function normalizeTitle(value) {
    return String(value || '').toLowerCase().replace(/[ıİ]/g, 'i').normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '').normalize('NFC').replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ').trim();
}

// Search cards may combine the localized and original titles in a single heading.
function matchesTitle(title, names) {
    const parts = title.split(/\s+[-–—]\s+/u);
    const candidates = [title, ...parts];
    for (let index = 1; index < parts.length; index++) {
        candidates.push(parts.slice(0, index).join(' '), parts.slice(index).join(' '));
    }
    return candidates.some(candidate => {
        const normalized = normalizeTitle(candidate);
        return normalized && names.includes(normalized);
    });
}

async function getIdentity(input, kind) {
    const raw = String(input || '').trim().replace(/^tmdb[:/]/i, '');
    if (imdbPattern.test(raw)) return { imdb: raw, names: [], year: null };
    const key = typeof TMDB_API_KEY === 'string' ? TMDB_API_KEY : '';
    if (!/^\d+$/.test(raw) || !key) return null;
    const url = `https://api.themoviedb.org/3/${kind}/${raw}?api_key=${encodeURIComponent(key)}&language=tr-TR&append_to_response=external_ids,alternative_titles`;
    const response = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!response.ok) return null;
    const item = await response.json();
    const imdb = item && (item.imdb_id || (item.external_ids && item.external_ids.imdb_id));
    if (!imdbPattern.test(imdb || '')) return null;
    const alternatives = item.alternative_titles || {};
    const names = [item.title, item.name, item.original_title, item.original_name];
    for (const alt of alternatives.titles || alternatives.results || []) {
        if (alt.iso_3166_1 === 'TR' || alt.iso_3166_1 === 'US' || alt.iso_3166_1 === 'GB') names.push(alt.title);
    }
    const year = parseInt(String(item.release_date || item.first_air_date || '').slice(0, 4), 10) || null;
    return { imdb, names: [...new Set(names.map(normalizeTitle).filter(Boolean))], year };
}

async function findContent(identity, kind) {
    const res = await request(`${SITE}/search/?q=${encodeURIComponent(identity.imdb)}`, {
        ...HTML_HEADERS, 'Accept': 'application/json', 'X-Requested-With': 'fetch'
    }, siteHosts);
    const data = JSON.parse(res.body);
    const matches = new Map();
    for (const snippet of Array.isArray(data.results) ? data.results : []) {
        if (typeof snippet !== 'string') continue;
        const $ = cheerio.load(snippet);
        const url = httpsUrl($('a').attr('href'), SITE);
        const title = $('h4.title').text().trim() || $('img').attr('alt') || '';
        const type = normalizeTitle($('.type').text());
        const year = parseInt($('.year').text(), 10) || null;
        if (!url || !siteHosts.has(url.hostname) || !title) continue;
        const isSeries = type === 'dizi' || url.pathname.startsWith('/dizi/');
        if (isSeries !== (kind === 'tv')) continue;
        if (identity.names.length && !matchesTitle(title, identity.names)) continue;
        if (identity.year && year && Math.abs(identity.year - year) > 1) continue;
        matches.set(url.href, { url: url.href, title });
    }
    return matches.size === 1 ? [...matches.values()][0] : null;
}

function seriesSlug(path) {
    return path.replace(/^hd-/, '').replace(/-izle(?:-\d+)?$/, '').replace(/-\d+$/, '');
}

function episodeLink(html, seriesUrl, season, episode) {
    const series = new URL(seriesUrl);
    const show = seriesSlug(series.pathname.split('/').filter(Boolean).pop() || '');
    const matches = new Set();
    const $ = cheerio.load(html);
    $('a').each((i, item) => {
        const url = httpsUrl($(item).attr('href'), seriesUrl);
        if (!url || !siteHosts.has(url.hostname)) return;
        const path = url.pathname;
        const match = path.match(/(?:^|[/-])(\d+)-sezon-(\d+)-bolum(?:[-/]|$)/i) ||
            path.match(/(?:^|[/-])sezon[/-](\d+)[/-]bolum[/-](\d+)(?:[-/]|$)/i);
        if (!match || Number(match[1]) !== season || Number(match[2]) !== episode) return;
        const prefix = path.slice(0, match.index).replace(/[/-]+$/, '');
        const candidate = seriesSlug(prefix.split('/').filter(Boolean).pop() || '');
        if (candidate !== show) return;
        matches.add(url.href);
    });
    return matches.size === 1 ? [...matches][0] : null;
}

function unpackJS(p, a, c, k) {
    k = k.split('|');

    function decode(word) {
        let n = 0;
        for (const char of word) {
            if (/\d/.test(char)) {
                n = n * a + parseInt(char);
            } else if (/[a-z]/.test(char)) {
                n = n * a + char.charCodeAt(0) - 'a'.charCodeAt(0) + 10;
            } else if (/[A-Z]/.test(char)) {
                n = n * a + char.charCodeAt(0) - 'A'.charCodeAt(0) + 36;
            }
        }
        return n < k.length && k[n] ? k[n] : word;
    }

    return p.replace(/\b\w+\b/g, decode);
}

/**
 * ROT13 cipher - shifts letters by 13 positions
 * @param {string} str - String to decode
 * @returns {string} ROT13 decoded string
 */
function rot13(str) {
    return str.replace(/[a-zA-Z]/g, function (c) {
        return String.fromCharCode(
            (c <= 'Z' ? 90 : 122) >= (c = c.charCodeAt(0) + 13) ? c : c - 26
        );
    });
}

/**
 * Apply character unmix with magic number
 * @param {string} value - String to unmix
 * @returns {string} Unmixed string
 */
function characterUnmix(value) {
    let unmix = '';
    for (let i = 0; i < value.length; i++) {
        let charCode = value.charCodeAt(i);
        charCode = (charCode - (399756995 % (i + 5)) + 256) % 256;
        unmix += String.fromCharCode(charCode);
    }
    return unmix;
}

/**
 * Try to decode with ROT13 first, then base64
 * @param {string} reversed - Reversed string
 * @returns {string} Decoded string
 */
function decodeVariant1(reversed) {
    // ROT13 → base64 → unmix
    let value = rot13(reversed);
    value = atob(value);
    return characterUnmix(value);
}

/**
 * Try to decode with base64 first, then ROT13
 * @param {string} reversed - Reversed string
 * @returns {string} Decoded string
 */
function decodeVariant2(reversed) {
    // base64 → ROT13 → unmix
    let value = atob(reversed);
    value = rot13(value);
    return characterUnmix(value);
}

/**
 * Try to decode with base64 first, then reverse, then ROT13
 * NEW algorithm as of Dec 2025 - reverse happens AFTER base64
 * @param {string} value - Raw joined string (not reversed)
 * @returns {string} Decoded string
 */
function decodeVariant3(value) {
    // base64 → reverse → ROT13 → unmix
    let result = atob(value);
    result = result.split('').reverse().join('');
    result = rot13(result);
    return characterUnmix(result);
}

/**
 * Parse the site's inline `dc_xxx` decoder function into an ordered list of
 * decode steps, plus the encoded parts array it is called with.
 *
 * As of mid-2026 the embed page no longer hides the decoder inside the packed
 * eval block — it emits a plain inline script like:
 *
 *   function dc_XXXX(value_parts) {
 *     let value = value_parts.join('');
 *     result = atob(result);                  // base64 decode
 *     result = result.split('').reverse()...  // reverse
 *     result = result.replace(/[a-zA-Z]/g, (o - base + 16) % 26 + base) // ROT-N
 *     charCode = ((charCode - (1372195828 % (i + 12))) % 256 + 256) % 256 // unmix
 *     acc = (acc + 6) % 256; plain = b ^ acc; acc = (acc + b) % 256  // rolling XOR (Aug 2026)
 *   }
 *   var s_YYYY = dc_XXXX(["...", "...", ...]);
 *
 * The step order, ROT shift and unmix magic/offset rotate per page, so instead
 * of hardcoding variants we parse the emitted function and interpret its steps.
 * A page may carry more than one dc_ function (e.g. multiple players); every
 * decoder that has a matching call site is returned so the caller can try each.
 *
 * @param {string} html - Raw iframe HTML
 * @returns {Array<{steps: Array<Object>, parts: string[]}>} Parsed decoders (empty if none present)
 */
function parseInlineDecoder(html) {
    const decoders = [];
    const fnRe = /function\s+(dc_\w+)\s*\(\s*[\w$]+\s*\)\s*\{([\s\S]*?)\n\}/g;
    let fnMatch;

    while ((fnMatch = fnRe.exec(html)) !== null) {
        const [, fnName, body] = fnMatch;

        // The call site: var s_xxx = dc_XXXX(["part1", "part2", ...]);
        const callMatch = html.match(new RegExp(fnName + '\\(\\s*\\[([^\\]]+)\\]\\s*\\)'));
        if (!callMatch) continue;
        const quotedParts = callMatch[1].match(/"([^"]+)"/g);
        if (!quotedParts) continue;
        const parts = quotedParts.map(s => s.slice(1, -1));

        // Scan the function body in statement order for known decode primitives
        const steps = [];
        const stepRe = /=\s*atob\(\s*result\s*\)|result\.split\(''\)\.reverse\(\)\.join\(''\)|\(o\s*-\s*base\s*\+\s*(\d+)\)\s*%\s*26|charCode\s*-\s*\((\d+)\s*%\s*\(i\s*\+\s*(\d+)\)\)|var\s+acc\s*=\s*(\d+)[\s\S]{0,240}?acc\s*=\s*\(\s*acc\s*\+\s*(\d+)\s*\)\s*%\s*256/g;
        let m;
        while ((m = stepRe.exec(body)) !== null) {
            if (m[0].includes('atob')) {
                steps.push({ op: 'base64' });
            } else if (m[0].includes('reverse')) {
                steps.push({ op: 'reverse' });
            } else if (m[1] !== undefined) {
                steps.push({ op: 'rot', shift: parseInt(m[1], 10) });
            } else if (m[2] !== undefined) {
                steps.push({ op: 'unmix', magic: parseInt(m[2], 10), offset: parseInt(m[3], 10) });
            } else {
                steps.push({ op: 'xor', seed: parseInt(m[4], 10), inc: parseInt(m[5], 10) });
            }
        }

        if (steps.length > 0) {
            decoders.push({ steps, parts });
        }
    }

    return decoders;
}

/**
 * Apply a parsed decode-step chain to the joined parts string.
 * @param {string[]} parts - Encoded parts array
 * @param {Array<Object>} steps - Steps from parseInlineDecoder
 * @returns {string} Decoded string (candidate video URL)
 */
function applyDecodeSteps(parts, steps) {
    let result = parts.join('');
    for (const step of steps) {
        switch (step.op) {
            case 'base64':
                result = atob(result);
                break;
            case 'reverse':
                result = result.split('').reverse().join('');
                break;
            case 'rot':
                result = result.replace(/[a-zA-Z]/g, (c) => {
                    const o = c.charCodeAt(0);
                    const base = o <= 90 ? 65 : 97;
                    return String.fromCharCode((o - base + step.shift) % 26 + base);
                });
                break;
            case 'unmix': {
                let unmix = '';
                for (let i = 0; i < result.length; i++) {
                    let charCode = result.charCodeAt(i);
                    charCode = ((charCode - (step.magic % (i + step.offset))) % 256 + 256) % 256;
                    unmix += String.fromCharCode(charCode);
                }
                result = unmix;
                break;
            }
            case 'xor': {
                // Rolling XOR with cipher feedback — the site's unmix step as of
                // Aug 2026, which replaced the older arithmetic `charCode - (magic % (i + offset))`:
                //   acc = seed;  per byte: acc = (acc + inc) % 256
                //                          plain = byte ^ acc
                //                          acc = (acc + byte) % 256
                let acc = step.seed;
                let xored = '';
                for (let i = 0; i < result.length; i++) {
                    const byte = result.charCodeAt(i);
                    acc = (acc + step.inc) % 256;
                    xored += String.fromCharCode(byte ^ acc);
                    acc = (acc + byte) % 256;
                }
                result = xored;
                break;
            }
        }
    }
    return result;
}

/**
 * Validate if a decoded string is a valid video URL
 * @param {string} url - Decoded URL candidate
 * @returns {boolean} True if it looks like a valid video URL
 */
function isValidVideoUrl(url) {
    return url &&
        typeof url === 'string' &&
        url.startsWith('https://') &&
        (url.includes('.m3u8') || url.includes('/hls/') || url.includes('.mp4'));
}

/**
 * Decode obfuscated video URL with auto-detection
 * The site rotates between multiple algorithm orders:
 *   - Variant 1: join → reverse → ROT13 → base64 → unmix
 *   - Variant 2: join → reverse → base64 → ROT13 → unmix
 *   - Variant 3: join → base64 → reverse → ROT13 → unmix (NEW Dec 2025)
 *
 * This function tries all variants and returns the one that produces a valid URL.
 *
 * @param {string[]} parts - Array of encoded parts
 * @returns {string|null} Decoded video URL, or null if no variant produced a valid URL
 */
function decodeVideoUrl(parts) {
    const value = parts.join('');

    // For Variants 1 & 2: Reverse the string first
    const reversed = value.split('').reverse().join('');

    // Try Variant 3 FIRST: base64 → reverse → ROT13 → unmix (NEW - most current)
    try {
        const result3 = decodeVariant3(value);
        if (isValidVideoUrl(result3)) {
            return result3;
        }
    } catch (e) {
    }

    // Try Variant 1: ROT13 → base64 → unmix
    try {
        const result1 = decodeVariant1(reversed);
        if (isValidVideoUrl(result1)) {
            return result1;
        }
    } catch (e) {
    }

    // Try Variant 2: base64 → ROT13 → unmix
    try {
        const result2 = decodeVariant2(reversed);
        if (isValidVideoUrl(result2)) {
            return result2;
        }
    } catch (e) {
    }

    // No variant produced a valid URL. Return null so callers can fall back
    // to alternative sources instead of handing the player a garbage URL.
    return null;
}


const SUB_LANG = { turkish:'tr', 'türkçe':'tr', turkce:'tr', english:'en', french:'fr', german:'de', spanish:'es', arabic:'ar', russian:'ru' };

function subtitleList(html, iframeUrl, headers) {
    const subs = new Map();
    function add(rawUrl, lang, label) {
        const url = httpsUrl(rawUrl, iframeUrl);
        if (!url || subs.has(url.href)) return;
        const language = (lang || SUB_LANG[String(label || '').toLowerCase()] || 'und').toLowerCase();
        subs.set(url.href, {url:url.href, language, name:label || language, headers});
    }
    const $ = cheerio.load(html);
    $('video track').each((i, item) => {
        const track = $(item);
        add(track.attr('src'), track.attr('srclang'), track.attr('label'));
    });
    const tracks = html.match(/tracks\s*:\s*(\[[\s\S]*?\])/);
    if (tracks) {
        try {
            for (const track of JSON.parse(tracks[1])) {
                if (track && (!track.kind || ['captions','subtitles'].includes(track.kind))) add(track.file, null, track.label);
            }
        } catch { /* malformed player tracks */ }
    }
    return [...subs.values()];
}

function extractVideo(html) {
    for (const decoder of parseInlineDecoder(html)) {
        try {
            const url = applyDecodeSteps(decoder.parts, decoder.steps);
            if (isValidVideoUrl(url)) return {url, provisional:false};
        } catch { /* try next decoder */ }
    }
    const packed = html.match(/eval\(function\(p,a,c,k,e,d\)\{.*?\}\('(.+)',(\d+),(\d+),'([^']+)'/s);
    if (packed) {
        const decoded = unpackJS(packed[1], Number(packed[2]), Number(packed[3]), packed[4]);
        const parts = decoded.match(/dc_\w+\(\[([^\]]+)\]\)/);
        const quoted = parts && parts[1].match(/"([^"]+)"/g);
        if (quoted) {
            const url = decodeVideoUrl(quoted.map(part => part.slice(1,-1)));
            if (url) return {url, provisional:false};
        }
    }
    const $ = cheerio.load(html);
    let provisional = null;
    $('script[type="application/ld+json"]').each((i,item) => {
        if (provisional) return;
        try {
            const json = JSON.parse($(item).html());
            if (json.contentUrl && httpsUrl(json.contentUrl)) provisional = {url:json.contentUrl, provisional:true};
        } catch { /* malformed schema */ }
    });
    return provisional;
}

function playbackHeaders(iframe) {
    return {'User-Agent': UA, Referer: iframe.origin + '/', Origin: iframe.origin};
}

async function resolveIframe(iframeUrl, pageUrl) {
    const frame = await request(iframeUrl, {...HTML_HEADERS, Referer:pageUrl}, embedHosts);
    const decoded = extractVideo(frame.body);
    const candidates = [];
    if (decoded && !decoded.provisional) candidates.push(decoded);
    for (const item of frame.browserMedia) {
        if (item && typeof item.url === 'string') candidates.push({url:item.url, provisional:false, tracks:item.tracks});
    }
    if (decoded && decoded.provisional) candidates.push(decoded);
    const headers = playbackHeaders(new URL(frame.url));
    const seen = new Set();
    for (const video of candidates) {
        const url = httpsUrl(video.url, frame.url);
        if (!url || seen.has(url.href)) continue;
        seen.add(url.href);
        // Native players use the HLS master, including original and dubbed audio tracks.
        // Verify an actual HLS playlist; never download an MP4 body during source discovery.
        const mp4 = /\.mp4(?:$|[?#])/i.test(url.href);
        let audio = [];
        try {
            if (!mp4) {
                const manifest = await request(url.href, {...headers, Accept:'application/vnd.apple.mpegurl,*/*'});
                if (!/^[\s\uFEFF]*#EXTM3U\b/.test(manifest.body)) continue;
                audio = manifest.body.split(/\r?\n/).filter(line => /^#EXT-X-MEDIA:TYPE=AUDIO\b/.test(line))
                    .map(line => (line.match(/\bLANGUAGE="([^"]+)"/i) || line.match(/\bNAME="([^"]+)"/i) || [])[1] || '');
            } else if (video.provisional) {
                const response = await fetch(url.href, {method:'HEAD',headers});
                if (!response.ok || !/^(video\/mp4|application\/octet-stream)/i.test(response.headers.get('content-type') || '')) continue;
            }
            const subtitles = new Map(subtitleList(frame.body,frame.url,headers).map(sub => [sub.url,sub]));
            for (const track of Array.isArray(video.tracks) ? video.tracks : []) {
                if (!track) continue;
                const sub = httpsUrl(track.url,frame.url);
                if (!sub || subtitles.has(sub.href)) continue;
                const label = String(track.label || '');
                const language = String(track.language || SUB_LANG[label.toLowerCase()] || 'und').toLowerCase();
                subtitles.set(sub.href,{url:sub.href,language,name:label||language,headers});
            }
            return {url:url.href,headers,subtitles:[...subtitles.values()],format:mp4?'mp4':'m3u8',audio};
        } catch { /* try the next player candidate */ }
    }
    return null;
}
async function resolveContent(pageUrl) {
    const page = await request(pageUrl, HTML_HEADERS, siteHosts);
    if (new URL(page.url).pathname.replace(/\/$/,'') !== new URL(pageUrl).pathname.replace(/\/$/,'')) return null;
    const $ = cheerio.load(page.body);
    const frames = new Set();
    $('iframe').each((i,item) => {
        const frame = $(item);
        for (const attribute of ['data-src', 'src']) {
            const url = httpsUrl(frame.attr(attribute), page.url);
            if (url && embedHosts.has(url.hostname)) frames.add(url.href);
        }
    });
    // The upstream site publishes alternative player IDs next to the main iframe.
    for (const primary of [...frames]) {
        const match = new URL(primary).pathname.match(/\/embed\/([^/?]+)/);
        if (!match) continue;
        $('.alternative-link').each((i,item) => {
            const link = $(item);
            if (link.attr('data-active') === '1') return;
            let url = `${EMBED}/video/embed/${encodeURIComponent(match[1])}/`;
            if (link.text().trim().toLowerCase() === 'rapidrame') {
                const id = link.attr('data-video');
                if (!id) return;
                url += '?rapidrame_id=' + encodeURIComponent(id);
            }
            frames.add(url);
        });
    }
    for (const frame of frames) {
        try {
            const stream = await resolveIframe(frame, page.url);
            if (stream) return stream;
        } catch { /* try next published player */ }
    }
    return null;
}

module.exports.getStreams = async function getStreams(id, mediaType, season, episode) {
    try {
        const kind = mediaType === 'movie' ? 'movie' : ['tv','series','show'].includes(mediaType) ? 'tv' : null;
        if (!kind) return [];
        if (kind === 'tv' && (!Number.isInteger(Number(season)) || Number(season)<1 || !Number.isInteger(Number(episode)) || Number(episode)<1)) return [];
        const identity = await getIdentity(id,kind);
        if (!identity) return [];
        const content = await findContent(identity,kind);
        if (!content) return [];
        let pageUrl=content.url;
        if (kind === 'tv') {
            const seriesPage=await request(pageUrl,HTML_HEADERS,siteHosts);
            if (new URL(seriesPage.url).pathname.replace(/\/$/,'') !== new URL(pageUrl).pathname.replace(/\/$/,'')) return [];
            pageUrl=episodeLink(seriesPage.body,seriesPage.url,Number(season),Number(episode));
            if (!pageUrl) return [];
        }
        const stream=await resolveContent(pageUrl);
        if (!stream) return [];
        const languages=stream.audio.map(normalizeTitle);
        const turkish=languages.some(lang=>/^(?:tr|tur|turkish|turkce)(?: |$)/.test(lang));
        const original=languages.some(lang=>lang && !/^(?:tr|tur|turkish|turkce)(?: |$)/.test(lang));
        const language=turkish && original?'Türkçe / Orijinal':turkish?'Türkçe':undefined;
        return [{name:'HDFilmCehennemi',title:content.title,provider:'hdfilmcehennemi',url:stream.url,
            quality:'Auto',type:stream.format,language,headers:stream.headers,subtitles:stream.subtitles}];
    } catch (error) {
        // Access denied, expired links, malformed site data or unavailable metadata all yield no source.
        return [];
    }
};
