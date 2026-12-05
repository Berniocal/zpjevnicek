import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CHORD_SAMPLES,CHORD_HOP,RATE,chordId,localHarmony,ChordDetector} from '../assets/sing-guitar.js';
import {expandRepeats,repeatParts,RepeatChordSequence} from '../assets/sing-repeat.js';

const guitar={F:[41,48,53,57,60,65],C:[48,52,55,60,64],Am:[45,52,57,60,64],Dm:[50,57,62,65]};
const shapes=Object.fromEntries(Object.entries(guitar).map(([k,v])=>[chordId(k),v]));
const rows=expandRepeats(readFileSync(new URL('../songs/084-u-vcelina-divokej-bill.pro',import.meta.url),'utf8').split(/\r?\n/)
 .filter(line=>line.trim()&&!line.startsWith('{'))
 .flatMap((raw,i)=>(repeatParts(raw)??[{raw:raw.replace(/\[[^\]]+\]/g,''),chords:[...raw.matchAll(/\[([^\]]+)\]/g)].map(m=>m[1])}])
 .filter(p=>p.marker||p.raw.trim()||p.chords.length).map(p=>p.marker?p:{...p,chords:p.chords.map(chordId),sourceRow:i})));
const timeline=[];
for(const [row,line] of rows.entries())for(const id of line.chords)timeline.push({row,id});
assert.ok(rows.length>40);

function sample(notes,t){
 return notes.reduce((y,midi,j)=>{
  const u=t-j*.007;if(u<0)return y;
  const f=440*2**((midi-69)/12);
  return y+Math.exp(-3.6*u)*(.045*Math.sin(2*Math.PI*f*u)+.014*Math.sin(4*Math.PI*f*u)+.009*Math.sin(6*Math.PI*f*u));
 },0);
}
function render(secs,voicings=shapes){
 const count=Math.round(RATE*secs),buf=new Float32Array(timeline.length*count+CHORD_SAMPLES);
 for(const [j,{id}] of timeline.entries())for(let i=0;i<count;i++)buf[j*count+i]=sample(voicings[id],i/RATE);
 return buf;
}
function follow(buf,adapt=true,guide=false){
 const d=new ChordDetector(),s=new RepeatChordSequence(),seen=[],changes=[];
 s.reset(0);
 for(let end=CHORD_SAMPLES;end<=buf.length;end+=CHORD_HOP){
  const at=(end-CHORD_SAMPLES/2)/RATE;
  const upcoming=adapt&&d.rapidCount>=3&&s.synchronized&&s.offset>=0?s.ahead(rows,s.row,s.offset,s.current,1)[0]:null;
  const next=upcoming&&upcoming.row<=s.row+1?upcoming.id:null;
  const c=d.push(buf.subarray(end-CHORD_SAMPLES,end),at,next,91,guide?localHarmony(s,rows):null);
  if(d.stable==null||d.vote!==d.stable)continue;
  if(seen.at(-1)?.[0]!==d.stable)seen.push([d.stable,end]);
  const hit=s.hear(d.stable,rows,at,c?.confirmed===true||d.reliable===true);
  if(hit!==null)changes.push([hit,end]);
 }
 return {seen,changes,row:s.row};
}

const quick=render(.15),fast=follow(quick),longOnly=follow(quick,false);
assert.ok(longOnly.row<rows.length-10,'the previous long window loses the quick chart before the end');
assert.equal(fast.row,rows.length-1,'the short, expected-chord path reaches the end');
assert.deepEqual(fast.changes.map(([row])=>row),rows.slice(1).map((_,i)=>i+1),'every written repeat and line is followed in order');
const slow=render(.60);
assert.deepEqual(follow(slow),follow(slow,false),'slow strums retain the exact previous events and timing');
console.log('Real U včelína chart: adaptive detector follows both passes at 150 ms, unchanged timing at 600 ms: OK');


// Two independently plucked notes from the chart, with the third missing.
const dyads=Object.fromEntries(Object.entries({Dm:[50,57,62],C:[48,55,60],F:[41,48,53],Am:[45,52,57]}).map(([k,v])=>[chordId(k),v]));
const sparse=render(.23,dyads);
const withoutGuide=follow(sparse,true,false),withGuide=follow(sparse,true,true);
assert.ok(withoutGuide.row<rows.length/2,'the full triad detector alone stalls on partial harmonies');
assert.deepEqual(withGuide.changes.map(([row])=>row),rows.slice(1).map((_,i)=>i+1),'the guitarist alone moves through each row and repeat');
const held=Float32Array.from({length:RATE*6},(_,i)=>sample(dyads[chordId('Dm')],i/RATE%.27));
assert.equal(follow(held,true,true).row,0,'repeated strums of D minor do not move the cursor');
const single=Float32Array.from({length:RATE*6},(_,i)=>sample([38],i/RATE%.32));
assert.equal(follow(single,true,true).row,0,'one bass string and its overtones do not qualify as two notes');
const quiet=new Float32Array(RATE*8);
assert.equal(follow(quiet,true,true).row,0,'silence or the BPM hint alone never advance the chord cursor');
console.log('Včelín guitar-only: partial harmonies follow the score; held chord, a single string and silence stay put: OK');


// Optional held-out audio: rodriler/isolated-guitar-chords (CC BY 4.0),
// Test split only, two files each for C, Dm, F, Am and Noise.
// Save those files locally as <label>-0.wav and <label>-1.wav.
if(process.env.ZPJ_GUITAR_TEST_AUDIO){
 const {resolve,sep}=await import('node:path');
 const {pathToFileURL}=await import('node:url');
 const testDirectory=pathToFileURL(resolve(process.env.ZPJ_GUITAR_TEST_AUDIO)+sep);
 const {execFileSync}=await import('node:child_process');
 const get=(name,i)=> {
  const raw=execFileSync('ffmpeg',['-v','error','-i',new URL(name+'-'+i+'.wav',testDirectory).pathname,'-t','10','-ac','1','-ar','16000','-f','f32le','pipe:1']);
  const data=new Float32Array(raw.buffer,raw.byteOffset,raw.byteLength/4);
  const energy=[];
  for(let t=0;t+160<=data.length;t+=160)energy.push(data.subarray(t,t+160).reduce((s,x)=>s+x*x,0)/160);
  const peak=Math.max(...energy),on=Math.max(0,energy.findIndex(e=>e>peak*.14)-1)*160;
  const result=data.slice(on,Math.min(data.length,on+RATE));
  const avg=result.reduce((a,x)=>a+x*x,0)/Math.max(1,result.length);
  return result.map(x=>x*.036/Math.sqrt(avg||1));
 };
 const instruments=Object.fromEntries(['Dm','C','F','Am'].map(x=>[chordId(x),[get(x,0),get(x,1)]]));

 const length=Math.round(RATE*.30),recorded=new Float32Array(timeline.length*length+CHORD_SAMPLES);
 for(const [j,{id}] of timeline.entries()){
  const data=instruments[id][j%2];
  for(let i=0;i<length;i++)recorded[j*length+i]=(data[i]??0)*Math.min(1,(length-i)/56);
 }
 assert.ok(follow(recorded,true,false).row<rows.length-1,'normal detector can become stuck on these recordings');
 assert.deepEqual(follow(recorded,true,true).changes.map(([row])=>row),rows.slice(1).map((_,i)=>i+1),'held-out acoustic recordings follow every Včelín row');
 for(const name of ['Dm','Noise']){
  const clip=get(name,0),buffer=new Float32Array(RATE*10);
  for(let i=0;i<buffer.length;i++)buffer[i]=clip[i%clip.length];
  assert.equal(follow(buffer,true,true).row,0,'never move through the song on repeated '+name);
 }
 console.log('Held-out acoustic recordings: entire Včelín chart, repeated single harmony and ambient sound: OK');
}
