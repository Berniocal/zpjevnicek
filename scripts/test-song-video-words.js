import assert from 'node:assert/strict';
import fs from 'node:fs';
import {wordPlan,wordAt,wordPosition,chordAt,phraseEnd,estimateVideoRows,chordsForWord,followVideoScroll} from '../assets/song-video-words.js';
const p=wordPlan('Ještě spí a spí.');
assert.equal(p.words.length,4);
assert.equal(wordAt(p,0.99,1,5),-1);
assert.equal(wordAt(p,1,1,5),0);
assert.ok(wordAt(p,3.8,1,5)>0);
assert.equal(wordAt(p,6,1,5),3);
assert.equal(wordAt(p,2,1,5,[0,.2,2.1,2.6]),1);
assert.equal(wordAt(p,3.3,1,5,[0,.2,2.1,2.6]),2);
assert.equal(phraseEnd([1,0],[90,1],4),4.4);
assert.deepEqual([-1,0,3.8,4,8].map(x=>chordAt([0,4],x)),[-1,0,0,1,1]);
assert.deepEqual(wordPosition(p,1.1,1,5,[0,.2,2,3]),{index:0,fraction:(1.1-1)/(1.2-1)});
assert.equal(phraseEnd([1,0],[5,1],4),5);
const q=new Map();let id=0,t=0;
const win={requestAnimationFrame:f=>{q.set(++id,f);return id;},cancelAnimationFrame:h=>q.delete(h)};
const v={scrollTop:0,scrollHeight:1000,clientHeight:250,scrollTo({top}){this.scrollTop=top;}};
const m=followVideoScroll(win,v);m.set(400);
let last=0;
for(let i=0;i<60;i++){
 const j=[...q.keys()][0];const cb=q.get(j);q.delete(j);if(cb)cb(t+=16.7);
 assert.ok(v.scrollTop>=last&&v.scrollTop<=400);
 assert.ok(v.scrollTop-last<10);
 last=v.scrollTop;
}
assert.ok(v.scrollTop>100&&v.scrollTop<400);
m.stop();assert.equal(q.size,0);
console.log('Weighted/explicit words, instrumental gaps and smooth bounded scroll: OK.');

const otcenase=fs.readFileSync(new URL('../songs/001-vanocni-otcenas-pavel-helan.pro',import.meta.url),'utf8')
 .split(/\n/).filter(x=>x.trim()&&!x.startsWith('{'))
 .map(x=>({text:x.replace(/\[[^\]]*\]/g,''),chordCount:[...x.matchAll(/\[/g)].length}));
const full=estimateVideoRows(otcenase,160);
assert.equal(full.rows.length,otcenase.length);
assert.equal(full.rows[0][1],0);
assert.ok(full.rows[0][0]>0&&full.rows[0][0]<6);
assert.ok(full.rows.at(-1)[0]<full.end&&full.end<=160);
assert.ok(full.rows.every(([sec,row],i)=>i===0||sec>full.rows[i-1][0]&&row===i));
assert.deepEqual(estimateVideoRows(otcenase,0).rows,[]);
assert.deepEqual(estimateVideoRows([{text:'/:',chordCount:0}],160).rows,[]);
const grouped=wordPlan('Tvůj syn se narodil');
const chordList=[{offset:0,name:'G'},{offset:4,name:'C'},{offset:6,name:'D'},{offset:19,name:'Am'}];
assert.deepEqual(chordsForWord(chordList,grouped,0).map(x=>x.name),['G']);
assert.deepEqual(chordsForWord(chordList,grouped,1).map(x=>x.name),['C','D']);
assert.deepEqual(chordsForWord(chordList,grouped,2),[]);
assert.deepEqual(chordsForWord(chordList,grouped,3),[]);
console.log('Vánoční Otčenáš: untimed recording reaches every lyric row, chord marks follow only their word: OK.');
