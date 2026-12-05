/* Local chord evidence for the opt-in Rohan pilot. No recording or extra model. */
export const CHORD_SAMPLES=4096, CHORD_HOP=2560, RATE=16000;
const pitch={C:0,D:2,E:4,F:5,G:7,A:9,B:11,H:11};
export function chordId(symbol){
 const m=/^([A-H])([#♯b♭]?)(m(?:i|in)?)?(?:maj7|7|6|add9)?(?:\/[A-H][#b]?)?$/.exec(String(symbol??'').trim());
 if(!m)return null;
 const accidental=m[2];
 const delta=!accidental?0:('#♯'.includes(accidental)?1:-1);
 return (pitch[m[1]]+delta+12)%12+(m[3]?12:0);
}
export function lineWeight(line){
 const text=String(line.raw??'').toLowerCase();
 const vowels=text.match(/[aeiouyáéěíóúůýäô]+/g)?.length??0;
 return Math.max(2,vowels)+0.4*Math.min(4,Math.max(0,(line.chords?.length??0)-1));
}
function span(line,pace){return Math.max(1.25,Math.min(10,lineWeight(line)*pace));}
function median(values){
 const a=[...values].sort((a,b)=>a-b),mid=a.length>>1;
 return a.length%2?a[mid]:(a[mid-1]+a[mid])/2;
}
export class GuitarGuide {
 constructor(){this.reset();}
 reset(){this.index=-1;this.at=0;this.fraction=.5;this.paces=[];this.prediction=null;}
 confirm(index,time,lines,progress=.5){
  if(!Number.isFinite(time)||index<0||index>=lines.length||index<=this.index)return;
  const fraction=Math.max(.10,Math.min(.95,Number.isFinite(progress)?progress:.5));
  if(this.index>=0){
   const delta=time-this.at,steps=index-this.index;
   if(steps<=2&&delta>steps*1.1&&delta<steps*10){
    let weight=(1-this.fraction)*lineWeight(lines[this.index])+fraction*lineWeight(lines[index]);
    for(let i=this.index+1;i<index;i++)weight+=lineWeight(lines[i]);
    const pace=delta/weight;
    if(pace>=.13&&pace<=1.05){
     this.paces.push(pace);
     if(this.paces.length>5)this.paces.shift();
    }
   }
  }
  this.index=index;this.at=time;this.fraction=fraction;this.prediction=null;
 }
 chord({from,to,time},lines){
  if(!this.paces.length||this.index<0||!Number.isFinite(time)||from==null||to==null||from===to||time<=this.at)return null;
  const lastIndex=this.prediction?.index??this.index;
  const next=lastIndex+1;
  if(next>this.index+2||next>=lines.length)return null;
  const current=lines[lastIndex],upcoming=lines[next];
  // Do not guess through unmarked chord changes, section headers or instrumental bars.
  if(upcoming.barrier||!current.chords.length||!upcoming.chords.length)return null;
  const heardLast=current.chords.at(-1)===from;
  // A strong sung fragment already pins the current line. Its own chord
  // may have been obscured by voice, so the preceding row may be the last
  // stable harmony on that first fallback transition.
  const preceded=!this.prediction&&!current.barrier&&this.index>0&&lines[this.index-1].chords.at(-1)===from;
  if(!(heardLast||preceded)||upcoming.chords[0]!==to)return null;
  const previousTime=this.prediction?.time??this.at;
  const duration=span(current,median(this.paces));
  const elapsed=time-previousTime;
  const expected=this.prediction?duration:duration*Math.max(.28,1-this.fraction+.15);
  if(elapsed<Math.max(.55,expected*(heardLast?.40:.58))||elapsed>Math.min(12,expected*1.6+(this.prediction?.55:1.55)))return null;
  this.prediction={index:next,time};
  return next;
 }
}

// Chord-only mode: the user supplies position, the microphone supplies ordered
// chord changes. Identical markers and chordless rows do not create events.
export class ChordSequence {
 reset(index=0){this.row=index;this.offset=-1;this.current=null;this.last=null;this.synchronized=false;}
 hear(chord,lines){
  if(chord==null||chord===this.last||!lines[this.row])return null;
  this.last=chord;
  if(this.offset<0){
   const line=lines[this.row];
   const start=line.chords[0]??(!line.barrier?lines[this.row-1]?.chords.at(-1):null);
   if(chord===start){this.current=chord;this.offset=line.chords.length?0:line.chords.length;this.synchronized=true;}
   return null;
  }
  if(chord===this.current){this.synchronized=true;return null;}
  if(!this.synchronized)return null;
  for(let row=this.row;row<=Math.min(this.row+2,lines.length-1);row++){
   if(row>this.row&&lines[row].barrier)break;
   for(let j=row===this.row?this.offset+1:0;j<lines[row].chords.length;j++){
    const expected=lines[row].chords[j];
    if(expected===this.current)continue;
    if(chord!==expected){this.synchronized=false;return null;}
    const moved=row!==this.row;
    this.row=row;this.offset=j;this.current=chord;
    return moved?row:null;
   }
  }
  this.synchronized=false;
  return null;
 }
}

const size=CHORD_SAMPLES, bits=Math.log2(size);
const window=Float32Array.from({length:size},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(size-1)));
const reverse=Uint16Array.from({length:size},(_,i)=>{let r=0;for(let b=0;b<bits;b++,i>>=1)r=(r<<1)|(i&1);return r;});
const sine=Float32Array.from({length:size/2},(_,i)=>-Math.sin(2*Math.PI*i/size));
const cosine=Float32Array.from({length:size/2},(_,i)=>Math.cos(2*Math.PI*i/size));
const spectra=({real,imag,power},input)=>{
 let energy=0;
 for(let i=0;i<size;i++){const x=input[i];energy+=x*x;real[reverse[i]]=x*window[i];imag[reverse[i]]=0;}
 if(energy/size<.000003)return false;
 for(let width=2;width<=size;width*=2){
  const half=width/2,step=size/width;
  for(let i=0;i<size;i+=width)for(let j=0,k=0;j<half;j++,k+=step){
   const a=i+j,b=a+half;
   const tr=real[b]*cosine[k]-imag[b]*sine[k],ti=real[b]*sine[k]+imag[b]*cosine[k];
   real[b]=real[a]-tr;imag[b]=imag[a]-ti;real[a]+=tr;imag[a]+=ti;
  }
 }
 for(let i=0;i<power.length;i++)power[i]=real[i]*real[i]+imag[i]*imag[i];
 return true;
};
export class ChordDetector {
 constructor(){
  this.buffers={real:new Float32Array(size),imag:new Float32Array(size),power:new Float32Array(400)};
  this.reset();
 }
 reset(){this.stable=null;this.vote=null;this.votes=0;this.last=null;}
 classify(input){
  if(input.length!==size||!spectra(this.buffers,input))return null;
  const p=this.buffers.power, notes=new Float32Array(12), bass=new Float32Array(12);
  let peak=0;for(let i=19;i<342;i++)peak=Math.max(peak,p[i]);
  let sum=0,bassSum=0;
  for(let i=19;i<342;i++){
   const power=p[i];if(power<peak*.013||power<=p[i-1]||power<p[i+1])continue;
   const lo=Math.log(p[i-1]+1e-12),mid=Math.log(power),hi=Math.log(p[i+1]+1e-12);
   const shift=.5*(lo-hi)/Math.min(-1e-7,lo-2*mid+hi);
   const hz=(i+shift)*RATE/size,midi=69+12*Math.log2(hz/440),near=Math.round(midi);
   const detune=Math.abs(midi-near);if(detune>.39)continue;
   const pc=(near+120)%12,energy=Math.sqrt(power)*(1-1.6*detune);
   const weight=energy/(1+hz/530);
   notes[pc]+=weight;sum+=weight;
   if(hz<255){bass[pc]+=weight;bassSum+=weight;}
  }
  if(!sum)return null;
  let best=-1,score=-Infinity,runner=-Infinity;
  for(let id=0;id<24;id++){
   const root=id%12,third=(root+(id<12?4:3))%12,fifth=(root+7)%12;
   const r=notes[root]/sum,t=notes[third]/sum,f=notes[fifth]/sum;
   // Reject single sung pitches and nearly single-note evidence.
   if(r<.09||t<.08||f<.07)continue;
   const coverage=r+t+f;
   const s=coverage+.38*Math.min(r,t,f)+.15*r+.14*(bass[root]/(bassSum||1));
   if(coverage<.63)continue;
   if(s>score){runner=score;score=s;best=id;}
   else runner=Math.max(runner,s);
  }
  return best>=0&&score-runner>=.076?best:null;
 }
 push(input,time){
  const next=this.classify(input);
  if(next==null){
   this.vote=null;this.votes=0;
   if(this.last!==null&&time-this.last>1.45)this.stable=null;
   return null;
  }
  this.last=time;
  if(next!==this.vote){this.vote=next;this.votes=1;return null;}
  if(++this.votes<2||next===this.stable)return null;
  const from=this.stable;this.stable=next;
  return from!==null?{from,to:next,time}:null;
 }
}
