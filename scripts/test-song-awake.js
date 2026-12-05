import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bindSongAwake} from '../assets/song-awake.js';

const turn=()=>new Promise(resolve=>setImmediate(resolve));
class Sentinel extends EventTarget{
 released=false;
 async release(){this.released=true;this.dispatchEvent(new Event('release'));}
}
function page({wakeLock,block=false}={}){
 const window=new EventTarget(),doc=new EventTarget(),view={dataset:{}};
 doc.visibilityState='visible';
 doc.getElementById=id=>id==='view'?view:null;
 let constructed=0,plays=0;
 const video={paused:true,async play(){plays++;if(block)throw Error('autoplay');this.paused=false;},pause(){this.paused=true;}};
 const emit=(target,type)=>target.dispatchEvent(new Event(type));
 bindSongAwake({doc,win:window,wakeLock,makeVideo:()=>{constructed++;return video;}});
 return {window,doc,video,start(){view.dataset.songAwake='true';emit(window,'zpj-playable-ready');},
  visibility(x){doc.visibilityState=x;emit(doc,'visibilitychange');},page(type){emit(window,type);},
  gesture(){block=false;emit(doc,'pointerdown');},get constructed(){return constructed;},get plays(){return plays;}};
}
const held=[];
let test=page({wakeLock:{async request(type){assert.equal(type,'screen');const s=new Sentinel();held.push(s);return s;}}});
assert.equal(test.constructed,0,'don’t keep the screen awake without a valid chart');
test.start();await turn();assert.equal(test.video.paused,false);assert.equal(held.length,1);
test.visibility('hidden');await turn();assert.equal(test.video.paused,true);assert.equal(held[0].released,true);
test.visibility('visible');await turn();assert.equal(test.video.paused,false);assert.equal(held.length,2);
test.page('pagehide');await turn();assert.equal(held[1].released,true);assert.equal(test.video.paused,true);
test.page('pageshow');await turn();assert.equal(test.video.paused,false);assert.equal(held.length,3);assert.equal(test.constructed,1);
test.page('pagehide');

test=page({block:true});test.start();await turn();
assert.equal(test.video.paused,true,'browser can deny muted autoplay');
test.gesture();await turn();assert.equal(test.video.paused,false,'next user touch retries without an extra button');
test.visibility('hidden');assert.equal(test.video.paused,true);
const requests=[];
test=page({wakeLock:{request(){return new Promise(resolve=>requests.push(resolve));}}});
test.start();test.page('pagehide');test.page('pageshow');
const stale=new Sentinel();requests[0](stale);await turn();
assert.equal(stale.released,true,'release a late lock from the previous page lifecycle');
const current=new Sentinel();requests[1](current);await turn();
assert.equal(current.released,false);test.page('pagehide');assert.equal(current.released,true);
const html=readFileSync(new URL('../song.html',import.meta.url),'utf8');
const index=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8');
assert.match(html,/\nmarkSongPlayable\(\);\ndocument\.getElementById\('toggleChords'\)/);
assert.match(html,/assets\/song-awake\.js/);
assert.doesNotMatch(index,/song-awake\.js|zpj-playable-ready/);
assert.match(sw,/assets\/song-awake\.js/);
console.log('Song-only silent playback, autoplay gesture retry, visibility/BFCache releases, and offline shell: OK');
