const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const site = 'https://dizi74.life';
const player = 'https://dcdlabc.xyz/player/token123';
const film = year => `<script type="application/ld+json">{"@type":"Movie","datePublished":"${year}-01-01"}</script><iframe src="${player}">`;
const card = (kind, slug, title, year) => `<a href="https://dizi91.life/${kind}/${slug}" class="group"><img alt="${title}" data-fallback-title="${title}" /><span>8.4</span> <span>${year}</span></a>`;

function run(info, pages, args) {
  const opened = [];
  const context = vm.createContext({
    module: { exports: {} }, TMDB_API_KEY: 'fixture', console: { log() {}, warn() {}, error() {} },
    async fetch(input) {
      const url = String(input);
      if (url.startsWith('https://api.themoviedb.org/')) return Response.json(info);
      const key = decodeURIComponent(url.slice(site.length));
      opened.push(key);
      return key in pages ? new Response(pages[key]) : new Response('', { status: 404 });
    },
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../providers/dizilife.js'), 'utf8'), context);
  return context.module.exports.getStreams(...args).then(streams => ({ streams: [...streams], opened }));
}

const baba = { title: 'Baba', original_title: 'The Godfather', release_date: '1972-03-14' };

test('a film page opens when its year matches', async () => {
  const { streams, opened } = await run(baba, { '/film/baba': film(1972) }, ['238', 'movie']);
  assert.equal(streams.length, 1);
  assert.deepEqual(opened, ['/film/baba']);
});

test('a same-named film from another year is refused and the dated search card is used', async () => {
  const pages = { '/film/baba': film(2020), '/ara?q=Baba': card('film', 'baba', 'Baba', 2020) + card('film', 'baba-2', 'Baba', 1972), '/film/baba-2': film(1972) };
  assert.equal((await run(baba, pages, ['238', 'movie'])).opened.at(-1), '/film/baba-2');
  delete pages['/film/baba-2'];
  pages['/ara?q=Baba'] = card('film', 'baba', 'Baba', 2020) + card('film', 'baba-3', 'Baba 3', 1972);
  assert.equal((await run(baba, pages, ['238', 'movie'])).streams.length, 0);
});

test('a film page without a year is not trusted', async () => {
  assert.equal((await run(baba, { '/film/baba': `<iframe src="${player}">` }, ['238', 'movie'])).streams.length, 0);
});

test('a series opens only through a card with the same name and year', async () => {
  const dark = { name: 'Dark', original_name: 'Dark', first_air_date: '2017-12-01' };
  const episode = { '/dizi/dark-winds/sezon/1/bolum/1': `<a href="${player}">`, '/dizi/dark/sezon/1/bolum/1': `<a href="${player}">` };
  const search = cards => ({ ...episode, '/ara?q=Dark': cards });
  assert.equal((await run(dark, search(card('dizi', 'dark-winds', 'Dark Winds', 2017)), ['70523', 'tv', 1, 1])).streams.length, 0);
  assert.equal((await run(dark, search(card('dizi', 'dark', 'Dark', 2005)), ['70523', 'tv', 1, 1])).streams.length, 0);
  const found = await run(dark, search(card('dizi', 'dark-winds', 'Dark Winds', 2022) + card('dizi', 'dark', 'Dark', 2017)), ['70523', 'tv', 1, 1]);
  assert.equal(found.streams.length, 1);
  assert.equal(found.opened.at(-1), '/dizi/dark/sezon/1/bolum/1');
});

test('names with HTML entities and accents still match', async () => {
  const shogun = { name: "Shōgun's & Co", original_name: "Shōgun's & Co", first_air_date: '2024-02-27' };
  const { streams } = await run(shogun, {
    "/ara?q=Shōgun's & Co": card('dizi', 'shoguns', 'Shogun&#039;s &amp; Co', 2024),
    '/dizi/shoguns/sezon/1/bolum/2': `<a href="${player}">`,
  }, ['1', 'tv', 1, 2]);
  assert.equal(streams.length, 1);
});
