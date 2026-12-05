import assert from 'node:assert/strict';
import {CHORD_SAMPLES,RATE,chordId,ChordDetector,GuitarGuide} from '../assets/sing-guitar.js';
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
