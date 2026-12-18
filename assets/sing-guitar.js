import {asBpm,hintFitsChordInterval} from './sing-tempo.js';
import {GUITAR_TEMPLATES} from './sing-guitar-templates.js';
/* Local chord evidence. No recording or extra model. */
export const CHORD_SAMPLES=4096, CHORD_HOP=1024, RATE=16000;
const pitch={C:0,D:2,E:4,F:5,G:7,A:9,B:10,H:11};
export function chordId(symbol){
 // These extensions retain the same major/minor triad. Leave suspended,
 // diminished and power chords unknown instead of guessing their quality.
 const token=String(symbol??'').trim().replace(/^\(([^()]+)\)$/,'$1').replace(/\d{1,2}[dD]$/,'');
 const m=/^([A-H])([#♯b♭]?)(m(?:i|in)?)?(?:maj(?:7|9)?|7|6|9|add9)?(?:\/[A-H][#b]?)?$/.exec(token);
 if(!m)return null;
 const accidental=m[2];
 const delta=!accidental?0:('#♯'.includes(accidental)?1:-1);
 // Match the song renderer's Czech B/Bb (B-flat) and H (B-natural).
 const root=m[1]==='B'?(delta>0?0:10):(pitch[m[1]]+delta+12)%12;
 return root+(m[3]?12:0);
}
// Consecutive identical markers are one harmonic segment, even across lines.
// Nothing moves the cursor until the next written distinct harmony is heard.
export class ChordSequence {
 reset(index=0){this.row=index;this.offset=-1;this.current=null;this.last=null;this.pending=null;this.synchronized=false;this.lockTime=null;this.intervals=[];}
 followVoice(index,lines,chord){
  const line=lines[index];
  if(!line||(index===this.row&&this.synchronized))return;
  if(chord==null&&this.synchronized&&index===this.row+1&&!line.barrier&&
   lines[this.row]?.chords.at(-1)===this.current&&line.chords[0]===this.current)chord=this.current;
  this.reset(index);
  const offset=chord==null?-1:line.chords.indexOf(chord);
  if(offset>=0){
   this.offset=offset;this.current=chord;this.last=chord;this.synchronized=true;
  }
 }
 // A separate local search can latch onto two consecutive, distinct written
 // chords near an estimated row. The estimate alone never updates the tracker.
 recover(previous,chord,lines,floor){
  if(previous===chord)return null;
  const matches=new Map();
  for(let i=Math.max(0,floor-2);i<lines.length&&i<=floor+3;i++){
   for(let j=0;j<lines[i].chords.length;j++){
    if(lines[i].chords[j]!==previous)continue;
    const fit=this.ahead(lines,i,j,previous,1)[0];
    if(fit?.id===chord&&fit.row>=floor&&fit.row<=floor+3)matches.set(fit.row+':'+fit.offset,fit);
   }
  }
  if(matches.size!==1)return null;
  const at=matches.values().next().value;
  this.last=chord;
  this.lock(at);
  return at.row;
 }
 sharedSection(lines){
  const next=lines[this.row+1],here=lines[this.row];
  if(!this.synchronized||this.current==null||this.offset<0||!here||!next?.sectionStart||next.barrier||next.instrumental||here?.instrumental)return null;
  // A held chord need not be reprinted on a new line. A later
  // chord on the new row does not rule out a held pickup.
  if(!here.chords.slice(this.offset).every(c=>c===this.current))return null;
  if(next.chords.length&&next.chords[0]!==this.current&&next.changeAtStart!==false)return null;
  return this.row+1;
 }
 ahead(lines,row,offset,previous,limit){
  const out=[];
  for(let i=row;i<lines.length&&i<=row+4;i++){
   if(i>row&&lines[i].barrier)break;
   for(let j=i===row?offset+1:0;j<lines[i].chords.length;j++){
    const id=lines[i].chords[j];
    if(id===null)return out;
    if(id===previous)continue;
    out.push({id,row:i,offset:j});previous=id;
    if(out.length>=limit)return out;
   }
  }
  return out;
 }
 overtakeReady(time){
  if(this.lockTime===null||this.intervals.length<3)return true;
  const median=[...this.intervals].sort((a,b)=>a-b)[Math.floor(this.intervals.length/2)];
  return time-this.lockTime>=Math.min(.85,Math.max(.15,median*.52));
 }
 lock(at,time=null){
  if(Number.isFinite(time)){
   const interval=this.lockTime===null?null:time-this.lockTime;
   if(interval!==null&&interval>=.12&&interval<=3.5){
    this.intervals.push(interval);if(this.intervals.length>7)this.intervals.shift();
   }else if(interval!==null&&interval>3.5)this.intervals=[];
   this.lockTime=time;
  }
  const moved=this.row!==at.row;
  this.row=at.row;this.offset=at.offset;this.current=at.id;this.synchronized=true;this.pending=null;
  return moved?at.row:null;
 }
 hear(chord,lines,time=0,confirmedChange=false,independentSkip=true){
  if(chord==null||chord===this.last||!lines[this.row])return null;
  this.last=chord;
  if(chord===this.current){
   this.pending=null;this.synchronized=true;return null;
  }
  if(this.offset<0){
   const line=lines[this.row],start=line.chords.length?line.chords[0]:(!line.barrier?lines[this.row-1]?.chords.at(-1):null);
   if(chord===start)return this.lock({id:chord,row:this.row,offset:line.chords.length?0:-1},time);
  }
  const next=this.ahead(lines,this.row,this.offset,this.current,3);
  if(next[0]?.id===chord&&(this.synchronized||confirmedChange&&this.offset>=0))return this.lock(next[0],time);
  // Opening/tapping a song mid-line need not wait for its first chord to recur.
  if(this.offset<0&&confirmedChange){
   const here=next.filter(at=>at.row===this.row&&at.id===chord);
   if(here.length===1)return this.lock(here[0],time);
  }
  if(this.pending&&time-this.pending.time<=2.4){
   const fits=this.pending.matches.map(at=>this.ahead(lines,at.row,at.offset,at.id,1)[0]).filter(at=>at?.id===chord);
   if(fits.length===1)return this.lock(fits[0],time);
  }
  // Recover at most two skipped markers. Two distinct matching chords
  // are required; never jump across headings or unknown chord symbols.
  const matches=next.filter(at=>at.id===chord&&(this.offset>=0||at.row===this.row));
  // A confident acoustic change can recover one missed marker nearby.
  // Never infer a change from waiting, or jump beyond the next line.
  if(confirmedChange&&independentSkip&&this.overtakeReady(time)&&this.offset>=0&&matches.length===1&&next.indexOf(matches[0])<=1&&matches[0].row<=this.row+1)
   return this.lock(matches[0],time);
  this.pending=matches.length?{time,matches}:null;
  this.synchronized=false;
  return null;
 }
}

// Czech vowel groups approximate relative lyric length; four chord changes
// in a short line still take time. Learn only from actual adjacent anchors.
export function rowUnits(line){
 const vowels=(String(line?.raw??'').toLowerCase().match(/ou|au|eu|[aeiouyáéěíóúůý]/gu)??[]).length;
 return Math.max(2,vowels,2*(line?.chords??[]).filter((id,i,a)=>id!=null&&id!==a[i-1]).length);
}
export class RowTempo {
 reset(){this.seconds=null;this.count=0;this.anchor=null;this.guessed=false;this.recovery=null;}
 confirm(index,time,lines,{trustedInterval=true}={}){
  const last=this.anchor;
  const previous=last&&lines[last.index];
  if(last&&index===last.index&&!this.recovery?.moving)return;
  if(trustedInterval&&last&&index===last.index+1&&!lines[index]?.barrier&&!previous?.instrumental){
   const rate=(time-last.time)/rowUnits(previous);
   if(rate>=.095&&rate<=.8){
    this.seconds=this.seconds==null?rate:this.seconds+.27*(Math.max(this.seconds*.6,Math.min(this.seconds*1.6,rate))-this.seconds);
    this.count++;
   }
  }
  this.anchor={index,time};this.guessed=false;this.recovery=null;
 }
 // This clock integrates only continuing, music-like audio. A pause does
 // not add time, and an estimate must never train the learned tempo.
 recover(now,lines,shown,playing,hint=null){
  const learned=this.count>0&&this.seconds!=null;
  const bpm=asBpm(hint),beat=bpm===null?null:60/bpm;
  if((!learned&&beat===null)||!this.anchor||!shown||now<this.anchor.time)return null;
  const c=this.recovery??={at:now,active:false,pos:shown.index,age:0,elapsed:0,moving:false};
  const dt=playing&&c.active?Math.max(0,Math.min(.2,now-c.at)):0;
  c.at=now;c.active=playing;c.age+=dt;
  if(c.pos!==shown.index){c.pos=shown.index;c.elapsed=0;}
  c.elapsed+=dt;
  // Continuing audio alone cannot tell which lyric is being sung. Limit
  // the lead so the last confirmed row stays in the visible context.
  if(!playing||!lines[shown.index+1]||shown.index>=this.anchor.index+(learned?2:1))return null;
  // Reference beats are only a rough prior for a single preview after an
  // actual anchor. Measured pace overrides them as soon as it is available.
  const unit=learned?this.seconds:beat*.42;
  const lineTime=index=>Math.max(.7,Math.min(14,unit*rowUnits(lines[index])));
  const threshold=Math.max(learned?2.4:Math.max(1.7,beat*2.7),1.58*lineTime(this.anchor.index));
  if(!c.moving&&c.age<threshold)return null;
  // A fast section preview may have already moved the visible row.
  if((shown.estimated||c.moving)&&c.elapsed<lineTime(shown.index))return null;
  c.moving=true;c.pos=shown.index+1;c.elapsed=0;
  return c.pos;
 }
 overdue(now,line,confirmedAt){
  const duration=rowUnits(line)*(this.seconds??.31);
  return now-confirmedAt>=Math.max(1.35,duration*1.35);
 }
 sectionWindow(now,line,confirmedAt){
  const duration=rowUnits(line)*(this.seconds??.30);
  return now-confirmedAt>=Math.max(.7,duration*.72);
 }
 predict(now,lines,{searching=false,music=false,sharedSection=null}={}){
  if(this.count<2||!this.anchor||this.guessed||!music)return null;
  const {index,time}=this.anchor,row=lines[index],next=lines[index+1];
  if(!next||row.instrumental||next.instrumental||next.barrier)return null;
  const atSharedBreak=sharedSection===index+1;
  if(!searching&&!atSharedBreak)return null;
  if(now-time<Math.max(1.05,this.seconds*rowUnits(row)*(atSharedBreak?1.08:1.3)))return null;
  this.guessed=true;
  return index+1;
 }
}

// A local audio activity check separate from chord and word recognition.
// Require repeated pitched samples and changing pitch/level, rather than
// counting a fan, steady hum, speech-free clicks, or a pause as a beat.
export class MusicActivity {
 reset(){this.level=0;this.pitch=0;this.lastTone=-Infinity;this.lastMotion=-Infinity;this.count=0;this.signal=false;}
 constructor(){this.sample=new Float32Array(224);this.reset();}
 push(ring,end){
  const at=end/RATE;
  if(end<this.sample.length*4)return false;
  const x=this.sample;let mean=0,energy=0;
  for(let i=0;i<x.length;i++){x[i]=ring[(end-4*(x.length-i))%ring.length];mean+=x[i];}
  mean/=x.length;
  for(let i=0;i<x.length;i++){x[i]-=mean;energy+=x[i]*x[i];}
  const rms=Math.sqrt(energy/x.length);
  if(rms>.0028){
   let best=0,pitch=0;
   for(let lag=8;lag<=86;lag++){
    let ab=0,aa=0,bb=0;
    for(let i=86;i<x.length;i+=2){const a=x[i],b=x[i-lag];ab+=a*b;aa+=a*a;bb+=b*b;}
    const r=ab/Math.sqrt(aa*bb+1e-14);
    if(r>best+.035){best=r;pitch=lag;}
   }
   if(best>.69){
    if(at-this.lastTone>.42)this.count=0;
    this.count++;
    const loudness=this.level?Math.abs(Math.log(rms/this.level)):0;
    // Ignore octave-equivalent lag changes (common with steady guitar tones).
    const pitchChange=this.pitch?Math.abs(Math.log2(pitch/this.pitch)):0;
    const different=pitchChange>.10&&Math.abs(pitchChange-Math.round(pitchChange))>.12;
    if(at-this.lastTone>.18||loudness>.30||different)this.lastMotion=at;
    this.lastTone=at;this.pitch=pitch;this.level=rms;
   }
  }
  this.signal=rms>.0028&&this.count>=2&&at-this.lastTone<.26&&at-this.lastMotion<2.1;
  return this.signal;
 }
}

export function voiceCanSupport(mark,shown,time,synced,lastHarmony,late=false,section=false){
 if(!mark||mark.index<=(shown?.index??-1)||mark.time<(shown?.time??-Infinity)-.24||time-mark.time>3.5)return false;
 if(mark.fragment&&!late&&!section)return false;
 if(section)return true;
 if(mark.strong&&mark.time-(shown?.time??-Infinity)>=.35)return true;
 return !synced||time-lastHarmony>1.3;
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
// A compact trailing window is consulted only after several fast, confident
// changes, and only for the current or next written chord.
const rapidSize=2304;
const rapidOffset=(size-rapidSize)/2;
const rapidWindow=Float32Array.from({length:rapidSize},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(rapidSize-1)));
// A nearby written harmony can be recognized by two independent low
// notes. A single string (including its harmonics) is not sufficient.
function lowFundamentals(power){
 let loud=0;
 for(let i=11;i<132;i++)loud=Math.max(loud,power[i]);
 const peaks=[],notes=new Float32Array(12);
 let total=0;
 for(let i=11;i<132;i++){
  const p=power[i];if(p<loud*.025||p<=power[i-1]||p<power[i+1])continue;
  const lo=Math.log(power[i-1]+1e-12),mid=Math.log(p+1e-12),hi=Math.log(power[i+1]+1e-12);
  const hz=(i+.5*(lo-hi)/Math.min(-1e-7,lo-2*mid+hi))*RATE/size;
  const strength=Math.sqrt(p);
  const overtone=peaks.some(q=>q.strength>=strength*.3&&[2,3,4,5].some(n=>Math.abs(hz-q.hz*n)<4.4));
  peaks.push({hz,strength});
  if(overtone)continue;
  const midi=69+12*Math.log2(hz/440),near=Math.round(midi);
  if(Math.abs(midi-near)>.38)continue;
  notes[(near+120)%12]+=strength;total+=strength;
 }
 return {notes,total};
}
export function localHarmony(sequence,lines){
 const here=lines[sequence.row];
 if(!here)return null;
 const matches=sequence.ahead(lines,sequence.row,sequence.offset,sequence.current,2)
  .filter(mark=>mark.row<=(sequence.offset<0?sequence.row:sequence.row+1));
 return matches.length?{current:sequence.current,targets:matches.slice(0,sequence.offset<0?2:1).map(mark=>mark.id),
  alternate:sequence.offset<0?null:matches[1]?.id??null}:null;
}
export class ChordDetector {
 constructor(templates=GUITAR_TEMPLATES){
  this.buffers={real:new Float32Array(size),imag:new Float32Array(size),power:new Float32Array(400)};
  this.rapidSample=new Float32Array(size);this.templates=templates;this.reset();
 }
 reset(){this.stable=null;this.since=null;this.vote=null;this.votes=0;this.required=2;this.last=null;this.confident=false;this.voteConfidence=0;this.reliable=false;this.profile=null;this.reference=null;this.rapidCount=0;this.lastChange=null;this.lastInterval=null;}
 features(input){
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
  const profile=Array.from(notes,x=>Math.sqrt(x/sum)).concat(Array.from(bass,x=>Math.sqrt(x/(bassSum||1))));
  return {notes,bass,sum,bassSum,profile};
 }
 classify(input){
  this.confident=false;this.profile=null;
  const features=this.features(input);if(!features)return null;
  this.profile=features.bassSum>0?features.profile:null;
  const {notes,bass,sum,bassSum,profile}=features;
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
  if(best>=0&&score-runner>=.076){this.confident=score>=.78&&score-runner>=.115;return best;}
  // Reference spectra from real acoustic guitar recordings only break
  // near-ties; we still require independent evidence of a major/minor triad.
  let match=null,similarity=0,other=0;
  const byChord=new Map();
  for(const [id,reference] of this.templates){
   const root=id%12,third=(root+(id<12?4:3))%12,fifth=(root+7)%12;
   const r=notes[root]/sum,t=notes[third]/sum,f=notes[fifth]/sum;
   if(r<.09||t<.08||f<.07||r+t+f<.64)continue;
   const resemblance=reference.reduce((v,x,i)=>v+x*profile[i]*(i<12?.79:.21),0);
   byChord.set(id,Math.max(resemblance,byChord.get(id)??0));
  }
  for(const [id,value] of byChord){
   if(value>similarity){other=similarity;similarity=value;match=id;}
   else other=Math.max(other,value);
  }
  return similarity>=.91&&similarity-other>=.04?match:null;
 }
 shortInput(input){
  const short=this.rapidSample;
  for(let i=0;i<rapidSize;i++)short[rapidOffset+i]=input[size-rapidSize+i]*rapidWindow[i];
  return short;
 }
 guidedHarmony(input,guide){
  const f=this.features(input);if(!f?.bassSum)return null;
  const low=lowFundamentals(this.buffers.power);if(!low.total)return null;
  const candidates=[];
  for(const id of new Set([guide.current,...guide.targets])){
   if(id==null)continue;
   const root=id%12,third=(root+(id<12?4:3))%12,fifth=(root+7)%12;
   const opposite=(root+(id<12?3:4))%12;
   // Same-root major/minor changes still need the exact note, not a dyad.
   if(id!==guide.current&&root===guide.current%12&&guide.current!==null&&low.notes[third]/low.total<.17)continue;
   const r=low.notes[root]/low.total,other=Math.max(low.notes[third],low.notes[fifth])/low.total;
   const full=(f.notes[root]+f.notes[third]+f.notes[fifth])/f.sum;
   if(r<.15||other<.13||r+other<.47||full<.60||f.notes[opposite]/f.sum>.17)continue;
   if(guide.current!==null&&id!==guide.current){
    const was=guide.current%12,t=(was+(guide.current<12?4:3))%12,fifthBefore=(was+7)%12;
    const previous=(f.notes[was]+f.notes[t]+f.notes[fifthBefore])/f.sum;
    if(full-previous<.12)continue;
   }
   candidates.push({id,score:r*.55+other*.25+full*.20});
  }
  candidates.sort((a,b)=>b.score-a.score);
  const best=candidates[0];
  return best&&(!candidates[1]||best.score-candidates[1].score>=.09)?{id:best.id,profile:f.profile}:null;
 }
 supportsSkip(input,guide,chord){
  // A full-spectrum label on its own can be a sung note over the held chord.
  // Forward-skipping an expected marker needs independent low notes.
  if(!guide||chord!==guide.alternate||guide.targets.includes(chord))return true;
  return this.guidedHarmony(input,{current:guide.current,targets:[chord]})?.id===chord;
 }
 canUseRapid(bpm=null){
  return this.rapidCount>=3||this.rapidCount>=1&&hintFitsChordInterval(bpm,this.lastInterval);
 }
 push(input,time,expected=null,bpm=null,guide=null){
  let next=null,short=null;
  if(expected!==null&&this.stable!==null&&this.canUseRapid(bpm)&&time-this.since<.43&&input.length===size){
   const recent=this.classify(short=this.shortInput(input));
   if(this.confident&&(recent===expected||recent===this.stable))next=recent;
  }
  if(next===null)next=this.classify(input);
  if(guide&&input.length===size&&(!this.confident||!guide.targets.includes(next))){
   const guided=this.guidedHarmony(short??this.shortInput(input),guide);
   if(guided){next=guided.id;this.confident=true;this.profile=guided.profile;}
  }
  if(next==null){
   this.vote=null;this.votes=0;
   if(this.last!==null&&time-this.last>1.45){this.stable=null;this.since=null;this.reference=null;this.reliable=false;}
   return null;
  }
  this.last=time;
  if(next===this.stable&&this.confident&&this.profile)this.reference=this.profile;
  if(next!==this.vote){
   this.vote=next;this.votes=1;this.voteConfidence=Number(this.confident);
   // At the 64 ms hop, fast changes need two windows. After a
   // held chord, a brief change of voicing or a sung note is not enough.
   // Observe chord duration, not row length (one row can contain several).
   this.required=this.since!==null&&time-this.since>=.52?3:2;
   return null;
  }
  this.voteConfidence+=Number(this.confident);
  ++this.votes;
  // A strong, audible change in the notes as well as the bass can
  // shorten the wait after a held chord; a name alone never does.
  let fast=false;
  if(this.voteConfidence>=2&&this.profile&&this.reference){
   let notes=0,bass=0;
   for(let i=0;i<12;i++){
    notes+=this.profile[i]*this.reference[i];
    bass+=this.profile[i+12]*this.reference[i+12];
   }
   fast=notes<.82&&(bass<.83||notes<.73);
  }
  if((this.votes<this.required&&!fast)||next===this.stable)return null;
  const from=this.stable;
  this.stable=next;this.since=time;this.reference=this.profile;this.reliable=this.voteConfidence>=2;
  if(this.reliable){
   const interval=this.lastChange===null?Infinity:time-this.lastChange;
   this.rapidCount=interval>=.10&&interval<=.39?Math.min(3,this.rapidCount+1):0;
   this.lastChange=time;this.lastInterval=interval;
  }else{this.rapidCount=0;this.lastChange=null;this.lastInterval=null;}
  return from!==null?{from,to:next,time,confirmed:this.reliable}:null;
 }
}
