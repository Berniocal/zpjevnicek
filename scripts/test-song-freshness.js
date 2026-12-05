import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const origin = 'https://example.test';
const file = origin + '/zpjevnicek/songs/236-tulacky-rano-jan-nedved.pro';
const offlineSong = origin + '/zpjevnicek/songs/001.pro';
const score = origin + '/zpjevnicek/songs/score.gpx';
const offline = new Map([
  [file, new Response('[Bb]starší zápis')],
  [offlineSong, new Response('jiná písnička')],
  [score, new Response('uložené noty')]
]);
const listeners = {};
const cache = {
  async match(req) { return offline.get(req.url)?.clone(); },
  async put(req, response) { offline.set(req.url, response); }
};
let goOnline = true;
let status = 200;
let hits = 0;
async function fetchStub(req, options) {
  hits++;
  assert.equal(options.cache, 'no-store');
  assert.equal(req.url, file);
  if (!goOnline) throw new Error('offline');
  return new Response(status === 200 ? '[B]aktuální zápis' : 'nedostupné', { status });
}
const load = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
runInNewContext(load('sw.js'), {
  self: { addEventListener(type, cb) { listeners[type] = cb; } },
  caches: { async open(key) { assert.equal(key, 'zpj-dyn-v1'); return cache; } },
  URL, Response, location: { origin }, fetch: fetchStub
});
async function open(url) {
  let response;
  listeners.fetch({ request: new Request(url), respondWith(value) { response = value; } });
  assert.ok(response);
  return await response;
}

assert.equal(await (await open(file)).text(), '[B]aktuální zápis');
goOnline = false;
assert.equal(await (await open(file)).text(), '[B]aktuální zápis');
goOnline = true;
status = 503;
assert.equal(await (await open(file)).text(), '[B]aktuální zápis');
status = 404;
assert.equal((await open(file)).status, 404);
assert.equal(await offline.get(offlineSong).clone().text(), 'jiná písnička');
assert.equal(await (await open(score)).text(), 'uložené noty');
assert.equal(hits, 4);

const page = load('song.html');
const transpose = new Function(
  page.slice(page.indexOf('const NOTE_TO_PC ='), page.indexOf('/* --- Parser + render --- */')) +
  'return transposeChord'
)();
assert.equal(transpose('Bb', 0), 'B');
assert.equal(transpose('Bb', 1), 'H');
assert.equal(transpose('Bb', -1), 'A');
assert.equal(transpose('Dm/Bb', 0), 'Dm/B');
assert.equal(transpose('B', 0), 'B');
console.log('ChordPro updated online, preserved offline and legacy Bb renders as Czech B: OK');
