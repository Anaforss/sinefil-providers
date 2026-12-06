const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function provider(file, fetch) {
  const context = vm.createContext({
    module: { exports: {} }, fetch, setTimeout, clearTimeout, AbortController, AbortSignal,
    console: { log() {}, error() {}, warn() {} }, TMDB_API_KEY: 'fixture',
  });
  const source = fs.readFileSync(path.join(__dirname, '../providers', file), 'utf8');
  vm.runInContext(source, context);
  return context;
}

test('ÇizgiVeDizi uses the canonical host and selects the stated episode number', async () => {
  const context = provider('cizgivedizi.js', async (input, options) => {
    const url = new URL(input);
    assert.equal(url.origin, 'https://cizgivedizi.net');
    assert.equal(options.headers.Referer, 'https://cizgivedizi.net/');
    assert.equal(url.searchParams.get('ajax'), 'episodes');
    return Response.json({ all: [
      { display_id: 2, link: '/dizi/gmb/gumball/2/two' },
      { display_id: '1', link: '/dizi/gmb/gumball/1/one' },
    ] });
  });
  const url = await context.fetchEpUrl({ id: 'gmb', slug: 'gumball' }, 1);
  assert.equal(url, 'https://cizgivedizi.net/dizi/gmb/gumball/1/one');
});

test('PuhuTV reads the slug from generated movie and episode IDs and stays in the requested season', async () => {
  const lookups = [];
  const context = provider('puhutv.js', async (input) => {
    const url = new URL(input);
    if (url.hostname === 'raw.githubusercontent.com') return new Response('', { status: 404 });
    if (url.hostname === 'dygvideo.dygdigital.com') {
      const id = url.searchParams.get('ReferenceId');
      lookups.push(id);
      return Response.json({ data: { flavors: { hls: `https://media.example/${id}.m3u8` } } });
    }
    const pageProps = url.pathname === '/test-film' ? {
      movieAssets: { data: { name: 'Test Film', video_id: 'film-video' } },
    } : {
      details: { data: { name: 'Test Dizi' } },
      episodeData: { data: [
        { name: '2. Sezon', episodes: [{ name: 'Bölüm', video_id: 's2e1', meta: { position: '1' } }] },
        { name: '1. Sezon', episodes: [{ name: 'Bölüm', video_id: 's1e1', meta: { position: 1 } }] },
      ] },
    };
    assert.ok(['/test-film', '/test-dizi'].includes(url.pathname), url.pathname);
    return new Response(`<script type="application/json" id="__NEXT_DATA__">${JSON.stringify({ props: { pageProps } })}</script>`);
  });
  const { getMeta, getStreams } = context.module.exports;
  const movie = await getMeta('puhutv:movie:test-film');
  assert.equal((await getStreams(movie.meta.videos[0].id))[0].url, 'https://media.example/film-video.m3u8');
  const show = await getMeta('puhutv:show:test-dizi');
  const episode = show.meta.videos.find(v => v.season === 2 && v.episode === 1);
  assert.equal((await getStreams(episode.id))[0].url, 'https://media.example/s2e1.m3u8');
  assert.equal((await getStreams('puhutv:ep:test-dizi:3:1')).length, 0);
  assert.deepEqual(lookups, ['film-video', 's2e1']);
});

test('FullHDFilm ignores similar titles and other release years and accepts a plain iframe', async () => {
  const opened = [];
  const searchResult = (slug, title, year) => `<li class="film"><a class="tt" href="/film/${slug}/"></a>` +
    `<span class="film-title">${title}</span><span class="film-yil">${year}</span></li>`;
  const context = provider('fullhdfilm.js', async (input) => {
    const url = new URL(input);
    if (url.hostname === 'api.themoviedb.org') {
      return Response.json({ title: 'Inception', original_title: 'Inception', release_date: '2010-07-16' });
    }
    if (url.pathname.startsWith('/arama/')) {
      return new Response([
        searchResult('another-inception', 'Another Inception', 2010),
        searchResult('remake', 'Inception', 2023),
        searchResult('correct', 'Inception', 2010),
      ].join(''));
    }
    if (url.hostname === 'player.example') return new Response('<source src="https://media.example/v.m3u8">');
    opened.push(url.pathname);
    return new Response('<iframe src="https://player.example/embed/123"></iframe>');
  });
  const streams = await context.module.exports.getStreams('27205');
  assert.deepEqual(opened, ['/film/correct/']);
  assert.equal(streams[0].url, 'https://media.example/v.m3u8');
});
