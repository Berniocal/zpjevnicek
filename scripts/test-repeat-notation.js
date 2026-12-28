import fs from 'node:fs';
import assert from 'node:assert/strict';
import {lyricText} from '../assets/song-search.js';
import '../assets/song-sections.js';
import '../assets/song-sections-catalog.js';
const songs=JSON.parse(fs.readFileSync('data/songs.json','utf8'));
const search=JSON.parse(fs.readFileSync('data/song-search.json','utf8'));
const {splitChart,fingerprint}=globalThis.ZpjSongSections;
const cases={
 '074-dabel-a-syn-kabat.pro':['tak pozvem ho dál','já pozvem ho dál'],
 '162-huslicky-vlasta-redl.pro':['už viac nechtěl hrát','už vjec nechtěl hrát']
};
const changed=new Set([...Object.keys(cases),'088-kac-kac-kac-kacena-lidova.pro','206-kdyz-jsem-sel-z-hradista-lidova.pro','207-morituri-te-salutant-karel-kryl.pro']);
for(const {file,type} of songs){
 if(type!=='chordpro')continue;
 const raw=fs.readFileSync(file,'utf8'), name=file.split('/').at(-1);
 assert.ok(!/\|:|:\|/.test(raw),'vertical repeat marker: '+file);
 if(cases[name]){
  const body=lyricText(raw);
  assert.ok(body.includes(cases[name][0]),'missing correction: '+file);
  assert.ok(!body.includes(cases[name][1]),'old text: '+file);
  assert.equal(search[file],body,'search index: '+file);
 }
 if(changed.has(name)){
  const {sections}=splitChart(raw);
  assert.equal(globalThis.ZpjReviewedSections[fingerprint(sections)]?.length,sections.length,'edited section metadata: '+file);
 }
}
console.log(songs.length+' songs: standardized repeat notation and requested corrections verified.');
