import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import '../assets/song-sections.js';
import '../assets/song-sections-catalog.js';
const {chart,splitChart,fingerprint}=globalThis.ZpjSongSections;
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const HTML=read('song.html');
const ssCode=read('assets/song-sections.js'),catalogCode=read('assets/song-sections-catalog.js');
const slice=(a,b)=>HTML.slice(HTML.indexOf(a),HTML.indexOf(b,HTML.indexOf(a)));
const render=vm.runInNewContext(ssCode+'\n'+catalogCode+'\n'+slice('function parseChordPro','const MIN_CHORD_GAP')+'\n;({renderChordPro,renderChordProPlain})',{
 document:{createElement:tag=>({tag,children:[],dataset:{},classList:{add(x){this[x]=true}},appendChild(x){this.children.push(x)}})},transposeChord:x=>x
});
const lib=JSON.parse(read('data/songs.json'));
let checked=0;
for(const item of lib){
 const raw=read(item.file);
 const {sections}=splitChart(raw);
 if(!sections.length)continue;
 const saved=globalThis.ZpjReviewedSections[fingerprint(sections)];
 assert.equal(saved?.length,sections.length,item.file);
 const original=raw.split('\n').filter(l=>l.trim()&&!/^\{\w+\s*:.*\}$/.test(l)).join('\n');
 const formatted=chart(raw);
 const marker=/\[[^\]]+\]|\/:|:\//g;
 assert.deepEqual(formatted.lines.join('\n').match(marker),original.match(marker),item.file);
 const plain=render.renderChordProPlain(raw);
 const chords=render.renderChordPro(raw);
 const rows=x=>Array.from(x.children).filter(l=>l.tag==='div');
 const bits=x=>rows(x).map(l=>[l.dataset.singRow,l.dataset.singChords,l.dataset.section]);
 assert.equal(JSON.stringify(bits(plain)),JSON.stringify(bits(chords)),item.file);
 assert.ok(rows(plain).every((n,i)=>n.dataset.singRow===String(i)&&n.dataset.section),item.file);
 checked++;
}
const labelChart='{title: Test}\n1. A to jsme my\n\n2. Tak jdeme dál\n\nR: /:[C]Hej hej [D]hej:/\n\nB: Všechno jinak\n\nNová sloka';
const v=chart(labelChart,{});
assert.equal(v.lines.filter(Boolean).join('|'),'A to jsme my|Tak jdeme dál|/:[C]Hej hej [D]hej:/|Všechno jinak|Nová sloka');
assert.deepEqual(v.appearance.filter(Boolean).map(x=>x.kind),['verse','verse','chorus','bridge','verse']);
assert.equal(v.lines[1],'','consecutive verses keep their blank line');
assert.ok(!HTML.includes('section-divider'),'no visual separators in the viewer');
const directives='{start_of_chorus: Refrén}\n[C]Jedna věta\n\nJiná věta\n{end_of_chorus}\n\n[G]Pak pokračujeme';
assert.deepEqual(chart(directives,{}).appearance.filter(Boolean).map(x=>x.kind),['chorus','chorus','verse']);
const chorusOnly='[C]Přijdeš domů zas\nDlouhý bude tento čas\n\nTakhle ztrácí den\n\n[C]Přijdeš domů zas\nDlouhý bude tento čas';
assert.deepEqual(chart(chorusOnly,{}).appearance.filter(Boolean).map(x=>x.kind),['chorus','chorus','verse','chorus','chorus']);
const testChart=lib.find(x=>x.number===248);
assert.equal(globalThis.ZpjReviewedSections[fingerprint(splitChart(read(testChart.file)).sections)],'vcvcb');
for(const f of ['song-sections.js','song-sections-catalog.js'])assert.ok(read('sw.js').includes('/assets/'+f)); 
for(const color of ['#111a2a','#182435','#201d30'])assert.ok(HTML.includes(color));
console.log(checked+' charts: hidden structural labels, preserved chords/repeats, identical row IDs in both views; Šípková Růženka uses the approved pattern.');
