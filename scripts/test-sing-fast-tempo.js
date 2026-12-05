import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CHORD_SAMPLES,CHORD_HOP,RATE,chordId,ChordDetector} from '../assets/sing-guitar.js';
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
function render(secs){
 const count=Math.round(RATE*secs),buf=new Float32Array(timeline.length*count+CHORD_SAMPLES);
 for(const [j,{id}] of timeline.entries())for(let i=0;i<count;i++)buf[j*count+i]=sample(shapes[id],i/RATE);
 return buf;
}
function follow(buf,adapt=true){
 const d=new ChordDetector(),s=new RepeatChordSequence(),seen=[],changes=[];
 s.reset(0);
 for(let end=CHORD_SAMPLES;end<=buf.length;end+=CHORD_HOP){
  const at=(end-CHORD_SAMPLES/2)/RATE;
  const upcoming=adapt&&d.rapidCount>=3&&s.synchronized&&s.offset>=0?s.ahead(rows,s.row,s.offset,s.current,1)[0]:null;
  const next=upcoming&&upcoming.row<=s.row+1?upcoming.id:null;
  const c=d.push(buf.subarray(end-CHORD_SAMPLES,end),at,next);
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
