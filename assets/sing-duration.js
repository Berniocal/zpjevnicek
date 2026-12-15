// Display pace, never beats per minute or word-level synchronization.
export const validDuration=value=>typeof value==='number'&&Number.isFinite(value)&&value>=20&&value<=1800?value:null;
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
export function positionAt(time,duration,length){
 return validDuration(duration)&&length>=2?clamp(time/duration,0,1)*length:0;
}
const durationKey=id=>'zpj-video-seconds:'+id;
export function readVideoDuration(id,storage){
 try{return id?validDuration(Number(storage.getItem(durationKey(id)))):null;}catch{return null;}
}
export function saveVideoDuration(id,value,storage){
 const seconds=validDuration(value);
 if(seconds!==null&&id)try{storage.setItem(durationKey(id),String(seconds));}catch{}
 return seconds;
}
export function mappedVideoDuration(recordings,song,id){
 const record=Object.hasOwn(recordings??{},song)?recordings[song]:null;
 return id&&record?.video===id?validDuration(record.duration):null;
}
export class DurationRecovery {
 reset(){this.clock=null;}
 step(now,confirmed,shown,length,duration,sound){
  if(!validDuration(duration)||length<2||!confirmed||!shown)return null;
  let c=this.clock;
  if(!c||c.confirmed!==confirmed||now<c.at){
   this.clock={confirmed,at:now,active:false,heard:0,position:shown.index};
   return null;
  }
  const elapsed=sound&&c.active?clamp(now-c.at,0,.2):0;
  c.active=sound;c.at=now;
  if(!sound)return null;
  const secondsPerRow=duration/length;
  const threshold=clamp(1.6*secondsPerRow,3,12);
  const old=c.heard;c.heard+=elapsed;
  c.position=clamp(Math.max(c.position,shown.index)+(Math.max(0,c.heard-threshold)-Math.max(0,old-threshold))/secondsPerRow,0,length-1);
  return c.heard>threshold?c.position:null;
 }
}

// Some embedded/mobile players report the position before reporting a
// dependable PLAYING flag. Two consecutive small advances are playback,
// while a single large jump or one scrub is not.
export class VideoProgress {
 sample(time,state,now,rate=1){
  const before=this.last;
  if(state===2&&before?.state!==2)this.steps=0;
  const delta=time-(before?.time??time);
  const elapsed=(now-(before?.now??now))/1000;
  if(delta>.025&&delta<=Math.max(.35,elapsed*Math.max(rate,1)*2+.14))this.steps=(this.steps??0)+1;
  else if(delta<-.025||delta>.025||now-(this.changedAt??now)>500)this.steps=0;
  if(Math.abs(delta)>.025||!before)this.changedAt=now;
  this.last={time,now,state};
  this.moving=now-this.changedAt<=600&&this.steps>=2;
  return state!==0&&(state===1||this.moving);
 }
}

// These are recording-specific estimates from existing timed lyric onsets,
// not audio detection or a reusable timing for every arrangement.
export function vocalProfile(catalogue,song,video,duration){
 const r=Object.hasOwn(catalogue??{},song)?catalogue[song]:null;
 if(!r||!video||r.video!==video||!validDuration(duration)||!validDuration(r.duration)||Math.abs(duration-r.duration)>2.5)return null;
 if(!Array.isArray(r.singing)||!r.singing.length)return null;
 let last=0;
 for(const span of r.singing){
  if(!Array.isArray(span)||span.length!==2)return null;
  const [start,end]=span;
  if(!Number.isFinite(start)||!Number.isFinite(end)||start<last||end<=start||end>duration+.1)return null;
  last=end;
 }
 return r.singing;
}
export function vocalPosition(time,duration,length,profile){
 if(!profile)return positionAt(time,duration,length);
 let total=0,passed=0;
 for(const [a,b] of profile){
  total+=b-a;passed+=clamp(time-a,0,b-a);
 }
 return total>0?length*clamp(passed/total,0,1):positionAt(time,duration,length);
}
export function timeFromVocalPosition(position,duration,length,profile){
 if(!profile)return duration*position/length;
 if(position<=0)return 0; // A fresh run includes the unscrolled introduction.
 if(position>=length)return profile.at(-1)[1];
 let elapsed=position/length*profile.reduce((n,[a,b])=>n+b-a,0);
 for(const [a,b] of profile){
  if(elapsed<=b-a+.00001)return Math.min(b,a+elapsed);
  elapsed-=b-a;
 }
 return profile.at(-1)[1];
}
export function dockClearance(scroll,maximum,lineBottom,safeBottom){
 return clamp(scroll+Math.max(0,lineBottom-safeBottom),0,maximum);
}
