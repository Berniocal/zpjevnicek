import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {asBpm,songTempoKey,tapBpm,hintFitsChordInterval,tempoRecord,saveOwnBpm,readOwnBpm} from '../assets/sing-tempo.js';
import {ChordDetector,RowTempo} from '../assets/sing-guitar.js';

assert.equal(asBpm(''),null);
assert.equal(asBpm('91'),91);
assert.equal(asBpm(0),null);
assert.equal(asBpm(400),null);
assert.equal(hintFitsChordInterval(null,.16),false,'unknown tempo must not accelerate any detector');
assert.equal(hintFitsChordInterval(91,.16),true);
assert.equal(hintFitsChordInterval(91,.33),true);
assert.equal(hintFitsChordInterval(91,.55),false);
assert.equal(tapBpm([100,760,1420,2080]),91);
assert.equal(tapBpm([100,200,1420,2080]),null);
const id='songs/084-u-vcelina-divokej-bill.pro',key=songTempoKey(id);
const catalog=JSON.parse(readFileSync(new URL('../data/song-tempos.json',import.meta.url),'utf8'));
assert.equal(tempoRecord(catalog,id).bpm,91);
assert.equal(tempoRecord(catalog,key).referenceOnly,true);
assert.equal(tempoRecord(catalog,'neexistujici-pisen'),null);
assert.equal(tempoRecord({songs:{x:{bpm:91,recording:'x',url:'javascript:1'}}},'x'),null);
const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
assert.equal(saveOwnBpm(key,100,storage),100);
assert.equal(readOwnBpm(id,storage),100);
assert.equal(readOwnBpm('next',storage),null);
saveOwnBpm(key,null,storage);
assert.equal(readOwnBpm(id,storage),null);
const detector=new ChordDetector();
detector.rapidCount=1;detector.lastInterval=.16;
assert.equal(detector.canUseRapid(91),true,'tempo can shorten the waiting period after actual quick acoustic evidence');
assert.equal(detector.canUseRapid(),false);
detector.lastInterval=.51;
assert.equal(detector.canUseRapid(91),false,'a slow player is never promoted from the studio BPM alone');

const clock=new RowTempo(),rows=Array.from({length:6},()=>({raw:'Krátký řádek',chords:[0,7]}));
let shown={index:0};
function step(from,to,music,hint){
 const hits=[];
 for(let i=from;i<=to;i++){
  const out=clock.recover(i/20,rows,shown,music,hint);
  if(out!==null){hits.push(out);shown={index:out,estimated:true};}
 }
 return hits;
}
clock.reset();
assert.deepEqual(step(0,200,true,91),[],'a tempo hint alone cannot start scrolling before a genuine match');
clock.confirm(0,10,rows);
assert.deepEqual(step(200,280,false,91),[],'the reference cannot move text through silence');
assert.deepEqual(step(281,500,true,91),[1],'one cautious line when no live row tempo has been learned');
clock.confirm(1,26,rows,{trustedInterval:false});
clock.confirm(2,27.8,rows);
assert.ok(clock.seconds!==null,'the quality-controlled live measurement replaces the reference');
const sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8');
assert.match(sw,/data\/song-tempos\.json/);
assert.match(sw,/assets\/sing-tempo\.js/);
console.log('Song BPM: exact lookup and version, local per-song tap override, cautious hints and offline cache: OK');
