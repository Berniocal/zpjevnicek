import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { asLyricsIndex, bindSearchClear, lyricText, rankSongs, searchSongs } from '../assets/song-search.js';
const get=path=>JSON.parse(readFileSync(new URL('../'+path,import.meta.url),'utf8'));
const catalog=get('data/songs.json');
const index=get('data/song-search.json');
assert.deepEqual(Object.keys(index).sort(),catalog.filter(s=>s.type==='chordpro').map(s=>s.file).sort());
const full=asLyricsIndex(index);
for(const query of ['vcelina','uvcelina','U VČELÍNA','včelína','sousedovic vera']){
 assert.equal(rankSongs(catalog,query,{lyrics:full})[0]?.title,'U včelína',query);
}
assert.equal(lyricText('{title: Nadpis}\n{start_of_tab}\ntabulatura\n{end_of_tab}\n/:d[Dmi]ál a dál:/\nhttps://example.com'),'dál a dál');
const rows=[
 {title:'Každý',file:'a',number:40,books:{První:1}},
 {title:'Výlet',file:'b',number:2,author:'Nohavica',books:{Druhý:4}},
 {title:'Káždý',file:'c',number:3},
 {title:'Dál',file:'d',number:1,books:{První:3}}
];
const options={lyrics:asLyricsIndex({b:'každý večer',d:'každý večer'}),compare:(a,b)=>a.number-b.number};
assert.deepEqual(rankSongs(rows,'Každý',options).map(r=>r.file),['a','c','d','b']);
assert.deepEqual(rankSongs(rows,'KÁŽDÝ',options).map(r=>r.file),['c','a','d','b']);
assert.deepEqual(rankSongs(rows,'kazdy večer',options).map(r=>r.file),['d','b']);
assert.deepEqual(rankSongs(rows,'kazdy',{...options,book:'První'}).map(r=>r.file),['a','d']);
assert.deepEqual(rankSongs(rows,'3',{...options,book:'První'}).map(r=>r.file),['d']);
assert.deepEqual(rankSongs(rows,'',options).map(r=>r.file),['d','b','c','a']);
assert.equal(rankSongs(rows,'nohavica',options)[0].file,'b');
let focused=false, heard;
function control(){const callbacks={};return {value:'',hidden:true,focus(){focused=true},addEventListener(k,f){callbacks[k]=f},signal(k,event){callbacks[k](event)}};}
const input=control(),button=control();
bindSearchClear(input,button,value=>{heard=value;});
input.value='včelína';input.signal('input');
assert.equal(button.hidden,false);assert.equal(heard,'včelína');
button.signal('click');assert.equal(input.value,'');assert.equal(heard,'');assert.equal(button.hidden,true);assert.equal(focused,true);
input.value='x';input.signal('input');let cancelled=false;
input.signal('keydown',{key:'Escape',preventDefault(){cancelled=true},stopPropagation(){}});
assert.equal(cancelled,true);assert.equal(input.value,'');
console.log('251 real charts, accent and exact-title ranking, lyrics, book filter and one-tap clear: OK');
for(const [typo,name] of [
 ['vcleina','U včelína'], ['vcelna','U včelína'], ['u vcleina','U včelína'],
 ['lachtni','Lachtani'],['dobré ráon','Dobré ráno'],['nechte vlajy vlat','Nechte vlajky vlát']
]){
 assert.equal(rankSongs(catalog,typo,{lyrics:full})[0]?.title,name,typo);
}
const near=[{title:'Vcelina',file:'a'},{title:'Vcleina',file:'b'},{title:'Písnička',file:'c'}];
assert.deepEqual(rankSongs(near,'vcleina',{lyrics:asLyricsIndex({c:'vcleina'})}).map(s=>s.file),['b','c','a'],'literal results stay ahead of approximate suggestions');
assert.deepEqual(rankSongs([{title:'Vlát'}],'valt'),[],'do not guess on four letters');
assert.deepEqual(rankSongs([{title:'Štěstí 11824'}],'11825'),[],'catalog number lookup never guesses');
const unrelated=[{title:'Zcela jiný název',file:'x'}];
assert.deepEqual(searchSongs(unrelated,'vcleina',{lyrics:asLyricsIndex({x:'u vcelina'})}),searchSongs(unrelated,'vcleina'),'fallback scores titles, not lyrics');
assert.equal(rankSongs(Array.from({length:15},(_,i)=>({title:'vcelina '+i})), 'vcleina').length,5);
console.log('Adjacent swaps, omissions, accent folding, minimum length, verified results first and bounded typo suggestions: OK');
for(const [q,expected] of [['vcelnaa','U včelína'],['lachtnii','Lachtani']]){
 const result=searchSongs(catalog,q,{lyrics:full});
 assert.equal(result.fallback,true,q);
 assert.equal(result.songs[0].title,expected,q);
}
const tied=[{title:'Abxdez',file:'a',books:{První:1}},
 {title:'Abydew',file:'b',books:{První:2}},
 {title:'Abzdzz',file:'c',books:{Jiný:1}}];
assert.deepEqual(searchSongs(tied,'abcdef'),{songs:tied.slice(0,2),fallback:true});
assert.deepEqual(searchSongs(tied,'abcdef',{book:'Jiný'}),{songs:[tied[2]],fallback:true});
assert.deepEqual(searchSongs(tied,'abcdef',{lyrics:asLyricsIndex({c:'abcdef'})}),{songs:[tied[2]],fallback:false},'exact lyric results suppress the weak fallback');
assert.deepEqual(searchSongs(tied,'abcde',{book:'Nedostupný'}),{songs:[],fallback:false},'no eligible titles when scope is empty');
