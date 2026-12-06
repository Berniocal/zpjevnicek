import assert from 'node:assert/strict';
import {wordPlan,wordAt,wordPosition,chordAt,phraseEnd,followVideoScroll} from '../assets/song-video-words.js';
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
