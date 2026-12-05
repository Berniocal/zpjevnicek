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
const lines=['První sloka','Písnička pokračuje','Přesně slova během akordu','Další sloka'];
const nodes=lines.map((raw,i)=>({...make(),textContent:raw,dataset:{singRow:String(i),singChords:['F C','Am G','G','F C'][i]},querySelectorAll:()=>[]}));
const view=get('view');view.firstElementChild={};view.querySelectorAll=s=>s==='.cp .line'?nodes:nodes.filter(n=>n.classList.contains('sing-line')||n.classList.contains('sing-next'));
const session={...guitar,...windowing,words,anchorTarget:()=>({}),lyricScroller:()=>({to(){},stop(){},moving:()=>false}),
 URL,URLSearchParams,Float32Array,navigator:{mediaDevices:{getUserMedia(){}}},location:new URL('https://bernio.cz/zpjevnicek/song.html?id=songs%2F152-srdce-jako-knize-rohan-richard-muller.pro&kytara=spolu'),
 savedModel:async()=>({stored:true,any:true}),eraseModel:async()=>true,stashSing(){},takeSing(){return null;},
 document:{getElementById:get,body:make(),addEventListener(){}},
 window:{isSecureContext:true,Worker:true,AudioContext:true,AudioWorkletNode:true,addEventListener:(k,cb)=>callbacks.set(k,cb),dispatchEvent:e=>ev.push(e.detail)},
 Worker:class {postMessage(){}},MutationObserver:class {observe(){}},
 CustomEvent:class {constructor(type,{detail}){Object.assign(this,{type,detail});}}};
const load=readFileSync(new URL('../assets/sing-controls.js',import.meta.url),'utf8').replaceAll('import.meta.url','location.href').replace(/^import.*\n/gm,'');
vm.createContext(session);
vm.runInContext(load,session);
vm.runInContext(`
phase='on';active=true;run=1;initWorker();anchors(0,true,{source:'manual'});
guitar.sequence.reset(0);
guitar.detector.push=function(_,time){this.stable=this.vote=this.test;this.last=time;};
function push(name,at){written=RATE*at;guitar.detector.test=chordId(name);guitarProbe();}
push('F',1);push('C',2);push('Am',3.3);push('G',4.2);
`,session);
assert.equal(nodes.findIndex(n=>n.classList.contains('sing-line')),1);
vm.runInContext(`written=RATE*5.7;worker.onmessage({data:{type:'decoded',id:1,cursor:0,lookahead:3,step:{anchor:2,consumed:RATE*5.4,fraction:.4}}});`,session);
assert.equal(nodes.findIndex(n=>n.classList.contains('sing-line')),2,'CTC finds a row with no chord change');
vm.runInContext(`push('F',6.2);`,session);
assert.equal(nodes.findIndex(n=>n.classList.contains('sing-line')),3,'chord progression carries on from the voice anchor');
assert.deepEqual(ev.map(m=>m.row),[0,1,2,3],'it sends the same row sequence to sharing');
console.log('Shipped combined controls: chord -> CTC at unchanged G -> chord, with shared row events: OK');
