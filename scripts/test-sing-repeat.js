import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {repeatParts,expandRepeats,repeatLimit} from '../assets/sing-repeat.js';

assert.equal(repeatParts('https://bernio.cz/[F]'),null);
assert.deepEqual(repeatParts('[C]Před /:[F]během:[G]/[A]po',['D','G','A','H']),[
 {raw:'Před ',chords:['D']},{marker:'/:'},{raw:'během',chords:['G','A']},{marker:':/'},{raw:'po',chords:['H']}
]);
assert.deepEqual(repeatParts('[/:] [Hm][E] [:/]').map(p=>p.marker??p.chords),[[],'/:',['Hm','E'],':/',[]]);
const wine=readFileSync(new URL('../songs/007-vinari-chinaski.pro',import.meta.url),'utf8').split('\n');
const from=wine.findIndex(l=>l.includes('/:')),to=wine.findIndex((l,i)=>i>=from&&l.includes(':/'));
const nodes=wine.slice(from,to+1).map((_,i)=>({id:i}));
const entries=wine.slice(from,to+1).flatMap((raw,i)=>(repeatParts(raw)??[{raw:raw.replace(/\[[^\]]+\]/g,''),chords:[]}])
 .filter(p=>p.marker||p.chords.length||p.raw.trim()&&!/^R:$/.test(p.raw.trim())).map(p=>({...p,node:nodes[i],sourceRow:i})));
const rows=expandRepeats(entries);
assert.equal(rows.length,2*nodes.length);
assert.deepEqual(rows.slice(0,nodes.length).map(x=>x.raw),rows.slice(nodes.length).map(x=>x.raw));
assert.equal(rows[0].pin.start,nodes[0]);assert.equal(rows[0].pin.end,nodes.at(-1));
assert.equal(rows[nodes.length].pin,rows[0].pin);
assert.equal(rows[nodes.length].visit,1);
assert.equal(repeatLimit(rows,0),nodes.length-1);
assert.equal(repeatLimit(rows,nodes.length-1),nodes.length);
const only=[{raw:'lyrics',sourceRow:0}];
assert.equal(expandRepeats([{marker:'/:'},...only]).length,1,'unclosed marker does not multiply lines');
assert.equal(expandRepeats([...only,{marker:':/'}]).length,1,'orphan close does not cause a jump');
const sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8');
assert.match(sw,/assets\/sing-repeat\.js/,'repeat logic available offline');
console.log('Inline chord placement, one marker per bracket, actual Vinaři block, unmatched markers, repeat fence, offline shell: OK');
