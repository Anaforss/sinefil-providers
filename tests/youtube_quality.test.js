const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const script = fs.readFileSync(path.join(__dirname, '../providers/youtube_dizifilm.js'), 'utf8');
const videoId = 'guqpuNWQDhc';
const url = (name) => `https://media.example.invalid/${name}`;
const mp4 = (name, height, qualityLabel) => ({url: url(name), height, qualityLabel, mimeType: 'video/mp4; codecs="avc1.42001E, mp4a.40.2"'});
async function play(playerResponse) {
  const context = vm.createContext({ module: {exports: {}}, fetch: async (target, options) => {
    if (target.startsWith('https://raw.githubusercontent.com/')) return {ok:false};
    assert.equal(new URL(target).pathname, '/youtubei/v1/player');
    assert.equal(JSON.parse(options.body).videoId, videoId);
    return {ok:true, json:async () => playerResponse};
  }, setTimeout, clearTimeout, AbortController });
  vm.runInContext(script, context);
  return (await context.module.exports.getStreams(`youtube:video:${videoId}`, 'movie')).find(s => s.url);
}
test('selects supplied 720p muxed MP4 instead of the first 360p MP4', async () => {
  const stream = await play({streamingData: {formats: [mp4('sd', 360, '360p'),mp4('hd',720,'720p')]}});
  assert.equal(stream.url, url('hd'));
  assert.equal(stream.quality, '720p');
});
test('uses a supplied complete DASH manifest instead of 360p MP4', async () => {
  const stream = await play({streamingData:{dashManifestUrl:url('complete.mpd'), formats:[mp4('sd',360,'360p')]}});
  assert.equal(stream.url,url('complete.mpd'));
  assert.equal(stream.format, 'dash');
  assert.equal(stream.quality,'Auto');
});
test('passes an HLS master with Auto instead of inventing 1080p', async () => {
  const stream = await play({streamingData:{hlsManifestUrl:url('master.m3u8')}});
  assert.equal(stream.quality,'Auto');
});
test('falls back to genuine 360p without treating separate video as a playable source', async () => {
  const stream = await play({streamingData:{formats:[mp4('sd',360,'360p')],adaptiveFormats:[{url:url('video'),height:1080,mimeType:'video/mp4'}]}});
  assert.equal(stream.url,url('sd'));
  assert.equal(stream.quality,'360p');
});
test('does not produce a direct source when playback requires login', async () => {
  const stream = await play({playabilityStatus:{status:'LOGIN_REQUIRED'},streamingData:{formats:[mp4('sd',360,'360p')]}});
  assert.equal(stream,undefined);
});
