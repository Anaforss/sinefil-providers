const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const file = path.join(__dirname, '../providers/hdfilmcehennemi2.js');
const source = fs.readFileSync(file, 'utf8');
const context = vm.createContext({ module: { exports: {} }, URL });
vm.runInContext(source + '\nthis.episodeUrl = findEpisodeUrl;', context);

const origin = 'https://www.hdfilmcehennemi2.biz';
const series = origin + '/dizi/hd-test-series-izle/';

test('reads the published canonical episode URL even if the show path has an hd prefix', () => {
    const html = '<a href="/dizi/test-series-izle/sezon-2/bolum-10">B10</a>' +
        '<a href="https://www.hdfilmcehennemi2.biz/dizi/test-series-izle/sezon-2/bolum-1">B1</a>';
    assert.equal(context.episodeUrl(html, series, 2, 1), origin + '/dizi/test-series-izle/sezon-2/bolum-1');
});

test('returns no URL for an unrelated season, episode, series or host', () => {
    const html = '<a href="/dizi/test-series-izle/sezon-1/bolum-1">Other season</a>' +
        '<a href="/dizi/test-series-izle/sezon-2/bolum-11">Other episode</a>' +
        '<a href="/dizi/different-series/sezon-2/bolum-1">Other series</a>' +
        '<a href="https://outside.example/dizi/test-series-izle/sezon-2/bolum-1">Other site</a>';
    assert.equal(context.episodeUrl(html, series, 2, 1), null);
});
