import assert from 'node:assert/strict';
import {CHORD_SAMPLES,CHORD_HOP,RATE,chordId,ChordDetector,ChordSequence,RowTempo,rowUnits,voiceCanSupport} from '../assets/sing-guitar.js';
const guitar={F:[41,48,53,57,60,65],C:[48,52,55,60,64],Am:[45,52,57,60,64],G:[43,47,50,55,59,67],D:[50,57,62,66]};
function pluck(voicing,{vocal=0,offset=0}={}){
 return Float32Array.from({length:CHORD_SAMPLES},(_,i)=>{
  const t=i/RATE+offset;
  return voicing.reduce((y,midi,j)=>{
   const u=t-j*.007;if(u<0)return y;
   const f=440*2**((midi-69)/12);
   return y+Math.exp(-3.6*u)*(.045*Math.sin(2*Math.PI*f*u)+.014*Math.sin(4*Math.PI*f*u)+.009*Math.sin(6*Math.PI*f*u));
  },0)+vocal*Math.sin(2*Math.PI*281*t+.25*Math.sin(2*Math.PI*6*t));
 });
}
assert.equal(chordId('Ami'),21);
assert.deepEqual(['B','Bb','H','Hb','A#','B#'].map(chordId),[10,10,11,10,10,0]);assert.equal(chordId('F#'),6);assert.equal(chordId(''),null);
const detector=new ChordDetector();
for(const [name,voicing] of Object.entries(guitar)){
 for(const {vocal,offset} of [{vocal:0,offset:0},{vocal:.05,offset:.12}]){
  const detected=detector.classify(pluck(voicing,{vocal,offset}));
  if(name==='Am'&&vocal)assert.ok(detected===null||detected===chordId(name),'abstain when a held vocal pitch makes Am ambiguous');
  else assert.equal(detected,chordId(name),name);
 }
}
assert.equal(detector.classify(pluck([57],{vocal:0})),null,'single pitch is not a chord');
assert.equal(detector.classify(new Float32Array(CHORD_SAMPLES)),null);
const {readFileSync}=await import('node:fs');
const actual=readFileSync(new URL('../songs/152-srdce-jako-knize-rohan-richard-muller.pro',import.meta.url),'utf8').split(/\r?\n/)
 .filter(line=>line.trim()&&!line.startsWith('{'))
 .map(line=>({raw:line.replace(/\[[^\]]*\]/g,''),chords:[...line.matchAll(/\[([^\]]+)\]/g)].map(m=>chordId(m[1]))}));
const solo=new ChordSequence();
const instrument=new ChordDetector();
solo.reset(0);
let t=0;
function play(name){
 let result=null;
 for(const offset of [0,.16,.32]){
  instrument.push(pluck(guitar[name],{offset}),t+=.16);
  if(instrument.vote===instrument.stable&&instrument.stable!=null)result=solo.hear(instrument.stable,actual)??result;
 }
 return result;
}
assert.equal(play('Am'),null,'no unanchored jump from an arbitrary chord');
assert.equal(play('F'),null);
assert.equal(play('F'),null,'same chord is not a change');
assert.equal(play('C'),null,'chord within the first lyric is not a row change');
assert.equal(play('Am'),1,'instrument alone advances on the first boundary');
assert.equal(play('G'),null);
assert.equal(play('D'),null,'unexpected strum does not advance');
assert.equal(play('F'),null,'do not advance until the known chord is heard again');
assert.equal(play('G'),null);
assert.equal(play('F'),2);
assert.equal(play('C'),3);
assert.equal(play('Am'),4);
assert.equal(play('G'),null);
solo.reset(3);
assert.equal(solo.hear(chordId('C'),actual),null,'tap selects a later anchor');
assert.equal(solo.hear(chordId('Am'),actual),4);
const gap=[{chords:[5]},{chords:[5]},{chords:[]},{chords:[0]}];
solo.reset(0);
assert.equal(solo.hear(5,gap),null);
assert.equal(solo.hear(0,gap),3,'jump only to the next distinct marked chord');
solo.reset(0);
assert.equal(solo.hear(5,gap),null);
assert.equal(solo.hear(0,[gap[0],{...gap[1],barrier:true},...gap.slice(2)]),null,'do not skip a written section boundary');
solo.reset(0);
const repeat=[{chords:[5,5]},{chords:[5]},{chords:[0]}];
assert.equal(solo.hear(5,repeat),null);
assert.equal(solo.hear(5,repeat),null,'same sounding chord cannot locate the next lyric');
assert.equal(solo.hear(0,repeat),2,'the next distinct boundary can identify the following lyric');
const unsupported=[{chords:[chordId('G'),null]},{chords:[chordId('F')]}];
solo.reset(0);
assert.equal(solo.hear(chordId('G'),unsupported),null);
assert.equal(solo.hear(chordId('F'),unsupported),null,'unknown chord is not silently discarded');
assert.equal(solo.synchronized,false,'voice is allowed to recover a chart with an unknown chord');
console.log('Rohan real chord layout with modeled guitar audio, no speech, re-anchor and unreliable changes: OK');

const follow=new ChordSequence();
const endG=actual.findIndex((line,i)=>line.chords.at(-1)===chordId('G')&&actual[i+1]?.chords.length===1&&actual[i+1].chords[0]===chordId('G')&&actual[i+2]?.chords[0]===chordId('F'));
assert.ok(endG>=2,'actual Rohan chart has the reported G -> G -> F case');
follow.reset(endG);
for(const c of actual[endG].chords)assert.equal(follow.hear(c,actual),null);
for(let i=0;i<20;i++)assert.equal(follow.hear(chordId('G'),actual),null,'another G strum is not a change');
assert.equal(follow.hear(chordId('F'),actual),endG+2,'closest different chord sets the next lyric');
const heard={index:endG+1,time:8};
const shown={index:endG,time:7};
assert.equal(voiceCanSupport(heard,shown,8.2,true,8.1),false,'clear words do not interrupt a tracked chord');
assert.equal(voiceCanSupport(heard,shown,8.2,false,8.1),true,'clear words may recover a lost chord sequence');
assert.equal(voiceCanSupport(heard,shown,9.5,true,8.1),true,'clear words may continue when the last guitar chord fades');
assert.equal(voiceCanSupport(heard,{index:endG+2,time:8.3},8.4,false,8.1),false,'past words never rewind a newer chord');
assert.equal(voiceCanSupport(heard,shown,13,false,8.1),false,'do not show speech evidence that expired');
console.log('Real G -> G -> F: no timed advance; nearest different chord; song lyrics only fill gaps: OK');

const flags=readFileSync(new URL('../songs/178-nechte-vlajky-vlat-ales-brichta.pro',import.meta.url),'utf8').split(/\r?\n/)
 .filter(line=>line.trim()&&!line.startsWith('{'))
 .map(line=>{
  const raw=line.replace(/\[[^\]]*\]/g,'').trim();
  return {raw,instrumental:!raw,chords:[...line.matchAll(/\[([^\]]+)\]/g)].map(m=>chordId(m[1]))};
 });
const voicings={...guitar,[chordId('Am')]:guitar.Am,[chordId('F')]:guitar.F,[chordId('C')]:guitar.C,[chordId('G')]:guitar.G};
const written=[];
for(const [row,line] of flags.entries())for(const id of line.chords)
 if(id!==written.at(-1)?.id)written.push({row,id});
assert.ok(flags[0].instrumental&&flags.some((line,i)=>i>0&&line.instrumental));
const riff=new ChordSequence();
const mic=new ChordDetector();
riff.reset(0);
const duration=Math.round(RATE*.23);
const recording=new Float32Array((written.length-1)*duration+CHORD_SAMPLES+CHORD_HOP);
written.forEach(({id},i)=>recording.set(pluck(voicings[id]).subarray(0,i===written.length-1?CHORD_SAMPLES:duration),i*duration));
const changes=[];
const detected=[];
for(let end=CHORD_SAMPLES;end<=recording.length;end+=CHORD_HOP){
 const time=(end-CHORD_SAMPLES/2)/RATE;
 mic.push(recording.subarray(end-CHORD_SAMPLES,end),time);
 if(mic.stable!=null&&mic.vote===mic.stable){
  if(mic.stable!==detected.at(-1))detected.push(mic.stable);
  const moved=riff.hear(mic.stable,flags,time);
  if(moved!==null)changes.push(moved);
 }
}
assert.deepEqual(detected,written.map(c=>c.id),'track each full 230 ms chord with contiguous synthetic strums');
assert.deepEqual(changes,flags.slice(1).map((_,i)=>i+1),'follow every row, including the intro and interlude');

riff.reset(0);
for(const c of flags[0].chords)riff.hear(c,flags);
assert.equal(riff.hear(chordId('C'),flags,1.1),null,'after missing F, one chord is not enough to jump');
assert.equal(riff.hear(chordId('G'),flags,1.3),1,'two distinct matches recover in the next written row');
assert.equal(riff.hear(chordId('Am'),flags,1.54),null);
assert.equal(riff.hear(chordId('F'),flags,1.77),2);

const clock=new RowTempo();
clock.reset();
const timing=Array.from({length:6},()=>({raw:'Hezky se zpívá',chords:[0,7]}));
const row=()=>rowUnits(timing[0])*.25;
clock.confirm(0,0,timing);
clock.confirm(1,row(),timing);
clock.confirm(2,2*row(),timing);
assert.ok(Math.abs(clock.seconds-.25)<1e-8);
assert.equal(clock.predict(3*row(),timing,{searching:true,music:true}),null,'do not advance early');
assert.equal(clock.predict(4*row(),timing,{searching:true,music:false}),null,'silence or a held chord is not a clock');
assert.equal(clock.predict(4*row(),timing,{searching:false,music:true}),null,'tempo does not outrank a confirmed chord sequence');
assert.equal(clock.predict(4*row(),timing,{searching:true,music:true}),3,'tempo can tentatively advance by one');
assert.equal(clock.predict(5*row(),timing,{searching:true,music:true}),null,'do not keep scrolling without confirmation');
clock.confirm(3,3*row(),timing);
timing[4].instrumental=true;
assert.equal(clock.predict(5*row(),timing,{searching:true,music:true}),null,'never estimate past an instrumental boundary');
console.log('Real Vlajky chord chart: continuous 230 ms modeled strums, instrumental sections, two-chord recovery and bounded adaptive tempo: OK');

const tricky=[{chords:[0,7]},{chords:[5,9,2]},{chords:[7,0]}];
riff.reset(0);riff.hear(0,tricky);riff.hear(7,tricky);
assert.equal(riff.hear(9,tricky,8),null,'waiting a long time is not evidence that the earlier chord was skipped');
assert.equal(riff.hear(2,tricky,8.2),1,'two distinct matches still recover fast passages');
assert.equal(riff.hear(7,tricky,8.4),2);
assert.equal(voiceCanSupport({...heard,fragment:true},shown,8.2,false,8.1,false),false);
assert.equal(voiceCanSupport({...heard,fragment:true},shown,8.2,true,8.1,true),false,'even late, may not override a healthy held harmony');
assert.equal(voiceCanSupport({...heard,fragment:true},shown,8.2,false,8.1,true),true);
assert.equal(voiceCanSupport({...heard,fragment:true},shown,9.5,true,8.1,true),true);

const adaptive=new ChordDetector();
const empty=new Float32Array(CHORD_SAMPLES);
let label=chordId('G'),time=0;
adaptive.classify=()=>label;
function frame(next=label){label=next;time+=CHORD_HOP/RATE;return adaptive.push(empty,time);}
frame();frame();
assert.equal(adaptive.stable,chordId('G'));
for(let i=0;i<60;i++){
 frame(chordId('G'));
 if(i>=12&&i%11===9){
  frame(chordId('C'));frame(chordId('C'));
  assert.equal(adaptive.stable,chordId('G'),'brief wrong readings must not advance during a held chord');
  frame(chordId('G'));
 }
}
assert.equal(frame(chordId('C')),null);
assert.equal(frame(chordId('C')),null,'real changes after a long hold wait for extra confirmation');
assert.equal(frame(chordId('C'))?.to,chordId('C'));
assert.equal(frame(chordId('F')),null);
assert.equal(frame(chordId('F'))?.to,chordId('F'),'confirmed quick changes resume without switching modes');
console.log('Slow sustained harmony, false fleeting alternate, and automatic return to fast chords: OK');
const heldSeconds=4;
const sustained=Float32Array.from({length:Math.round((heldSeconds+.6)*RATE)},(_,i)=>{
 const t=i/RATE, voicing=t<heldSeconds?guitar.G:guitar.C;
 const at=t<heldSeconds?t%(.67):t-heldSeconds;
 return voicing.reduce((y,midi,j)=>{
  const u=at-j*.007;if(u<0)return y;
  const f=440*2**((midi-69)/12);
  return y+Math.exp(-2.2*u)*(.042*Math.sin(2*Math.PI*f*u)+.011*Math.sin(4*Math.PI*f*u));
 },0)+.025*Math.sin(2*Math.PI*(t<2?263:329.6)*t);
});
const heldDetector=new ChordDetector(),heldSequence=new ChordSequence();
const heldChart=[{chords:[chordId('G')]},{chords:[chordId('G')]},{chords:[chordId('C')]}];
heldSequence.reset(0);
const changesDuringHold=[];
for(let end=CHORD_SAMPLES;end<=sustained.length;end+=CHORD_HOP){
 const at=(end-CHORD_SAMPLES/2)/RATE;
 heldDetector.push(sustained.subarray(end-CHORD_SAMPLES,end),at);
 if(heldDetector.stable!==null&&heldDetector.stable===heldDetector.vote){
  const next=heldSequence.hear(heldDetector.stable,heldChart,at);
  if(next!==null){assert.ok(at>=heldSeconds-.1);changesDuringHold.push(next);}
 }
}
assert.deepEqual(changesDuringHold,[2],'repeated G strums and changing vocal note must wait for the real C');
console.log('Four seconds of strumming the same G with simulated voice: no premature row advance: OK');
riff.reset(0);riff.hear(0,tricky);riff.hear(7,tricky);
assert.equal(riff.hear(9,tricky,2,true),1,'a spectrally certain chord can skip one missed marker within a nearby row');
riff.reset(0);riff.hear(0,tricky);riff.hear(7,tricky);
assert.equal(riff.hear(2,tricky,2,true),null,'a different chord alone cannot jump past multiple expected markers');
assert.equal(voiceCanSupport({...heard,strong:true},shown,8.2,true,8.1,false),true,'strong distinctive voice advances while guitar continues');

const timed=new ChordDetector();
const gProfile=Array.from({length:24},(_,i)=>Number(i===7||i===19));
const cProfile=Array.from({length:24},(_,i)=>Number(i===0||i===12));
let elapsed=0;
function labelWithProfile(id,profile,confident=true){
 timed.classify=()=>{timed.profile=profile;timed.confident=confident;return id;};
 elapsed+=CHORD_HOP/RATE;
 return timed.push(empty,elapsed);
}
for(let i=0;i<34;i++)labelWithProfile(chordId('G'),gProfile);
labelWithProfile(chordId('C'),gProfile);
assert.equal(labelWithProfile(chordId('C'),gProfile),null,'two high confidence labels with a held spectrum are not a quick transition');
assert.equal(timed.stable,chordId('G'));
labelWithProfile(chordId('G'),gProfile);
labelWithProfile(chordId('C'),cProfile);
assert.equal(labelWithProfile(chordId('C'),cProfile)?.to,chordId('C'),'clear harmonic and bass change takes two windows even after sustain');

const pickup=[{chords:[0,5,7]},{chords:[5,9]},{chords:[7,0]}];
riff.reset(0);
assert.equal(riff.hear(7,pickup,.5,true),null,'can lock mid-row without moving the display');
assert.equal(riff.current,7);
assert.equal(riff.hear(2,pickup,1.8,true),null,'unwritten D cannot advance');
assert.equal(riff.hear(5,pickup,3,true),1,'a clear next written chord does not wait for another subsequent change');
const almost=pickup.map(l=>({...l}));
almost[1].barrier=true;
riff.reset(0);riff.hear(7,almost,.5,true);
assert.equal(riff.hear(5,almost,3,true),null,'a section boundary still requires strong context');
console.log('Verified spectrum change bypasses only the extra stabilization delay; exact chart rejoin is immediate: OK');

const verses=readFileSync(new URL('../songs/131-milionar-jaromir-nohavice.pro',import.meta.url),'utf8').split(/\r?\n/)
 .map((raw,i,all)=>({raw:raw.replace(/\[[^\]]*\]/g,''),sectionStart:i>0&&!all[i-1].trim(),chords:[...raw.matchAll(/\[([^\]]+)\]/g)].map(m=>chordId(m[1]))}))
 .filter(l=>l.raw.trim()&&!l.raw.startsWith('{'));
const transition=verses.findIndex((l,i)=>i>=2&&l.sectionStart&&l.chords[0]===verses[i-1]?.chords.at(-1)&&l.chords.some(c=>c!==l.chords[0]));
assert.ok(transition>1);
const same=verses[transition].chords[0],entry=new ChordSequence();
entry.reset(transition-1);
for(const c of verses[transition-1].chords)entry.hear(c,verses);
assert.equal(entry.sharedSection(verses),transition,'same last/first chord across an actual stanza break is explicit');
const clock2=new RowTempo();clock2.reset();
const startAt=12;
clock2.confirm(transition-3,startAt-rowUnits(verses[transition-3])*.25-rowUnits(verses[transition-2])*.25,verses);
clock2.confirm(transition-2,startAt-rowUnits(verses[transition-2])*.25,verses);
clock2.confirm(transition-1,startAt,verses);
const sectionDuration=rowUnits(verses[transition-1])*.25;
assert.equal(clock2.predict(startAt+sectionDuration*1.1,verses,{music:false,sharedSection:transition}),null,'no guitar or voice during a pause, no estimate');
assert.equal(clock2.predict(startAt+sectionDuration*1.1,verses,{music:true}),null,'ordinary same chords are still no signal to advance');
assert.equal(clock2.predict(startAt+sectionDuration*1.1,verses,{music:true,sharedSection:transition}),transition);
assert.equal(clock2.predict(startAt+sectionDuration*2,verses,{music:true,sharedSection:transition}),null,'tempo may preview only one line');
assert.equal(entry.row,transition-1,'a tempo preview does not move the chord tracker');
assert.equal(entry.hear(same,verses),null);
assert.equal(entry.hear(verses[transition].chords.find(c=>c!==same),verses),transition,'the next distinct chord confirms the entrance');
console.log('Real Milionář section: inherited chord, bounded timed preview, and independent chord confirmation: OK');
assert.deepEqual(['Fmaj','Fmaj2D','(Fmaj7)','F6','Fadd9','Fmaj9'].map(chordId),Array(6).fill(chordId('F')));
assert.deepEqual(['Am1D','Ami9','Ami6','(Ami)'].map(chordId),Array(4).fill(chordId('Am')));
assert.deepEqual(['Asus2','H5','Ebdim'].map(chordId),[null,null,null],'do not guess a major or minor chord from other chord types');
const varied=new ChordSequence();
const nearby=[{chords:[0,7,2,16]},{chords:[0,7,2,16]}];
const begin=(beat)=>{
 varied.reset(0);
 for(const [i,id] of nearby[0].chords.entries())varied.hear(id,nearby,1+i*beat,true);
};
begin(1);
assert.equal(varied.hear(7,nearby,4.25,true,true),null,'after several slow changes a brief alternate must not skip the next chord');
assert.equal(varied.hear(0,nearby,5,true,true),1);
begin(.23);
assert.equal(varied.hear(7,nearby,2.1,true,true),1,'a good bass match can still catch up in a fast song');
begin(.23);
assert.equal(varied.hear(7,nearby,2.1,true,false),null,'a skip needs independent low notes as well as a chord label');
const sharedNoMark=[{chords:[0],raw:'Poslední verš'},{chords:[7],raw:'První část refrénu',sectionStart:true,changeAtStart:false}];
varied.reset(0);varied.hear(0,sharedNoMark,1);
assert.equal(varied.sharedSection(sharedNoMark),1,'after removal of redundant markers a sung pickup can still carry the prior chord');
assert.equal(varied.sharedSection([sharedNoMark[0],{...sharedNoMark[1],changeAtStart:true}]),null,'an actual change at the entrance is not a held pickup');
