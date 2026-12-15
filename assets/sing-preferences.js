// Device settings, not microphone permission or an open audio stream.
export const SING_PREF_KEY='zpj-auto-follow-preferences-v1';
function clean(value){
 const enabled=value?.enabled===true;
 return {enabled,microphone:enabled&&value?.microphone===true,highlight:value?.highlight!==false,mode:value?.mode==='timed'?'timed':'listen'};
}
function storageOptions(){
 const options=[];
 try{options.push(globalThis.localStorage);}catch{}
 try{options.push(globalThis.sessionStorage);}catch{}
 return options.filter(Boolean);
}
let current=clean(null);
export function readSingPreferences(){
 let available=false,newest=null;
 for(const store of storageOptions()){
  try{
   const item=store.getItem(SING_PREF_KEY);available=true;
   if(item!==null){
    const value=JSON.parse(item);
    if(value&&(!newest||(value.updatedAt??0)>(newest.updatedAt??0)))newest=value;
   }
  }catch{}
 }
 if(available)current=clean(newest);
 return {...current};
}
export function saveSingPreferences(value){
 current=clean(value);
 for(const store of storageOptions()){
  try{store.setItem(SING_PREF_KEY,JSON.stringify({...current,updatedAt:Date.now()}));break;}catch{}
 }
 return {...current};
}
