const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../belgeselx-test/belgeselx.js'), 'utf8');

function provider() {
    const context = vm.createContext({ module: { exports: {} } });
    vm.runInContext(source + '\nthis.testApi = { candidates, rows, choose, pageFor, getStreams };', context);
    return context;
}

function episode(id, season, number, slug = 'test-series', title = 'Bölüm') {
    return `<a class="px-ep-row" onclick="diziGetir('${id}','5','4','0','${title}','50','2026','${season}','${number}','98','${slug}')">`;
}

test('matches complete translated titles and numeral variants without mixing sequels', () => {
    const { testApi } = provider();
    const slugs = ['dunya-gezegeni', 'planet-earth-2', 'planet-earth-3', 'ucak-kazasi-raporu-sd', 'ucak-kazasi-raporu'];
    assert.deepEqual(Array.from(testApi.candidates(slugs, 'Planet Earth II')), ['planet-earth-2']);
    assert.deepEqual(Array.from(testApi.candidates(slugs, 'Planet Earth')), ['dunya-gezegeni']);
    assert.deepEqual(Array.from(testApi.candidates(slugs, 'Air Crash Investigation')), ['ucak-kazasi-raporu']);
    assert.equal(testApi.candidates(slugs, 'Earth').length, 0);
});

test('selects exact episodes and rejects ambiguous or explicitly different listings', () => {
    const { testApi } = provider();
    const entries = testApi.rows(episode(9, 2, 1, 'test-series', "Dünya\\'nın başlangıcı") + episode(10, 1, 1));
    assert.equal(testApi.choose(entries, 2, 1)[0], '9');
    assert.equal(testApi.choose([entries[0]], 1, 1), null);
    assert.equal(testApi.choose(testApi.rows(episode(8, 0, 0)), 1, 1)[0], '8');
    assert.equal(testApi.choose(entries.concat(testApi.rows(episode(11, 2, 1))), 2, 1), null);
});

test('reads only the matched show and tries all of its player slots together', async () => {
    const context = provider();
    const requests = [];
    const pendingPlayers = [];
    context.text = async url => {
        requests.push(url);
        if (url.endsWith('/sitemap.xml')) {
            return '<loc>https://belgeselx.com/belgeseldizi/test-series</loc>';
        }
        if (url.endsWith('/belgesel/test-series')) {
            return '<a href="/belgesel/unrelated">Unrelated</a>' +
                episode(22, 2, 3, 'unrelated') + episode(20, 2, 3);
        }
        if (url.includes('/video/data/')) {
            return new Promise(resolve => pendingPlayers.push(resolve));
        }
        throw new Error('Unexpected URL');
    };
    context.scan = async (_, __, ___, output) => output.push({ url: 'https://media.example/example.mp4' });
    const work = context.testApi.getStreams('__alt__:Test%20Series', 'tv', 2, 3);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(pendingPlayers.length, 3);
    assert.ok(requests.slice(2).every(url => url.includes('?id=20&sira=')));
    for (const resolve of pendingPlayers) resolve('');
    assert.equal((await work).length, 1);
    assert.equal(await context.testApi.pageFor(['test-series'], 1, 3), null);
    assert.ok(!requests.some(url => url.endsWith('/unrelated')));
});
