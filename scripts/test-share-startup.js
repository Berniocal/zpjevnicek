import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('../song.html',import.meta.url),'utf8');
const startup=html.match(/window\.zpjSharedStartup=\(\(\)=>\{[\s\S]*?\n\}\)\(\);/)[0];
function device({following=true,session=true,url=''}={}){
 const attrs=new Set(),frames=[],timers=new Map();let seq=0;
 const root={setAttribute:k=>attrs.add(k),hasAttribute:k=>attrs.has(k),removeAttribute:k=>attrs.delete(k)};
 const window={};const params=new URLSearchParams(url);
 vm.runInNewContext(startup,{window,params,Promise,document:{documentElement:root},
  localStorage:{getItem:()=>session?JSON.stringify({code:'12345',nick:'Viewer'}):null},
  sessionStorage:{getItem:k=>following&&k==='zpj-share-lyrics-client-12345'?'1':null},
  setTimeout:(f,ms)=>{assert.equal(ms,6000);timers.set(++seq,f);return seq;},clearTimeout:id=>timers.delete(id),requestAnimationFrame:f=>frames.push(f)});
 return {gate:window.zpjSharedStartup,attrs,timers,frames,frame(){frames.shift()?.()},timeout(){for(const f of [...timers.values()])f();}};
}
const mark={song:'test',row:4,offset:.3,scale:1.6,cols:2,hideChords:true,chordScale:1.4,top:false};
let d=device();let settled=false;d.gate.wait.then(()=>settled=true);await Promise.resolve();
assert.ok(d.gate.pending());assert.ok(d.attrs.has('data-share-starting'));assert.equal(settled,false);
d.gate.accept(null,false);await Promise.resolve();assert.equal(settled,false,'invalid or not-yet-calibrated marker must not open gate');
d.gate.accept(mark);await d.gate.wait;assert.equal(d.gate.current(),mark);assert.equal(d.timers.size,0);
d.gate.finish();d.frame();d.frame();assert.ok(d.attrs.has('data-share-starting'),'still hidden while row anchor aligns');d.frame();assert.equal(d.attrs.size,0);
for(const config of [{following:false},{session:false}]){d=device(config);await d.gate.wait;assert.equal(d.attrs.size,0);assert.equal(d.timers.size,0);}
d=device({session:false,url:'share=12345'});assert.ok(d.gate.pending(),'URL fallback respects this room’s opt-in');d.gate.accept(null,true);await d.gate.wait;assert.equal(d.gate.current(),null);assert.equal(d.timers.size,0);
d=device();d.timeout();await d.gate.wait;assert.equal(d.gate.current(),null,'offline fallback restores local layout');d.gate.finish();d.frame();d.frame();d.frame();assert.equal(d.attrs.size,0);
assert.ok(html.indexOf('await window.zpjSharedStartup.wait;')<html.indexOf('const firstView=incomingView||localView;'));
assert.match(html,/let personalView=incomingView\?localView:null/);
assert.match(html,/return \{path:broadcastPath\(code\),ts:serverTimestamp\(\),lyric:null,view,viewEnabled:!!view,viewAction\}/);
console.log('Opt-in gate, verified initial viewport, explicit no-view, timeout, normal song and deferred reveal: OK');
