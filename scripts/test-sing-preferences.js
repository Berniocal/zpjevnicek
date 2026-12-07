import vm from 'node:vm';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SING_PREF_KEY,readSingPreferences,saveSingPreferences} from '../assets/sing-preferences.js';
import * as guitar from '../assets/sing-guitar.js';
import * as repeats from '../assets/sing-repeat.js';
import * as songTempo from '../assets/sing-tempo.js';
import * as windowing from '../assets/sing-window.js';
import {words} from '../assets/sing-match.js';

const cache=new Map();
globalThis.localStorage={getItem:k=>cache.get(k)??null,setItem:(k,v)=>cache.set(k,v),removeItem:k=>cache.delete(k)};
assert.deepEqual(readSingPreferences(),{enabled:false,microphone:false,highlight:true});
assert.deepEqual(saveSingPreferences({enabled:false,microphone:true}),{enabled:false,microphone:false,highlight:true});
cache.clear();

const list=readFileSync(new URL('../index.html',import.meta.url),'utf8');
assert.doesNotMatch(list,/sing-controls\.js|sing-list\.js|getUserMedia|AudioContext/,'lists and playlists do not start capture');
const controls=readFileSync(new URL('../assets/sing-controls.js',import.meta.url),'utf8').replace(/^import.*\n/gm,'').replaceAll('import.meta.url','location.href');
const connections={started:0,stopped:0,live:0};
let captureWait=null;
let permissionState='granted',permissionWait=null;
const flush=()=>new Promise(resolve=>setImmediate(resolve));

function emitter(){
 const handlers=new Map();
 return {addEventListener(name,fn){handlers.set(name,[...(handlers.get(name)??[]),fn]);},
  dispatchEvent(e){for(const fn of handlers.get(e.type)??[])fn(e);}};
}
function element(){
 const classes=new Set(),attrs=new Map();
 return {...emitter(),classList:{add:x=>classes.add(x),remove:(...a)=>a.forEach(x=>classes.delete(x)),contains:x=>classes.has(x)},
  getAttribute:k=>attrs.get(k)??null,setAttribute:(k,v)=>attrs.set(k,v),removeAttribute:k=>attrs.delete(k),hasAttribute:k=>attrs.has(k),
  toggleAttribute:(k,v)=>v?attrs.set(k,''):attrs.delete(k),getBoundingClientRect:()=>({bottom:48})};
}
function open(id,extra=''){
 const ids=new Map();
 const get=id=>{if(!ids.has(id))ids.set(id,element());return ids.get(id);};
 const view=get('view');
 let moves=0;
 const lines=['G','F'].map((chord,i)=>({...element(),textContent:'Řádek '+i,dataset:{singRow:String(i),singChords:chord},querySelectorAll:()=>[]}));
 view.firstElementChild={};
 view.querySelector=()=>null;
 view.querySelectorAll=s=>s==='.cp .line'?lines:lines.filter(n=>n.classList.contains('sing-line')||n.classList.contains('sing-next'));
 const document={...emitter(),hidden:false,getElementById:get,body:element()};
 const audioNode=()=>({...emitter(),connect(node){return node;},disconnect(){}});
 class AudioContext{
  constructor(){this.state='running';this.sampleRate=48000;this.audioWorklet={addModule:async()=>{}};}
  resume(){return Promise.resolve();}
  close(){this.state='closed';return Promise.resolve();}
  createMediaStreamSource(){return audioNode();}
  createGain(){return {...audioNode(),gain:{value:1}};}
  addEventListener(){}
 }
 const window={...emitter(),isSecureContext:true,Worker:true,AudioContext,AudioWorkletNode:true,zpjSongLoaded:true};
 const sandbox=vm.createContext({
  ...guitar,...windowing,...repeats,...songTempo,words,document,window,URL,URLSearchParams,setTimeout,clearTimeout,
  location:new URL('https://bernio.cz/zpjevnicek/song.html?id='+id+extra),
  SING_PREF_KEY,readSingPreferences,saveSingPreferences,
  savedModel:async()=>({stored:true,any:true}),eraseModel:async()=>true,
  anchorTarget:()=>({}),lyricScroller:()=>({to(){moves++;},stop(){},moving:()=>false}),
  navigator:{
   permissions:{query:async()=>permissionWait??{state:permissionState}},
   mediaDevices:{getUserMedia:async()=>{
    assert.equal(document.hidden,false);
    connections.started++;
    if(captureWait)await captureWait;
    connections.live++;
    let live=true;
    const track={...emitter(),stop(){if(live){live=false;connections.stopped++;connections.live--;}}};
    return {getTracks:()=>[track],getAudioTracks:()=>[track]};
   }}
  },
  Worker:class{postMessage(){}terminate(){}},AudioWorkletNode:class{constructor(){Object.assign(this,audioNode());this.port={};}},
  MutationObserver:class{observe(){}},CustomEvent:class{constructor(type,{detail}){Object.assign(this,{type,detail});}}
 });
 vm.runInContext(controls,sandbox);
 return {get,document,window,lines,moves:()=>moves,mark:index=>vm.runInContext('anchors('+index+',true,{source:"manual"})',sandbox),state:()=>vm.runInContext('({active,phase})',sandbox),
  leave:()=>window.dispatchEvent({type:'pagehide'}),
  visible(value){document.hidden=!value;document.dispatchEvent({type:'visibilitychange'});}
 };
}
const a=open('a');await flush();
assert.equal(a.state().active,false);
assert.equal(a.get('sing-label').textContent,'Automatický posuv');
assert.equal(a.get('sing-toggle').getAttribute('aria-pressed'),'false');
assert.equal(connections.started,0,'fresh user does not listen');
a.get('sing-toggle').onclick();await flush();
assert.equal(a.state().phase,'on');
assert.equal(a.get('sing-toggle').getAttribute('aria-pressed'),'true');
assert.equal(a.get('sing-label').textContent,'Automatický posuv','the visible label does not change toolbar width');
a.leave();assert.equal(connections.live,0,'audio tracks close before the list');
assert.deepEqual(readSingPreferences(),{enabled:true,microphone:true,highlight:true});
const b=open('b','&pl=band');await flush();
assert.equal(b.state().phase,'on','direct playlist song reopens microphone after consent');
b.get('sing-mic').onclick();assert.equal(connections.live,0);
assert.deepEqual(readSingPreferences(),{enabled:true,microphone:false,highlight:true});
b.leave();
const c=open('c');await flush();
assert.equal(c.state().active,true);assert.equal(c.state().phase,'idle','mic off persists independently of posuv');
c.get('sing-mic').onclick();await flush();
assert.equal(connections.live,1);
c.window.dispatchEvent({type:'zpj-tuner',detail:true});
assert.equal(connections.live,0,'opening tuner yields the mic without changing saved choice');
assert.deepEqual(readSingPreferences(),{enabled:true,microphone:true,highlight:true});
c.window.dispatchEvent({type:'zpj-tuner',detail:false});await flush();
assert.equal(connections.live,1,'closing tuner restores authorized lyrics microphone');
c.visible(false);assert.equal(connections.live,0);
c.visible(true);await flush();
assert.equal(connections.live,1,'returning to the visible song restores previous choice');
c.leave();assert.equal(connections.live,0);
c.window.dispatchEvent({type:'pageshow',persisted:true});await flush();
assert.equal(connections.live,1,'browser back/forward restores capture only on the song');
c.get('sing-toggle').onclick();assert.equal(connections.live,0);
assert.deepEqual(readSingPreferences(),{enabled:false,microphone:false,highlight:true});
c.leave();

saveSingPreferences({enabled:true,microphone:true});
permissionState='prompt';const d=open('d');await flush();
assert.equal(d.state().active,true);
assert.equal(connections.live,0,'opening a song never prompts by itself');
d.leave();
let grant;permissionWait=new Promise(resolve=>grant=resolve);
const e=open('e');await flush();e.leave();grant({state:'granted'});await flush();
assert.equal(connections.live,0,'late permissions cannot start capture after the song closes');
console.log('Real lifecycle controls: playlist navigation, microphone off/on, page hide, back/forward and permission race: OK');

const html=readFileSync(new URL('../song.html',import.meta.url),'utf8');
assert.match(html,/id="sing-highlight" type="checkbox" checked/);
assert.doesNotMatch(html,/id="sing-bpm|Tempo \(BPM\)/);
for(const mark of ['sing-line','sing-next','sing-estimated']){
 assert.ok(html.includes('.sing-active:not(.sing-no-highlight) .line.'+mark));
}
saveSingPreferences({enabled:true,microphone:false});
const f=open('f');await flush();
assert.equal(f.get('sing-highlight').checked,true);
f.get('sing-highlight').checked=false;
f.get('sing-highlight').dispatchEvent({type:'change'});
assert.equal(f.get('view').classList.contains('sing-no-highlight'),true);
const beforeMoves=f.moves(),beforeStarts=connections.started;
f.mark(1);
assert.ok(f.lines[1].classList.contains('sing-line'),'tracking state still advances');
assert.ok(f.moves()>beforeMoves,'scroll continues without a visible highlight');
assert.equal(connections.started,beforeStarts,'presentation setting does not touch the mic');
f.get('sing-toggle').onclick();
assert.deepEqual(readSingPreferences(),{enabled:false,microphone:false,highlight:false});
f.leave();
const g=open('g');await flush();
assert.equal(g.get('sing-highlight').checked,false,'saved choice survives the next song');
g.get('sing-highlight').checked=true;
g.get('sing-highlight').dispatchEvent({type:'change'});
assert.equal(g.get('view').classList.contains('sing-no-highlight'),false);
assert.equal(readSingPreferences().highlight,true);
g.leave();
console.log('Highlight preference, migration, persistence and independent scroll: OK');

cache.clear();permissionWait=null;
const y=open('video');await flush();
const videoMode=value=>y.window.dispatchEvent({type:'zpj-video-mode',detail:value});
const capture=y.get('song-video-mic');
const startCount=connections.started, states=[];
y.window.addEventListener('zpj-video-mic-state',e=>states.push(e.detail));
videoMode(true);await flush();
assert.equal(capture.hidden,false);
assert.equal(connections.started,startCount,'opening YouTube does not access the mic');
capture.onclick();await flush();
assert.equal(y.state().phase,'on');
assert.equal(connections.live,1);
assert.deepEqual(states,[true]);
assert.equal(y.get('sing-floating').hidden,false,'the stop control stays available in mini view');
assert.deepEqual(readSingPreferences(),{enabled:false,microphone:false,highlight:true});
videoMode(false);await flush();
assert.equal(y.state().phase,'idle');
assert.equal(connections.live,0);
assert.deepEqual(states,[true,false]);
videoMode(true);await flush();
assert.equal(connections.started,startCount+1,'reopening is off again');
let grantCapture;
captureWait=new Promise(resolve=>grantCapture=resolve);
capture.onclick();await flush();
assert.equal(y.state().phase,'starting');
videoMode(false);grantCapture();await flush();captureWait=null;
assert.equal(connections.live,0,'late browser permission cannot keep recording after video closes');
videoMode(true);capture.onclick();await flush();
y.visible(false);
assert.equal(connections.live,0,'hiding the page stops video mic');
y.leave();
console.log('YouTube microphone: explicit opt-in, no preference changes, stop on close/hide, pending permission release: OK');
