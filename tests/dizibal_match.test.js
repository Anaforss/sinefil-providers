const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const site = 'https://dizibal.icu';
const player = 'https://play2.pilavyerplay.top';
const stream = `${player}/api/stream.php?v=1`;
const page = slug => `<div data-player-type="embed" data-pv="${slug}"></div><script src="${player}/assets/js/core.js"></script>`;
const item = (kind, slug, title, year, alt = null) => ({ type: kind, title, alt, year, url: `${site}/${kind}/${slug}`, poster: `${site}/storage/tmdb/posters/w780/${slug}.webp` });

function run(info, results, pages, args, globals = {}) {
  const opened = [];
  const context = vm.createContext({
    module: { exports: {} }, TMDB_API_KEY: 'fixture', console: { log() {}, warn() {}, error() {} },
    setTimeout, clearTimeout, AbortController, URL,
    async fetch(input) {
      const url = String(input);
      if (url.startsWith('https://api.themoviedb.org/')) return Response.json(info);
      if (url.startsWith(`${player}/assets/js/s.php`)) return new Response(`<script>window.__PLAYER__ = ${JSON.stringify({ stream, subs: [], audios: [] })};</script>`);
      if (url === stream) return new Response('#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1,RESOLUTION=1920x1080\nv.m3u8');
      assert.ok(url.startsWith(`${site}/`), `beklenmeyen adres: ${url}`);
      const key = url.slice(site.length);
      if (key.startsWith('/ara/oneri')) return Response.json({ movies: [], series: [], anime: [], ...results });
      opened.push(key);
      return pages.includes(key) ? new Response(page(key)) : new Response('', { status: 404 });
    },
    ...globals,
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../providers/dizibal.js'), 'utf8'), context);
  return context.module.exports.getStreams(...args).then(streams => ({ streams: [...streams], opened }));
}

const baba = { title: 'The Godfather', original_title: 'The Godfather', release_date: '1972-03-14', translations: { translations: [{ iso_3166_1: 'TR', data: { title: 'Baba' } }] } };
const babas = [item('movie', 'baba-2', 'Baba', 2020), item('movie', 'baba-3', 'Baba', 1971), item('movie', 'baba', 'Baba', 1972)];

test('among same-named films only the one from the right year opens', async () => {
  const { streams, opened } = await run(baba, { movies: babas }, ['/movie/baba', '/movie/baba-2', '/movie/baba-3'], ['238', 'movie']);
  assert.equal(streams.length, 1);
  assert.deepEqual(opened, ['/movie/baba']);
});

test('a film without a player is not replaced by a same-named film from another year', async () => {
  const { streams, opened } = await run(baba, { movies: babas }, ['/movie/baba-2', '/movie/baba-3'], ['238', 'movie']);
  assert.equal(streams.length, 0);
  assert.deepEqual(opened, ['/movie/baba']);
});

test('a card without a year is not trusted', async () => {
  assert.equal((await run(baba, { movies: [item('movie', 'baba', 'Baba', null)] }, ['/movie/baba'], ['238', 'movie'])).streams.length, 0);
});

test('a one-year difference is accepted when no card has the exact year', async () => {
  assert.equal((await run(baba, { movies: [item('movie', 'baba', 'Baba', 1973)] }, ['/movie/baba'], ['238', 'movie'])).streams.length, 1);
});

test('the second name on a card matches, a longer name does not', async () => {
  const inception = { title: 'Inception', original_title: 'Inception', release_date: '2010-07-15' };
  const run1 = movies => run(inception, { movies }, ['/movie/baslangic', '/movie/x'], ['27205', 'movie']);
  assert.equal((await run1([item('movie', 'baslangic', 'Başlangıç', 2010, 'Inception')])).streams.length, 1);
  assert.equal((await run1([item('movie', 'x', 'Kobol', 2010, 'Inception: The Cobol Job')])).streams.length, 0);
});

test('series and anime open the requested episode', async () => {
  const dark = { name: 'Dark', original_name: 'Dark', first_air_date: '2017-12-01' };
  const found = await run(dark, { series: [item('series', 'dark-winds', 'Dark Winds', 2017), item('series', 'dark', 'Dark', 2017)] }, ['/series/dark/season/2/episode/3'], ['70523', 'tv', 2, 3]);
  assert.equal(found.streams.length, 1);
  assert.deepEqual(found.opened, ['/series/dark/season/2/episode/3']);
  const evil = { name: 'Resident Evil: Infinite Darkness', original_name: 'x', first_air_date: '2021-07-08' };
  const anime = await run(evil, { anime: [item('anime', 'resident-evil-infinite-darkness', 'RESIDENT EVIL: Infinite Darkness', 2021)] }, ['/anime/resident-evil-infinite-darkness/season/1/episode/1'], ['1', 'tv', 1, 1]);
  assert.equal(anime.streams.length, 1);
});

// Sinefil 1.1.72 waits for every timer a plugin starts, cleared ones too: 15 s late, the dub search dropped the result.
test('no timer is started where timers hold the result back', async () => {
  const count = async (extra) => {
    let started = 0;
    const setTimeoutCounted = (...a) => { started++; return setTimeout(...a); };
    const { streams } = await run(baba, { movies: babas }, ['/movie/baba'], ['238', 'movie'], { setTimeout: setTimeoutCounted, ...extra });
    assert.equal(streams.length, 1);
    return started;
  };
  assert.equal(await count({ __plugin_sleep: async () => {} }), 0);
  assert.ok(await count({}) > 0);
});
