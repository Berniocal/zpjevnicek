import assert from 'node:assert/strict';
import {CHORD_SAMPLES,RATE,chordId,ChordDetector,GuitarGuide,ChordSequence} from '../assets/sing-guitar.js';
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
const transition=(a,b,t)=>({from:chordId(a),to:chordId(b),time:t});
const lines=Array.from({length:8},(_,i)=>({raw:'Modrý potok tiše běží',chords:(i%2===0?['F','C']:['Am','G']).map(chordId)}));
const guide=new GuitarGuide();
assert.equal(guide.chord(transition('C','Am',5),lines),null,'instrument alone cannot start');
guide.confirm(1,4,lines);assert.equal(guide.chord(transition('G','F',6),lines),null,'one lyric does not supply tempo');
guide.confirm(2,7,lines);assert.equal(guide.chord(transition('C','Am',7.4),lines),null,'too early');
assert.equal(guide.chord(transition('C','G',9.4),lines),null,'wrong harmony');
assert.equal(guide.chord(transition('C','Am',10),lines),3);
assert.equal(guide.chord(transition('G','F',13),lines),4);
assert.equal(guide.chord(transition('C','Am',16),lines),null,'never extrapolate a third lyric');
guide.confirm(3,14,lines);
assert.equal(guide.prediction,null,'a returning lyric overrides the estimate');
lines[4].barrier=true;assert.equal(guide.chord(transition('G','F',17),lines),null,'instrumental bar');
guide.reset();
assert.equal(guide.chord(transition('C','Am',20),lines),null,'pause or manual re-anchor clears the predictor');
console.log('Guitar triads with a vocal tone, firm lyric anchor, tempo, bounded prediction, recovery: OK');
const recovered=new GuitarGuide();
const partial=[
 {raw:'Modrý potok tiše běží',chords:[chordId('Am'),chordId('G')]},
 {raw:'Svítá nad řekou',chords:[chordId('F')]},
 {raw:'Slunce nad horou',chords:[chordId('C')]},
 {raw:'Vysoko nad lesem letí bílý pták',chords:[chordId('Am'),chordId('G')]}
];
recovered.confirm(0,4,partial,.6);
recovered.confirm(1,7,partial,.83);
assert.equal(recovered.chord(transition('G','C',7.9),partial),2,'a recently confirmed line survives one obscured strum');
assert.equal(recovered.chord(transition('C','Am',10.3),partial),3);
assert.equal(recovered.chord(transition('Am','G',13),partial),null);

const {readFileSync}=await import('node:fs');
const actual=readFileSync(new URL('../songs/152-srdce-jako-knize-rohan-richard-muller.pro',import.meta.url),'utf8').split(/\r?\n/)
 .filter(line=>line.trim()&&!line.startsWith('{'))
 .map(line=>({chords:[...line.matchAll(/\[([^\]]+)\]/g)].map(m=>chordId(m[1]))}));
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
