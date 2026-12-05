import assert from 'node:assert/strict';
import {CHORD_SAMPLES,RATE,chordId,ChordDetector,ChordSequence,lineWeight,voiceWins} from '../assets/sing-guitar.js';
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
assert.equal(chordId('Ami'),21);assert.equal(chordId('F#'),6);assert.equal(chordId(''),null);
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
assert.equal(solo.hear(0,gap),null,'long chordless or unchanged section is not skipped');
solo.reset(0);
const repeat=[{chords:[5,5]},{chords:[5]},{chords:[0]}];
assert.equal(solo.hear(5,repeat),null);
assert.equal(solo.hear(5,repeat),null,'same sounding chord cannot locate the next lyric');
assert.equal(solo.hear(0,repeat),2,'the next distinct boundary can identify the following lyric');
console.log('Rohan real chord layout with modeled guitar audio, no speech, re-anchor and unreliable changes: OK');

const follow=new ChordSequence();
const endG=actual.findIndex((line,i)=>line.chords.at(-1)===chordId('G')&&actual[i+1]?.chords.length===1&&actual[i+1].chords[0]===chordId('G')&&actual[i+2]?.chords[0]===chordId('F'));
assert.ok(endG>=2,'actual Rohan chart has the reported G -> G -> F case');
follow.reset(endG-2);
let start=1;
for(let row=endG-2;row<=endG;row++){
 const duration=lineWeight(actual[row])*.37;
 actual[row].chords.forEach((c,j)=>follow.hear(c,actual,start+duration*j/actual[row].chords.length));
 if(row<endG)start+=duration;
}
const end=start+lineWeight(actual[endG])*.37;
assert.equal(follow.estimate(chordId('G'),end-.2,actual),null,'do not advance before the measured pace');
assert.equal(follow.hear(chordId('G'),actual,end+.12),null,'another G strum is not a change');
assert.equal(follow.estimate(chordId('G'),end+.12,actual),endG+1,'temporarily show the G-only lyric');
assert.equal(follow.estimate(chordId('G'),end+1.6,actual),null,'never extrapolate two lines from one held chord');
assert.equal(follow.hear(chordId('F'),actual,end+1.65),endG+2,'different chord confirms the following row');
assert.equal(follow.guessed,null);
follow.reset(endG);
assert.equal(follow.hear(actual[endG].chords[0],actual,3),null);
assert.equal(follow.hear(chordId('G'),actual,4),null);
assert.equal(follow.estimate(chordId('G'),7,actual),null,'no timing estimate before tempo is learned');
follow.followVoice(endG+1,actual,chordId('G'),7,.45);
assert.equal(follow.row,endG+1,'clear words can resolve an unchanged chord without waiting');
assert.equal(follow.hear(chordId('F'),actual,8),endG+2,'chords resume from the voice anchor');
assert.equal(voiceWins(endG,7,{index:endG+1,time:8,source:'tempo'}),false,'late result from old audio does not rewind');
assert.equal(voiceWins(endG,8.05,{index:endG+1,time:8,source:'tempo'}),true,'fresh words can correct a timing estimate');
console.log('Real G -> G -> F chart: learned tempo, one tentative row, next-chord resync and voice correction: OK');
