const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const base = 'https://www.tv2.com.tr';
const list = name => `${base}/diziler/guncel/${name}/bolumler`;
const card = name => `${base}/diziler/arsiv/${name}`;
const episode = (slug, number) => `${list(slug)}/${slug}-${number}-bolum`;
const thumb = (slug, name, number) => `<a class="thumbnail" href="${episode(slug, number)}"><img alt="${name} ${number}. Bölüm"></a>`;

function load() {
    const context = {
        module: { exports: {} }, URL, URLSearchParams, setTimeout, clearTimeout,
        console: { log() {}, warn() {}, error() {} }, fetch: async () => { throw Error('unexpected request'); }
    };
    vm.runInNewContext(readFileSync(path.join(__dirname, '../providers/tv2.js'), 'utf8'), context);
    return context;
}

test('discovers the exact series from a published episode search result', () => {
    const c = load();
    const search = thumb('yalan-dunya-baska', 'Yalan Dünya Başka', 2) + thumb('yalan-dunya', 'Yalan Dünya', 90);
    assert.equal(c.findCardUrl([search], 'Yalan Dünya', false), list('yalan-dunya'));
    assert.equal(c.findCardUrl([thumb('yalan-dunya', 'Yalan Dünya', 90)], 'Yalan', false), '');
});

test('uses ascending episode pages and the exact series link', async () => {
    const c = load();
    const slug = 'sihirli-annem';
    const title = 'Sihirli Annem';
    const visited = [];
    c.text = async url => {
        visited.push(url);
        if (url === card(slug)) return `<a href="${list(slug)}">Bölümler</a>` + thumb(slug, title, 18);
        if (url === list(slug) + '?orderby=StartDate%20asc&page=1') {
            return thumb('baska-dizi', 'Başka Dizi', 23) + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
                .map(number => thumb(slug, title, number)).join('') + '<a href="?page=3&orderby=StartDate asc">3</a>';
        }
        if (url === list(slug) + '?orderby=StartDate%20asc&page=3') {
            return thumb(slug, title, 23) + thumb(slug, title, 24);
        }
        throw Error('unexpected page');
    };
    assert.equal(await c.tv2FindEpisode(card(slug), 1), episode(slug, 1));
    assert.equal(await c.tv2FindEpisode(card(slug), 23), episode(slug, 23));
    assert.ok(visited.includes(list(slug) + '?orderby=StartDate%20asc&page=3'));
    assert.equal(await c.tv2FindEpisode(card(slug), 25), '');
});

test('maps seasons to the absolute episode without returning episode 1 for season 2', async () => {
    const c = load();
    c.__wantImdb = 'tt0426790';
    c.__tmdbId = '';
    c.__wantAbsEp = 0;
    c.fetch = async () => ({ok:true, json:async () => ({meta:{videos:[
        ...Array.from({length:22}, (_, i) => ({season:1, episode:i+1})),
        {season:2, episode:1}, {season:2, episode:2}
    ]}})});
    assert.equal(await c.tv2AbsoluteEpisode(1,18), 18);
    assert.equal(await c.tv2AbsoluteEpisode(2,1), 23);
    assert.equal(await c.tv2AbsoluteEpisode(2,2), 24);
    assert.equal(await c.tv2AbsoluteEpisode(2,3), 0);
});
