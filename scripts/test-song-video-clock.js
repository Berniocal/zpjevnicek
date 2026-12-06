import fs from 'node:fs';
import assert from 'node:assert/strict';
import {normalizeCues,cueAt,matchingDuration} from '../assets/song-video-clock.js';
import '../assets/song-sections.js';
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8');
const test=normalizeCues([[9,3],[2,1,0],[11,1],[9,9],[-1,0],[1,99]],5);
assert.deepEqual(test,[[2,1,0],[9,3],[11,1]]);
assert.equal(cueAt(test,1),null);
assert.deepEqual(cueAt(test,9),[9,3]);
assert.deepEqual(cueAt(test,11),[11,1]); // a written repeat can return to an earlier row
assert.deepEqual(cueAt(test,2.1),[2,1,0]); // rewinding an actual recording is deliberate
assert.equal(matchingDuration(190,191),true);
assert.equal(matchingDuration(180,191),false);
assert.equal(matchingDuration(0,191),false);
const songs=JSON.parse(read('data/songs.json')),videos=JSON.parse(read('data/song-videos.json'));
const cues=JSON.parse(read('data/song-video-cues.json'));
for(const [id,p] of Object.entries(cues)){
 const song=songs.find(s=>s.id===id);
 assert.equal(p.video,videos[id]);
 const rowCount=globalThis.ZpjSongSections.chart(read(song.file)).lines.filter(Boolean).length;
 assert.deepEqual(normalizeCues(p.rows,rowCount),p.rows);
 assert.ok(p.rows.at(-1)[0]<p.duration);
 assert.ok(p.rows.length>=4);
}
console.log(Object.keys(cues).length+' recordings: cue order, duration, rows, seeks and repeats OK');
