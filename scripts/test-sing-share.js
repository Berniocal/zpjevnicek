import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {lyricMessage,receivedLyric,sharePath,viewMessage,receivedView,captureViewAnchor,applyViewAnchor} from '../assets/sing-share-v3.js';

import {createShareNavigation} from '../assets/share-navigation-v2.js';
import {roomProposals,activeProposals,hostSongPath} from '../assets/share-actions-v1.js';

const code='98765',song='songs/test.pro',other='songs/another.pro';
const page='/zpjevnicek/song.html?id=songs%2Ftest.pro&share='+code;
const next='/zpjevnicek/song.html?id=songs%2Fanother.pro&share='+code;
const base='https://bernio.cz'+page;
assert.equal(sharePath('https://outside.invalid'+page,base,code),null);
assert.equal(sharePath('/zpjevnicek/admin.html?share='+code,base,code),null);
assert.equal(sharePath(page+'&kytara=akordy',base,code),page);
const stored=lyricMessage(song,4,true,'host',1000);
assert.equal(lyricMessage('005-1-signalni-chinaski',4,false,'host',1000).song,'005-1-signalni-chinaski');
assert.deepEqual(Object.keys(stored),['song','row','estimated','from','at']);
const context={following:true,approved:true,host:'host',song,now:1234};
assert.deepEqual(receivedLyric({lyric:stored},context),{song,row:4,estimated:true});
for(const override of [{approved:false},{following:false},{song:other},{host:'someone'},{now:130000}]){
 assert.equal(receivedLyric({lyric:stored},{...context,...override}),null);
}
assert.equal(lyricMessage(song,-1,false,'host',1000),null);
assert.equal(lyricMessage(song,1.2,false,'host',1000),null);

// Execute the shipped dialog module against a deterministic local RTDB facade.
const songHTML=readFileSync(new URL('../song.html',import.meta.url),'utf8');
const codeBlock=[...songHTML.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)]
 .find(m=>m[1].includes('listenToHostLyrics'))[1].replace(/^import[\s\S]*?;\s*$/gm,'');
function events(){
 const listeners=new Map();
 return {
  addEventListener(name,fn){listeners.set(name,[...(listeners.get(name)??[]),fn]);},
  dispatchEvent(e){for(const fn of listeners.get(e.type)??[])fn(e);}
 };
}
function device({host=false,approved=true,skew=0}={}){
 const els=new Map(),storage=new Map(),listeners=new Map(),renders=[],writes=[],nav=[];
 const element=id=>{
  if(!els.has(id))els.set(id,{...events(),checked:false,hidden:false,style:{}});
  return els.get(id);
 };
 const window=events();
 const fakeDate=class extends Date{static now(){return Date.now()+skew}};
 window.addEventListener('zpj-share-lyric',e=>renders.push(e.detail));
 const sandbox=vm.createContext({
  window,document:{getElementById:element},URL,URLSearchParams,console,Date:fakeDate,
  location:new URL(base),
  sessionStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
  CustomEvent:class {constructor(type,{detail}){Object.assign(this,{type,detail});}},
  initializeApp:()=>({}),getDatabase:()=>({}),ref:(_,path)=>path,
  update:async(path,data)=>{writes.push({path,data});},
  serverTimestamp:()=>Date.now(),onValue:(path,fn)=>listeners.set(path,fn),off:path=>listeners.delete(path),
  replaceInSongbook:path=>nav.push(path),lyricMessage,receivedLyric,sharePath,viewMessage,receivedView,captureViewAnchor,applyViewAnchor,createShareNavigation,roomProposals,activeProposals,hostSongPath,createShareActions:()=>({setRole(){}})
 });
 vm.runInContext(codeBlock,sandbox);
 vm.runInContext(`Object.assign(state,{attached:true,code:'${code}',hostId:'host',clientId:'${host?'host':'viewer'}',isHost:${host},meStatus:'${approved?'active':'pending'}'});
 listenCurrent('${code}'); listenMe('${code}','${host?'host':'viewer'}');`,sandbox);
 return {window,element,writes,renders,nav,
  fromHost(cur){listeners.get('rooms/'+code+'/current')?.({val:()=>cur});},
  clock(offset){listeners.get('.info/serverTimeOffset')?.({val:()=>offset});},
  member(status){listeners.get('rooms/'+code+'/members/viewer')?.({exists:()=>status!==null,val:()=>({status})});},
  choice(id,checked){element(id).checked=checked;element(id).dispatchEvent({type:'change'});}
 };
}
const host=device({host:true}),follower=device(),regular=device(),pending=device({approved:false});
const current={path:page,ts:123,lyric:null};
const local=(row)=>host.window.dispatchEvent({type:'zpj-local-lyric',detail:row===null?null:{row,estimated:false}});
local(1); assert.equal(host.writes.length,0,'host starts opted out');
host.choice('hostShareLyrics',true);
assert.equal(host.writes.filter(w=>Object.hasOwn(w.data,"lyric")).at(-1).data.lyric.row,1,'enable sends current anchor without waiting for a change');
follower.choice('clientFollowLyrics',true);
pending.choice('clientFollowLyrics',true);
const activeMark=host.writes.filter(w=>Object.hasOwn(w.data,"lyric")).at(-1).data.lyric;
for(const client of [follower,regular,pending])client.fromHost({...current,lyric:activeMark});
assert.equal(follower.renders.at(-1).row,1);
assert.deepEqual(regular.renders,[]);
assert.deepEqual(pending.renders,[]);
local(2);follower.fromHost({...current,lyric:host.writes.filter(w=>Object.hasOwn(w.data,"lyric")).at(-1).data.lyric});
assert.equal(follower.renders.at(-1).row,2,'lyric-only update despite unchanged navigation time');
assert.deepEqual(follower.nav,[]);
follower.choice('clientFollowLyrics',false);assert.equal(follower.renders.at(-1),null);
follower.choice('clientFollowLyrics',true);assert.equal(follower.renders.at(-1).row,2);
host.choice('hostShareLyrics',false);
assert.equal(host.writes.filter(w=>Object.hasOwn(w.data,"lyric")).at(-1).data.lyric,null);
follower.fromHost(current);assert.equal(follower.renders.at(-1),null);
host.choice('hostShareLyrics',true);follower.fromHost({...current,lyric:host.writes.filter(w=>Object.hasOwn(w.data,"lyric")).at(-1).data.lyric});
follower.member(null);assert.equal(follower.renders.at(-1),null,'revoking approval clears remote highlight');
for(const client of [regular,pending])client.fromHost({path:next,ts:124,lyric:activeMark});
assert.deepEqual(regular.nav,[next],'clients without text following still switch songs');
assert.deepEqual(pending.nav,[],'pending participants do not follow navigation before approval');
console.log('Host broadcast, opt-in and regular viewer, pending/removed membership and song navigation: OK');
host.choice('hostShareLyrics',true);
follower.member('active');
follower.choice('clientFollowLyrics',true);
local(4);
follower.fromHost({...current,lyric:host.writes.filter(w=>Object.hasOwn(w.data,"lyric")).at(-1).data.lyric});
host.window.dispatchEvent({type:'zpj-local-lyric',detail:{row:4,estimated:false,visit:1}});
follower.fromHost({...current,lyric:host.writes.filter(w=>Object.hasOwn(w.data,"lyric")).at(-1).data.lyric});
assert.deepEqual(follower.renders.at(-1),{song,row:4,estimated:false,visit:1},'a second pass on the same printed lyric is a new share event');
assert.equal(lyricMessage(song,4,false,'host',1000,-5).visit,undefined);

const settings={row:7,offset:.34791,top:false,scale:1.4,hideChords:true,cols:1,chordScale:1.2};
const viewport=viewMessage(song,settings,'host',1000);
assert.deepEqual(receivedView({view:viewport},context),{song,...settings,offset:.348});
assert.equal(Object.hasOwn(viewport,'transpose'),false);
for(const override of [{approved:false},{following:false},{song:other},{host:'someone'},{now:130000}]){
 assert.equal(receivedView({view:viewport},{...context,...override}),null);
}
for(const patch of [{row:-1},{scale:99},{cols:3},{offset:Infinity},{hideChords:'true'},{chordScale:5}]){
 assert.equal(viewMessage(song,{...settings,...patch},'host',1000),null);
}
const nodes=[{dataset:{singRow:'3'},getBoundingClientRect:()=>({top:80,height:40,left:10})},
 {dataset:{singRow:'4'},getBoundingClientRect:()=>({top:120,height:40,left:10})},
 {dataset:{singRow:'8'},getBoundingClientRect:()=>({top:80,height:40,left:150})}];
const mockView={scrollTop:100,querySelectorAll:()=>nodes,querySelector:()=>nodes[0]};
assert.deepEqual(captureViewAnchor(mockView,100),{row:3,offset:.5,top:false});
applyViewAnchor(mockView,100,{row:3,offset:1,top:false});assert.equal(mockView.scrollTop,120);
applyViewAnchor(mockView,100,{row:3,offset:0,top:true});assert.equal(mockView.scrollTop,0);
const ending=viewMessage(song,{...settings,end:true},'host',1000);
assert.equal(ending.end,true);
assert.equal(receivedView({view:ending},context).end,true);
assert.equal(viewMessage(song,{...settings,end:'true'},'host',1000),null);
assert.equal(viewMessage(song,{...settings,end:true,top:true},'host',1000).end,undefined);
mockView.scrollTop=100;mockView.scrollHeight=220;mockView.clientHeight=120;
assert.equal(captureViewAnchor(mockView,100).end,true);
mockView.scrollTop=90;
assert.equal(captureViewAnchor(mockView,100).end,undefined);
mockView.scrollTop=0;mockView.scrollHeight=120;
assert.equal(captureViewAnchor(mockView,100).end,undefined);
mockView.scrollTop=100;
applyViewAnchor(mockView,0,{end:true},130);
assert.equal(mockView.scrollTop,138,'align the bottom-most real lyric, not artificial scroll padding');
console.log('Validated display settings, independent transposition, approved room and semantic scroll anchors: OK');

// Actual dialog receive path: verify late clock calibration also rechecks the
// last packet; stale/future/foreign markers remain blocked after calibration.
for(const skew of [180_000,-180_000]){
 const d=device({skew});let now=Date.now();
 const fresh=lyricMessage(song,5,false,'host',now);
 d.choice('clientFollowLyrics',true);d.fromHost({...current,lyric:fresh});
 assert.deepEqual(d.renders,[],'before calibration a badly skewed clock cannot validate');
 d.clock(-skew);assert.equal(d.renders.at(-1).row,5,'late server offset rechecks fresh marker');
 d.fromHost({...current,lyric:{...fresh,at:now-121_000}});assert.equal(d.renders.at(-1),null,'truly stale despite skew');
 d.fromHost({...current,lyric:{...fresh,at:now+121_000}});assert.equal(d.renders.at(-1),null,'truly future despite skew');
 d.fromHost({...current,lyric:fresh});assert.equal(d.renders.at(-1).row,5);
 d.choice('clientFollowLyrics',false);assert.equal(d.renders.at(-1),null);
 d.choice('clientFollowLyrics',true);assert.equal(d.renders.at(-1).row,5);
 d.member(null);assert.equal(d.renders.at(-1),null);
 d.clock(-skew);d.fromHost({...current,lyric:fresh});assert.equal(d.renders.at(-1),null);
}
console.log('Server-time offset: fresh markers accepted with device clock ±3 minutes, stale/future and revoked markers blocked: OK');
