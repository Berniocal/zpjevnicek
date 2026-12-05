import assert from 'node:assert/strict';
import {STRINGS,makePitchDetector,stringReading} from '../assets/tuner-pitch.js';
function pluck(hz,rate){
 return Float32Array.from({length:4096},(_,i)=>{
  const t=i/rate,x=2*Math.PI*hz*t;
  return Math.exp(-t*12)*(.24*Math.sin(x)+.19*Math.sin(2*x+.4)+.09*Math.sin(3*x+.5)+.07*Math.sin(5*x))+
   .001*Math.sin(2*Math.PI*917*t);
 });
}
for(const rate of [44100,48000]){
 const detect=makePitchDetector(rate);
 for(const string of STRINGS){
  for(const cents of [-32,0,30]){
   const real=string.hz*2**(cents/1200), result=detect(pluck(real,rate));
   assert.ok(result!==null,string.name+' '+rate);
   assert.ok(Math.abs(1200*Math.log2(result/real))<1.6,`${string.name}: expected ${real}, saw ${result}`);
   const reading=stringReading(result);
   assert.equal(reading.string.number,string.number);
   assert.equal(reading.hz,result);
   assert.ok(Math.abs(reading.cents-cents)<1.6);
  }
 }
 assert.equal(detect(new Float32Array(4096)),null);
 let seed=192;
 assert.equal(detect(Float32Array.from({length:4096},()=>((seed=(1664525*seed+1013904223)>>>0)/2**32-.5)*.16)),null,'broadband noise is not a string');
}
assert.equal(stringReading(109.8).string.name,'A');
assert.equal(new Intl.NumberFormat('cs-CZ',{minimumFractionDigits:1,maximumFractionDigits:1}).format(109.8),'109,8');
assert.equal(stringReading(160,5).string.hz,110,'manual string selection does not jump to the nearest other string');
assert.equal(stringReading(null),null);
console.log('All six strings in standard guitar tuning, cents, quiet/noisy input, manual selection and Czech Hz formatting: OK');

const {readFileSync}=await import('node:fs');
const {default:vm}=await import('node:vm');
const source=readFileSync(new URL('../assets/tuner.js',import.meta.url),'utf8').replace(/^import.*\n/gm,'');
const html=readFileSync(new URL('../song.html',import.meta.url),'utf8');
assert.match(html,/id="tuner-open"[^>]+aria-label="Kytarová ladička"/);
assert.match(html,/id="tuner-hz"[^>]*>— Hz/);
function node(){
 const listeners={};
 return {hidden:false,style:{},textContent:'',open:false,classList:{remove(){},toggle(){}},addEventListener:(k,fn)=>listeners[k]=fn,
  click:()=>listeners.click?.(),querySelectorAll:()=>[],showModal(){this.open=true;},close(){this.open=false;}};
}
const ids=new Map(),id=k=>{if(!ids.has(k))ids.set(k,node());return ids.get(k);};
const events=[],frames=new Map();
let frameNo=0,live=0,tone=109.8;
const wire=()=>({connect(next){return next;},disconnect(){}});
class Audio{
 constructor(){this.state='running';this.sampleRate=48000;}
 resume(){return Promise.resolve();}
 close(){this.state='closed';return Promise.resolve();}
 createMediaStreamSource(){return wire();}
 createAnalyser(){return {...wire(),getFloatTimeDomainData:array=>array.set(pluck(tone,48000))};}
 createGain(){return {...wire(),gain:{value:1}};}
}
const document={hidden:false,getElementById:id,addEventListener(){}};
vm.runInNewContext(source,{
 STRINGS,makePitchDetector,stringReading,document,Intl,setTimeout,clearTimeout,
 window:{AudioContext:Audio,addEventListener(){},dispatchEvent:e=>events.push(e.detail)},
 navigator:{mediaDevices:{getUserMedia:async()=>{
  live++;let stopped=false;
  const track={addEventListener(){},stop(){if(!stopped){live--;stopped=true;}}};
  return {getTracks:()=>[track],getAudioTracks:()=>[track]};
 }}},
 CustomEvent:class{constructor(type,{detail}){Object.assign(this,{type,detail});}},
 requestAnimationFrame:fn=>{frames.set(++frameNo,fn);return frameNo;},cancelAnimationFrame:key=>frames.delete(key)
});
id('tuner-open').click();
await new Promise(r=>setImmediate(r));
assert.equal(live,1);
function frame(t){const queued=[...frames.values()];frames.clear();for(const fn of queued)fn(t);}
frame(0);
assert.match(id('tuner-hz').textContent,/^109,[789] Hz$/,'UI shows a live decimal frequency');
assert.equal(id('tuner-note').textContent,'A · 5. struna');
assert.equal(id('tuner-message').textContent,'Naladěno');
id('tuner-close').click();
assert.equal(live,0,'leaving tuner shuts down the microphone');
assert.deepEqual(events,[true,false],'tuner pauses and releases the lyrics capture');
assert.equal(frames.size,0);
console.log('Shipped tuner UI: live 109,8 Hz, tuning hint and mic lifecycle: OK');
