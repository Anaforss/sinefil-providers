const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const episode = 'https://yabancidizi.news/dizi/dark-izle-5/sezon-1/bolum-1';
const link = (id, label) => `<a href="https://vidmoly.me/dl/${id}" class="item" target="_blank">${label}</a>`;

async function streams(html) {
  const embeds = [];
  const context = vm.createContext({
    module: { exports: {} }, TMDB_API_KEY: 'fixture', console: { log() {}, warn() {}, error() {} },
    setTimeout, clearTimeout, AbortController, URL,
    async fetch(input) {
      const url = String(input);
      if (url.startsWith('https://api.themoviedb.org/')) return Response.json({ name: 'Dark', original_name: 'Dark', first_air_date: '2017-12-01' });
      if (url.includes('/search?qr=')) return Response.json({ data: { result: [{ s_type: '0', s_link: 'dark-izle-5', s_name: 'Dark' }] } });
      if (url === episode) return new Response(html);
      const embed = url.match(/^https:\/\/vidmoly\.biz\/embed-([a-z0-9]+)\.html$/);
      if (!embed) return new Response('', { status: 404 });
      embeds.push(embed[1]);
      return new Response(`sources: [{file:"https://media.example/${embed[1]}/master.m3u8"}]`);
    },
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../providers/yabancidizi.js'), 'utf8'), context);
  const found = await context.module.exports.getStreams('70523', 'tv', 1, 1);
  return { found: [...found], embeds };
}

test('only the Turkish dub is returned when the episode also has a subtitled copy', async () => {
  const { found, embeds } = await streams(link('altyazi1', 'Türkçe Altyazılı İndir') + link('dublaj1', 'Türkçe Dublaj İndir'));
  assert.deepEqual(found.map(s => s.url), ['https://media.example/dublaj1/master.m3u8']);
  assert.match(found[0].title, /Türkçe Dublaj/);
  assert.deepEqual(embeds, ['dublaj1']);
});

test('an episode without a dub returns nothing, and an unlabelled player is not passed off as one', async () => {
  const { found, embeds } = await streams(link('altyazi1', 'Türkçe Altyazılı İndir') + '<iframe src="https://vidmoly.me/embed-bilinmez1.html"></iframe>');
  assert.equal(found.length, 0);
  assert.deepEqual(embeds, []);
});
