import assert from 'node:assert/strict';
import {CHORD_SAMPLES,RATE,chordId,ChordDetector,ChordSequence,voiceCanSupport} from '../assets/sing-guitar.js';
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
