const KEY='zpj-song-bpm:';
export function asBpm(value){
 if(value==null||String(value).trim()==='')return null;
 const n=Number(value);
 return Number.isFinite(n)&&n>=40&&n<=250?Math.round(n):null;
}
export function songTempoKey(id){
 return String(id??'').trim().replace(/^\/?songs\//,'').replace(/\.pro$/i,'');
}
export function readOwnBpm(id,storage){
 const key=songTempoKey(id);
 if(!key)return null;
 try{return asBpm((storage??globalThis.localStorage)?.getItem(KEY+key));}catch{return null;}
}
export function saveOwnBpm(id,value,storage){
 const key=songTempoKey(id),bpm=asBpm(value);
 if(key)try{
  const area=storage??globalThis.localStorage;
  if(bpm===null)area?.removeItem(KEY+key);
  else area?.setItem(KEY+key,String(bpm));
 }catch{}
 return bpm;
}
export function tapBpm(stamps){
 if(stamps.length<4)return null;
 const period=stamps.slice(1).map((t,i)=>t-stamps[i]).sort((a,b)=>a-b);
 const middle=period[Math.floor(period.length/2)];
 if(!period.every(x=>Math.abs(x-middle)<=middle*.24))return null;
 return asBpm(60000/middle);
}
// A recording's BPM never means one chord per beat. Let a nearby written
// change use the short window a little earlier only after the microphone
// hears a real quick interval consistent with a beat subdivision.
export function hintFitsChordInterval(bpm,interval){
 const value=asBpm(bpm);if(value===null)return false;
 const beat=60/value;
 if(!Number.isFinite(interval)||interval<.105||interval>.37)return false;
 return [.25,.5,1].some(part=>Math.abs(interval-beat*part)<=beat*part*.24);
}
export function tempoRecord(data,id){
 const card=Object.hasOwn(data?.songs??{},songTempoKey(id))?data.songs[songTempoKey(id)]:null;
 if(!card||asBpm(card.bpm)===null||typeof card.recording!=='string')return null;
 try{if(new URL(card.url).protocol!=='https:')return null;}catch{return null;}
 return {...card,bpm:asBpm(card.bpm)};
}
