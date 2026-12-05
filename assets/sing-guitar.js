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
// Chord progression knows where it heard the last change. A repeated marker
// is timing information, not another acoustic event and never realigns it.
export class ChordSequence {
 reset(index=0){
  this.row=index;this.offset=-1;this.current=null;this.last=null;this.synchronized=false;
  this.entered=null;this.enteredFromChord=false;this.changed=null;this.paces=[];this.guessed=null;
 }
 pace(){return this.paces.length>=2?median(this.paces):null;}
 estimate(chord,time,lines){
  const pace=this.pace(),current=lines[this.row],next=lines[this.row+1];
  if(!pace||!this.synchronized||this.guessed!==null||this.entered===null||this.changed===null||
   !Number.isFinite(time)||!current||!next||next.barrier||chord!==this.current||
   current.chords.at(-1)!==chord||next.chords[0]!==chord)return null;
  if(time-this.entered<span(current,pace)*1.02||time-this.changed<.5)return null;
  return this.guessed=this.row+1;
 }
 followVoice(index,lines,chord,time,fraction=.5){
  if(!lines[index]||!Number.isFinite(time))return;
  const pace=this.pace(),line=lines[index];
  if(index===this.row&&this.synchronized){
   if(this.guessed!==null){
    this.guessed=null;this.changed=Math.max(this.changed??0,time);
    if(pace!==null){
     this.entered=Math.max(this.entered??0,time-span(line,pace)*Math.max(0,Math.min(.95,fraction)));
     this.enteredFromChord=false;
    }
   }
   return;
  }
  // If words resolve the next repeat of the same chord, carry the known
  // harmony across even when its note tails faded before inference finished.
  const inherited=chord==null&&this.synchronized&&index===this.row+1&&!line.barrier&&
   lines[this.row]?.chords.at(-1)===this.current&&line.chords[0]===this.current?this.current:null;
  chord??=inherited;
  this.row=index;this.current=null;this.last=null;this.offset=-1;this.synchronized=false;this.guessed=null;
  this.enteredFromChord=false;
  this.entered=pace===null?time:time-span(line,pace)*Math.max(0,Math.min(.95,fraction));
  this.changed=time;
  const offset=chord==null?-1:line.chords.indexOf(chord);
  if(offset>=0){
   this.offset=offset;this.current=chord;this.last=chord;this.synchronized=true;
  }
 }
 hear(chord,lines,time=null){
  if(chord==null||chord===this.last||!lines[this.row])return null;
  this.last=chord;
  if(this.offset<0){
   const line=lines[this.row];
   const start=line.chords[0]??(!line.barrier?lines[this.row-1]?.chords.at(-1):null);
   if(chord===start){
    this.current=chord;this.offset=0;this.synchronized=true;
    if(this.entered===null){this.entered=time;this.enteredFromChord=time!==null;}this.changed=time;
   }
   return null;
  }
  if(chord===this.current){this.synchronized=true;this.changed=time;return null;}
  if(!this.synchronized)return null;
  for(let row=this.row;row<=Math.min(this.row+2,lines.length-1);row++){
   if(row>this.row&&lines[row].barrier)break;
   for(let j=row===this.row?this.offset+1:0;j<lines[row].chords.length;j++){
    const expected=lines[row].chords[j];
    if(expected===this.current)continue;
    if(chord!==expected){this.synchronized=false;this.entered=null;this.enteredFromChord=false;return null;}
    const moved=row!==this.row;
    if(moved){
     // Learn timing only between actual chord-guided row starts, not guesses.
     if(row===this.row+1&&this.enteredFromChord&&this.entered!==null&&time!==null){
      const pace=(time-this.entered)/lineWeight(lines[this.row]);
      if(pace>=.14&&pace<=1.05){this.paces.push(pace);if(this.paces.length>5)this.paces.shift();}
     }
     this.entered=time;this.enteredFromChord=time!==null;this.guessed=null;
    }
    this.row=row;this.offset=j;this.current=chord;this.changed=time;
    return moved?row:null;
   }
  }
  this.synchronized=false;this.entered=null;this.enteredFromChord=false;
  return null;
 }
}

// Late inference from old audio must not rewind a newer chord or tempo mark.
export function voiceWins(index,time,shown){
 return !shown||index>=shown.index||shown.source==='voice'||shown.source==='manual'||time>=shown.time-.28;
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
