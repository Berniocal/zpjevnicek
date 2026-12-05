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
assert.deepEqual([0,4.99,5,10,17,26,70].map(lookaheadForStall),[3,3,5,8,12,18,18]);
essential=false;
const context=anchorTarget(view,node(920),150,node(842));
assert.equal(context.stopAt,686,'top of the whole previous lyric, not the current, is just below the toolbar');
scroller.to(context);
for(let i=0;i<2400&&scroller.moving();i++)step();
assert.equal(node(842).getBoundingClientRect().top,156);
assert.equal(node(920).getBoundingClientRect().top,234);
view.scrollTop=0;
const block={
 context:{getBoundingClientRect:()=>({top:230-view.scrollTop})},
 start:{getBoundingClientRect:()=>({top:278-view.scrollTop})},
 end:{getBoundingClientRect:()=>({bottom:574-view.scrollTop})}
};
const cap=anchorTarget(view,node(540),150,node(487),block);
assert.equal(cap.stopAt,74,'keep the repeat marker and preceding row visible with later rows highlighted');
scroller.to(cap);
for(let i=0;i<1000&&scroller.moving();i++)step();
assert.equal(view.scrollTop,74);
assert.equal(block.context.getBoundingClientRect().top,156);
assert.ok(block.end.getBoundingClientRect().bottom<800);
const second=anchorTarget(view,block.start,150,block.context,block);
assert.equal(second.stopAt,74,'returning to the beginning of a repeat needs no scroll jump');
assert.ok(anchorTarget(view,node(650),150,node(540)).stopAt>cap.stopAt,'normal scrolling resumes after the second pass');
const startsOnly={...block,end:{getBoundingClientRect:()=>({bottom:922-view.scrollTop})}};
assert.equal(anchorTarget(view,node(890),150,node(839),startsOnly).stopAt,122,'when a block is too tall, favor keeping its opening marker in view');
view.scrollTop=0;
const box=(top,bottom)=>({getBoundingClientRect:()=>({top:top-view.scrollTop,bottom:bottom-view.scrollTop})});
const requested=[box(250,300),box(310,345),box(355,410)];
const active=box(420,490);
assert.equal(anchorTarget(view,active,150,requested).stopAt,94,'leave all three preceding rows visible');
const narrow={...view,clientHeight:336,getBoundingClientRect:()=>({top:0,bottom:336,height:336})};
const visible=anchorTarget(narrow,active,150,requested);
assert.equal(visible.stopAt,154,'drop the oldest row on a short screen');
assert.ok(active.getBoundingClientRect().bottom-visible.stopAt<=336,'the active lyric still fits');
assert.equal(anchorTarget(view,active,150,requested,block).stopAt,74,'the repeat start remains protected');
