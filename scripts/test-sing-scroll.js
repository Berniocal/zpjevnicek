import assert from 'node:assert/strict';
import {anchorTarget,lyricScroller,MIN_SPEED,MAX_SPEED} from '../assets/sing-scroll.js';
let now=0,id=0,queue=new Map();
const view={scrollTop:0,scrollHeight:1600,clientHeight:800,getBoundingClientRect:()=>({top:0,bottom:800,height:800})};
const node=(top)=>({getBoundingClientRect:()=>({top:top-view.scrollTop})});
let essential=false;
const scroller=lyricScroller(view,{frame:f=>{queue.set(++id,f);return id;},cancelFrame:i=>queue.delete(i),reduced:()=>essential});
function step(){now+=1000/60;const pending=[...queue.values()];queue.clear();pending.forEach(f=>f(now));}
const target=anchorTarget(view,node(500),150);
assert.equal(target.stopAt,344);
assert.ok(target.restAt<target.stopAt);
scroller.to(target);step();assert.ok(view.scrollTop>0&&view.scrollTop<2,'first frame is not a jump');
const speeds=[];
for(let i=0;i<150;i++){const prev=view.scrollTop;step();speeds.push((view.scrollTop-prev)*60);}
const next=anchorTarget(view,node(590),150);
scroller.to(next);
for(let i=0;i<1800&&scroller.moving();i++){const prev=view.scrollTop;step();if(scroller.moving())speeds.push((view.scrollTop-prev)*60);}
assert.equal(view.scrollTop,next.stopAt,'motion continues above the upper third, stops at top');
assert.equal(queue.size,0,'no motion after reaching the upper edge');
assert.ok(speeds.at(-2)>=MIN_SPEED-.5,'minimum drift continues close to upper edge');
assert.ok(speeds.every(x=>x>=0&&x<=MAX_SPEED+.01),'capped speed and no backwards jumps');
assert.ok(speeds.slice(0,-2).every((x,i)=>Math.abs(x-speeds[i+1])<=65/60+.001),'retargeting stays smooth');
scroller.to(anchorTarget(view,node(700),150));for(let i=0;i<15;i++)step();scroller.stop();const stopped=view.scrollTop;
step();assert.equal(view.scrollTop,stopped,'gesture can interrupt scrolling');
essential=true;
const reduced=anchorTarget(view,node(710),150);scroller.to(reduced);
assert.equal(view.scrollTop,reduced.restAt);assert.equal(queue.size,0);
console.log('Slow drift to top, bounded minimum/maximum, smooth retargeting and reduced motion: OK');
const {lookaheadForStall}=await import('../assets/sing-window.js');
assert.deepEqual([0,7.99,8,15.99,16,30].map(lookaheadForStall),[3,3,6,6,9,9]);
