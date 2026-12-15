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
