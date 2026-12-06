const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function load(name, fetch, requireModule = require) {
  const context = vm.createContext({
    module: { exports: {} }, fetch, require: requireModule, URL, URLSearchParams,
    setTimeout, clearTimeout, AbortController, AbortSignal,
    console: { log() {}, error() {}, warn() {} }, TMDB_API_KEY: 'fixture',
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../providers', name + '.js'), 'utf8'), context);
  return context;
}

test('DiziYou checks the exact title and year and refuses a redirect to another show', async () => {
  const opened = [];
  let rows = [{ title: 'Dark Matter', href: '/dizi/dark-matter/' }];
  let destination = 'https://www.diziyou.one/dark-matter-2-sezon-1-bolum/';
  const cheerio = {
    load(html) {
      return selector => {
        if (typeof selector === 'object') return { text: () => selector.title, attr: () => selector.href };
        if (html === 'episode turkceAltyazili') {
          return { attr: () => selector === '#diziyouPlayer' ? '/player/42.html' : null };
        }
        return { each: fn => rows.forEach(row => fn.call(row)) };
      };
    },
  };
  const context = load('diziyou', async input => {
    const url = new URL(input);
    if (url.hostname === 'raw.githubusercontent.com') return new Response('', { status: 404 });
    if (url.hostname === 'api.themoviedb.org') {
      return Response.json({ name: 'Dark', original_name: 'Dark', first_air_date: '2017-12-01' });
    }
    if (url.searchParams.has('s')) return new Response('search');
    opened.push(url.pathname);
    return { ok: true, url: destination, text: async () => 'episode turkceAltyazili' };
  }, name => name === 'cheerio-without-node-native' ? cheerio : require(name));

  assert.equal((await context.module.exports.getStreams('70523', 'tv', 2, 1)).length, 0);
  assert.deepEqual(opened, []);
  rows = [...rows, { title: 'Dark (2022)', href: '/dizi/dark-remake/' }, { title: 'Dark (2017)', href: '/dizi/dark/' }];
  assert.equal((await context.module.exports.getStreams('70523', 'tv', 2, 1)).length, 0);
  assert.deepEqual(opened, ['/dark-2-sezon-1-bolum/']);
  destination = 'https://www.diziyou.love/dark-2-sezon-1-bolum/';
  assert.equal((await context.module.exports.getStreams('70523', 'tv', 2, 1)).length, 1);
});

test('YabancıDizi refuses similar and ambiguous series and keeps the requested episode', async () => {
  const opened = [];
  const context = load('yabancidizi', async () => new Response('', { status: 404 }));
  context.resolveTmdbInfo = async () => ({ title: 'Dark', year: '2017' });
  let results = [{ s_name: 'Dark Matter', s_link: 'dark-matter', s_type: '0' }];
  context.searchYabanciDizi = async () => results;
  context.extractStreamsFromEpisodePage = async url => {
    opened.push(new URL(url).pathname);
    return [{ url: 'https://media.example/clip.mp4' }];
  };
  assert.equal((await context.module.exports.getStreams('70523', 'tv', 2, 3)).length, 0);
  results.push({ s_name: 'Dark', s_link: 'dark-old', s_type: 0 }, { s_name: 'Dark', s_link: 'dark-new', s_type: 0 });
  assert.equal((await context.module.exports.getStreams('70523', 'tv', 2, 3)).length, 0);
  assert.deepEqual(opened, []);
  results[2].s_name = 'Dark (2017)';
  assert.equal((await context.module.exports.getStreams('70523', 'tv', 2, 3)).length, 1);
  assert.deepEqual(opened.pop(), '/dizi/dark-new/sezon-2/bolum-3');
  await context.module.exports.getStreams('yabancidizi:show:dark-new', 'tv', 3, 6);
  assert.deepEqual(opened, ['/dizi/dark-new/sezon-3/bolum-6']);
});

test('DiziPod never follows a similar show from a season page or an episode redirect', async () => {
  const opened = [];
  const context = load('dizipod', async input => {
    const url = new URL(input);
    opened.push(url.pathname);
    if (url.pathname === '/dark-2-sezon-3-bolum/' && opened.length === 1) {
      return { ok: true, url: 'https://dizipod.com/dark-matter-2-sezon-3-bolum/', text: async () => '<div data-post-id="1">' };
    }
    if (url.pathname === '/dizi/dark/dark-2-sezon/') {
      return new Response('<a href="/dark-matter-2-sezon-3-bolum/">Other</a><a href="/dark-2-sezon-3-bolum/">Correct</a>');
    }
    return new Response('<div data-post-id="42">');
  });
  assert.equal(await context.findEpisodePostId({ slug: 'dark' }, 2, 3), '42');
  assert.deepEqual(opened, ['/dark-2-sezon-3-bolum/', '/dizi/dark/dark-2-sezon/', '/dark-2-sezon-3-bolum/']);
});

test('DDizi reads the result title and only opens the matching series and explicit season', async () => {
  const opened = [];
  let includeCorrect = false;
  const context = load('ddizi', async input => {
    const url = new URL(input);
    if (url.hostname === 'raw.githubusercontent.com') return new Response('', { status: 404 });
    if (url.hostname === 'api.themoviedb.org') {
      return Response.json(url.pathname === '/3/tv/70523' ? {
        name: 'Dark', original_name: 'Dark', original_language: 'tr', seasons: [],
      } : {});
    }
    if (url.pathname === '/arama/') {
      return new Response('<a href="/diziler/dark-matter">Dark Matter</a>' +
        (includeCorrect ? '<a href="/diziler/dark">Dark</a>' : ''));
    }
    opened.push(url.pathname);
    return new Response('<a href="/izle/dark-matter-2-sezon-1-bolum">Other show</a>' +
      '<a href="/izle/dark-1-bolum">Season one</a>' + '<a href="/izle/dark-2-sezon-1-bolum">Correct</a>');
  });
  context.resolveOfficialYouTubeFallback = async () => [];
  context.extractStreamsFromEpisodePage = async url => {
    opened.push(new URL(url).pathname);
    return [{ url: 'https://media.example/correct.mp4' }];
  };
  assert.equal((await context.module.exports.getStreams('70523', 'tv', 2, 1)).length, 0);
  assert.deepEqual(opened, []);
  includeCorrect = true;
  assert.equal((await context.module.exports.getStreams('70523', 'tv', 2, 1)).length, 1);
  assert.deepEqual(opened, ['/diziler/dark/', '/izle/dark-2-sezon-1-bolum/']);
});

test('TvDiziler does not fall back to episode one when season two cannot be verified', async () => {
  let includeCorrect = false;
  const opened = [];
  const context = load('tvdiziler', async input => {
    const url = new URL(input);
    if (url.hostname === 'raw.githubusercontent.com') return new Response('', { status: 404 });
    return new Response('<a href="dark-1-bolum">1. Bölüm</a>' +
      '<a href="dark-matter-2-sezon-1-bolum">2. Sezon 1. Bölüm</a>' +
      (includeCorrect ? '<a href="dark-2-sezon-1-bolum">2. Sezon 1. Bölüm</a>' : ''));
  });
  context.resolveTmdbInfo = async () => ({ title: 'Dark', origTitle: 'Dark', seasons: [] });
  context.searchTvDiziler = async () => [{ slug: 'dark', title: 'Dark' }];
  context.resolveOfficialYouTubeFallback = async () => [];
  context.extractStreamsFromEpisodePage = async url => {
    opened.push(new URL(url).pathname);
    return [{ url: 'https://media.example/correct.mp4' }];
  };
  assert.equal((await context.module.exports.getStreams('70523', 'tv', 2, 1)).length, 0);
  assert.deepEqual(opened, []);
  includeCorrect = true;
  assert.equal((await context.module.exports.getStreams('70523', 'tv', 2, 1)).length, 1);
  assert.deepEqual(opened, ['/dark-2-sezon-1-bolum']);
});

for (const provider of ['ddizi', 'tvdiziler', 'trdiziizle']) {
  test(`${provider} requires the right YouTube episode and selects the highest supplied muxed MP4`, async () => {
    const opened = [];
    const context = load(provider, async (input, options) => {
      const url = new URL(input);
      if (url.pathname === '/results') {
        return new Response(['bad00000001', 'bad00000002', 'good0000001'].map(videoId => JSON.stringify({ videoId })).join(''));
      }
      const id = JSON.parse(options.body).videoId;
      opened.push(id);
      const title = {
        bad00000001: 'Dark Matter 2. Sezon 3. Bölüm',
        bad00000002: 'Dark 1. Sezon 3. Bölüm',
        good0000001: 'Dark 2. Sezon 3. Bölüm',
      }[id];
      return Response.json({ videoDetails: { title, lengthSeconds: '3000' }, streamingData: { formats: [
        { url: 'https://media.example/360.mp4', mimeType: 'video/mp4', qualityLabel: '360p', height: 360 },
        { url: 'https://media.example/1080.mp4', mimeType: 'video/mp4', qualityLabel: '1080p', height: 1080 },
      ] } });
    });
    const streams = await context.resolveOfficialYouTubeFallback('Dark', 2, 3, 13);
    assert.deepEqual(opened, ['bad00000001', 'bad00000002', 'good0000001']);
    assert.equal(streams[0]?.url, 'https://media.example/1080.mp4');
    assert.equal(context.matchesYouTubeEpisode('Dark 2. Sezon 3. Bölüm Fragman', 'Dark', 2, 3), false);
  });
}

test('TrDiziİzle searches the canonical root after its old /tr2 address redirects', async () => {
  const visited = [];
  const context = load('trdiziizle', async input => {
    const url = new URL(input);
    visited.push(url.pathname + url.search);
    const target = url.pathname === '/tr2/' ? 'https://www.trdiziizle.tv/' : url.href;
    return { ok: true, status: 200, url: target, text: async () =>
      '<article><a href="/haysiyet/">Haysiyet</a></article>' +
      '<article><a href="/sahsiyet/">Şahsiyet Dizi İzle</a></article>' };
  });
  assert.equal(await context.siteReachable(), true);
  const results = await context.wpSearch('Şahsiyet');
  assert.deepEqual(visited, ['/tr2/', '/?s=%C5%9Eahsiyet']);
  assert.equal(context.bestWPMatch(results, ['Şahsiyet']).url, 'https://www.trdiziizle.tv/sahsiyet/');
  assert.equal(context.bestWPMatch(results.slice(0, 1), ['Şahsiyet']), null);
});

test('TrDiziİzle refuses neighbouring shows and episodes with unverified seasons', async () => {
  const context = load('trdiziizle', async () => new Response('', { status: 404 }));
  const show = 'https://www.trdiziizle.tv/sahsiyet/';
  const unrelated = '<a href="/haysiyet-2-sezon-1-bolum/">1. Bölüm</a>' +
    '<a href="/sahsiyet-1-bolum-izle/">1. Bölüm</a>';
  assert.equal(context.findWpEpisode(unrelated, show, 2, 1, false), null);
  const exact = '<a href="/sahsiyet-2-sezon-1-bolum-izle/">1. Bölüm</a>';
  assert.equal(context.findWpEpisode(unrelated + exact, show, 2, 1, false), 'https://www.trdiziizle.tv/sahsiyet-2-sezon-1-bolum-izle/');
  assert.equal(context.matchesYouTubeEpisode('Haysiyet 1. Bölüm  |  Full Bölüm', 'Şahsiyet', 1, 1), false);
  assert.equal(context.matchesYouTubeEpisode('Şahsiyet - 1. Bölüm | Tam Bölüm', 'Şahsiyet', 1, 1), true);
  assert.equal(context.findWpEpisodeResult([
    { title: 'Haysiyet 1. Bölüm', url: 'https://www.trdiziizle.tv/haysiyet-1-bolum/' },
    { title: 'Şahsiyet 1. Bölüm', url: '//www.trdiziizle.tv/sahsiyet-2-bolum/' },
    { title: 'Şahsiyet 1. Bölüm', url: '//www.trdiziizle.tv/sahsiyet-1-bolum/' },
  ], ['Şahsiyet'], 1, 1), 'https://www.trdiziizle.tv/sahsiyet-1-bolum/');
});
