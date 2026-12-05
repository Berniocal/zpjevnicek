import vm from 'node:vm';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as guitar from '../assets/sing-guitar.js';
import * as windowing from '../assets/sing-window.js';
import {words} from '../assets/sing-match.js';
const ev=[],callbacks=new Map();
function make(){
 const cls=new Set();
 return {classList:{add:x=>cls.add(x),remove:(...a)=>a.forEach(x=>cls.delete(x)),contains:x=>cls.has(x)},
 addEventListener(){},setAttribute(){},removeAttribute(){},hasAttribute(){return false;},toggleAttribute(){},getBoundingClientRect:()=>({bottom:48})};
}
const ids={};const get=id=>ids[id]??=make();
const lines=['První sloka','Písnička pokračuje','Přesně slova během akordu','Další sloka','Pokračování bez změny','Konec písně'];
const nodes=lines.map((raw,i)=>({...make(),textContent:raw,dataset:{singRow:String(i),singChords:['F C','Am G','G','F C','Am G','F C'][i]},querySelectorAll:()=>[]}));
const view=get('view');view.firstElementChild={};view.querySelectorAll=s=>s==='.cp .line'?nodes:nodes.filter(n=>n.classList.contains('sing-line')||n.classList.contains('sing-next'));
const session={...guitar,...windowing,words,anchorTarget:()=>({}),lyricScroller:()=>({to(){},stop(){},moving:()=>false}),
 URL,URLSearchParams,Float32Array,navigator:{mediaDevices:{getUserMedia(){}}},location:new URL('https://bernio.cz/zpjevnicek/song.html?id=005-1-signalni-chinaski'),
 savedModel:async()=>({stored:true,any:true}),eraseModel:async()=>true,SING_PREF_KEY:'test',readSingPreferences:()=>({enabled:false,microphone:false}),saveSingPreferences:value=>value,
 document:{getElementById:get,body:make(),addEventListener(){}},
 window:{isSecureContext:true,Worker:true,AudioContext:true,AudioWorkletNode:true,addEventListener:(k,cb)=>callbacks.set(k,cb),dispatchEvent:e=>ev.push(e.detail)},
 Worker:class {postMessage(){}},MutationObserver:class {observe(){}},
 CustomEvent:class {constructor(type,{detail}){Object.assign(this,{type,detail});}}};
const html=readFileSync(new URL('../song.html',import.meta.url),'utf8');
assert.match(html,/id="sing-toggle"[^>]*>Automatický posuv</);
assert.doesNotMatch(html,/sing-guitar-mode|sing-combined-mode/,'there is no mode chooser');
const load=readFileSync(new URL('../assets/sing-controls.js',import.meta.url),'utf8').replaceAll('import.meta.url','location.href').replace(/^import.*\n/gm,'');
vm.createContext(session);
vm.runInContext(load,session);
vm.runInContext(`
phase='on';active=true;run=1;initWorker();anchors(0,true,{source:'manual'});
guitar.sequence.reset(0);
guitar.detector.push=function(_,time){this.stable=this.vote=this.test;this.last=this.test===null?null:time;};
function push(name,at){written=RATE*at;guitar.detector.test=chordId(name);guitarProbe();}
function sung(index,now,heard,cursor=0){
 written=RATE*now;worker.onmessage({data:{type:'decoded',id:run,cursor,lookahead:3,step:{anchor:index,consumed:RATE*heard,fraction:.4}}});
}
push('F',1);push('C',2);push('Am',3.3);push('G',4.2);
`,session);
const line=()=>nodes.findIndex(n=>n.classList.contains('sing-line'));
assert.equal(line(),1);
vm.runInContext(`push('G',5.45);sung(2,5.7,5.4);`,session);
assert.equal(line(),1,'CTC listens but G remains authoritative at a healthy chord');
vm.runInContext(`push('G',6);push('F',6.25);push('C',6.8);`,session);
assert.equal(line(),3,'next distinct chord skips over the repeated G without a timer');
vm.runInContext(`push('G',7.4);sung(4,7.8,7.55,2);`,session);
assert.equal(line(),4,'voice realigns when a written Am is missed');
vm.runInContext(`push('F',8.4);`,session);
assert.equal(line(),5,'chord progression carries on from the voice anchor');
assert.deepEqual(ev.map(m=>m.row),[0,1,3,4,5],'it sends the same row sequence to sharing');
vm.runInContext(`run++;resetAudio();anchors(0,true,{source:'manual'});guitar.sequence.reset(0);sung(1,2.4,2.1);`,session);
assert.equal(line(),1,'voice alone controls from the first lyric when no guitar plays');
vm.runInContext(`push('Am',2.7);push('G',3.6);sung(2,3.8,3.7,1);`,session);
assert.equal(line(),1,'guitar takes over as soon as its chord locks');
vm.runInContext(`push(null,5.15);`,session);
assert.equal(line(),2,'latest recognized words take over after guitar stops');
nodes.forEach(n=>{n.dataset.singChords='G';});
vm.runInContext(`run++;resetAudio();cachedRows=null;anchors(0,true,{source:'manual'});sung(1,2.4,2.1);`,session);
assert.equal(vm.runInContext('guitar.enabled',session),false,'a chart with just one recognizable harmony relies on speech');
assert.equal(line(),1,'one unchanging chord cannot block speech indefinitely');
console.log('Default controls without a mode URL: chord-first, no repeated-chord timer, skipped chord recovery, voice only and shared row events: OK');
