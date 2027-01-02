import {chordId} from './sing-guitar.js';
// Physical capo changes sounding pitch, not the written fingering or chart.
export const normalizeCapo=value=>Math.min(12,Math.max(0,Number.isFinite(Number(value))?Math.trunc(Number(value)):0));
export const capoKey=id=>'zpj_song_'+String(id??'unknown')+'_capo';
export function readCapo(id,storage=globalThis.localStorage){
 try{return normalizeCapo(storage?.getItem(capoKey(id))??0)}catch{return 0}
}
export function saveCapo(id,value,storage=globalThis.localStorage){
 const capo=normalizeCapo(value);
 try{storage?.setItem(capoKey(id),String(capo))}catch{}
 return capo;
}
export function soundingChordId(symbol,capo=0){
 const id=chordId(symbol);
 if(id===null)return null;
 return (id%12+normalizeCapo(capo))%12+(id>=12?12:0);
}
