const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { existsSync, readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const raw = 'https://raw.githubusercontent.com/Anaforss/sinefil-providers/main/';
const requestForConfig = raw + 'config.json';
const tmdb = 'https://api.themoviedb.org/3/';
const blob = file => readFileSync(path.join(root, file));
const read = file => blob(file).toString('utf8');
const json = file => JSON.parse(read(file));

function loadProvider(name, fixture = {}) {
    const requests = [];
    const module = { exports: {} };
    const context = {
        module,
        TMDB_API_KEY: 'test-key',
        URL, URLSearchParams, AbortController, AbortSignal, setTimeout, clearTimeout,
        console: { log() {}, warn() {}, error() {} },
        async fetch(input) {
            const url = String(input);
            requests.push(url);
            if (url.startsWith(raw)) {
                const content = fixture[url] ?? read(url.slice(raw.length));
                return { ok: true, status: 200, text: async () => content, json: async () => JSON.parse(content) };
            }
            if (url.startsWith(tmdb + 'tv/124364')) {
                return { ok: true, json: async () => ({ id: 124364, name: 'From', original_name: 'From' }) };
            }
            return { ok: false, status: 404, text: async () => '' };
        },
    };
    vm.runInNewContext(read('providers/' + name + '.js'), context);
    return { provider: module.exports, requests };
}

test('GitHub asset references are owned by Sinefil and exist in this checkout', () => {
    const files = [
        ...readdirSync(path.join(root, 'providers')).map(file => 'providers/' + file),
        'manifest.json', 'manifest.all-sources.json', 'manifest.verified.json', 'manifest.quarantine.json',
        'bundle/providers/M3U/Liste/canli.m3u',
    ];
    for (const file of files) {
        for (const [url] of read(file).matchAll(/https:\/\/raw\.githubusercontent\.com\/[^"'\s]+/g)) {
            assert.ok(url.startsWith(raw), file);
            assert.ok(existsSync(path.join(root, url.slice(raw.length))), file);
        }
    }
});

test('configuration exposes only site URLs and the mirrored playlist URL', () => {
    const config = json('config.json');
    function check(value) {
        if (typeof value === 'string') {
            const url = new URL(value);
            assert.match(url.protocol, /^https?:$/);
            assert.equal(url.username + url.password + url.search + url.hash, '');
            return;
        }
        for (const [key, child] of Object.entries(value)) {
            assert.doesNotMatch(key, /(?:^|_)(?:key|password|token|username|cookie|secret)(?:_|$)/i);
            check(child);
        }
    }
    check(config);
    assert.equal(config.urls.live.m3u_remote, raw + 'bundle/providers/M3U/Liste/canli.m3u');
});

test('mirrored assets keep their recorded hashes and M3U parts fit the response limit', () => {
    for (const entry of json('ASSETS.json')) {
        const data = blob(entry.file);
        assert.equal(createHash('sha256').update(data).digest('hex'), entry.sha256, entry.file);
        if (entry.kind === 'm3u-playlist-data') {
            assert.ok(data.length < 1024 * 1024, entry.file);
            const playlist = data.toString('utf8');
            assert.ok(playlist.startsWith('#EXTM3U') && /^#EXTINF:/m.test(playlist), entry.file);
        }
    }
});

test('Anthology loads its configuration and channel catalog while upstream requests fail', async () => {
    const { provider, requests } = loadProvider('anthology_haber');
    const catalog = await provider.getCatalog({ id: 'anthology_haber_list', type: 'tv' });
    assert.ok(catalog.metas.length > 0);
    assert.ok(requests.includes(requestForConfig));
    assert.ok(requests.includes(raw + 'bundle/providers/M3U/Liste/canli.m3u'));
    assert.ok(requests.every(url => url.startsWith(raw)));
});

test('Anthology M3U still finds the requested episode in the mirrored list', async () => {
    const { provider, requests } = loadProvider('anthology_m3u');
    const streams = await provider.getStreams('124364', 'tv', 1, 1);
    assert.ok(streams.length > 0);
    assert.ok(streams.every(stream => stream.name === 'From S01E01'));
    assert.ok(requests.some(url => url.startsWith(raw + 'bundle/playlists/anthology-diziler-')));
    assert.ok(requests.every(url => url.startsWith(raw) || url.startsWith(tmdb)));
});
