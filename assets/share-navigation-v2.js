import {sharePath,receivedView,receivedLyric} from './sing-share-v3.js';

// A room's current value is a snapshot, not an instruction on every delivery.
// Remember the last *action* in this tab across the list and different songs.
export function createShareNavigation(storage){
 const key=code=>'zpj-share-nav-v1-'+code;
 const memory=new Map();
 function read(code){
  try{return JSON.parse(storage.getItem(key(code))||'null');}catch{return memory.get(code)??null;}
 }
 function save(code,value){
  memory.set(code,value);
  try{storage.setItem(key(code),JSON.stringify(value));}catch{}
 }
 return {
  clear(code){memory.delete(code);try{storage.removeItem(key(code));}catch{}},
  receive(current,{code,host,base,following,approved,now=Date.now()}){
   if(!approved||!host||!current?.path)return null;
   const want=sharePath(current.path,base,code);
   if(!want)return null;
   const song=new URL(want,base).searchParams.get('id');
   const ts=Number.isFinite(current.ts)&&current.ts>0?current.ts:0;
   const previous=read(code);
   const sameHost=previous?.host===host;
   if(sameHost&&ts&&previous.ts&&ts<previous.ts)return null;
   const sameNav=sameHost&&previous.path===want&&(!ts||ts===previous.ts);
   const ctx={approved:true,following:true,host,song,now};
   const view=current.viewEnabled===false?null:receivedView(current,ctx);
   const lyric=view||current.viewEnabled===false?null:receivedLyric(current,ctx);
   // A delayed cached event in an otherwise unchanged song cannot move us
   // backwards after a newer action or heartbeat has already been consumed.
   if(sameNav&&((view&&current.view.at<(previous.viewAt??0))||
      (lyric&&current.lyric.at<(previous.lyricAt??0))))return null;
   // Ignore marker timestamps: periodic heartbeats renew freshness but are
   // not genuine scroll actions. New hosts also provide a stable action ID.
   const action=typeof current.viewAction==='string'&&/^[\w-]{1,100}$/.test(current.viewAction)?current.viewAction:'';
   const nextView=view?JSON.stringify([action,view]):null;
   const nextLyric=lyric?JSON.stringify(lyric):null;
   const changedView=!!nextView&&nextView!==previous?.view;
   const changedLyric=!!nextLyric&&nextLyric!==previous?.lyric;
   save(code,{host,path:want,ts:ts||(sameHost?previous.ts:0),
    view:nextView??(sameNav?previous.view:null),lyric:nextLyric??(sameNav?previous.lyric:null),
    viewAt:view?current.view.at:(sameNav?previous.viewAt:0),lyricAt:lyric?current.lyric.at:(sameNav?previous.lyricAt:0)});
   return {want,song,action:!sameNav||(following&&(changedView||changedLyric))};
  }
 };
}

// On the list, only observe an already-approved session. Never create a
// room or publish a song from the list; ordinary browsing stays independent.
export function watchListShare({db,ref,onValue,off,storage,sessionStorage,base,navigate,now=Date.now}){
 let session,cid;
 try{session=JSON.parse(storage.getItem('zpjevnicek_share_session_v1')||'null');cid=storage.getItem('zpjevnicek_share_clientId_v1');}catch{return ()=>{};}
 const code=session?.code;
 if(!/^\d{5}$/.test(code||'')||!cid)return ()=>{};
 const tracker=createShareNavigation(sessionStorage);
 const room='rooms/'+code;
 const hostRef=ref(db,room+'/hostId'),memberRef=ref(db,room+'/members/'+cid);
 const currentRef=ref(db,room+'/current'),clockRef=ref(db,'.info/serverTimeOffset');
 let host=null,member=null,current=null,offset=0,subscribed=false,stopped=false,departing=false;
 const active=()=>!stopped&&!!host&&host!==cid&&member?.status==='active'&&member?.role!=='host';
 function process(){
  if(!active()||departing||!current)return;
  let following=false;
  try{following=sessionStorage.getItem('zpj-share-lyrics-client-'+code)==='1';}catch{}
  const decision=tracker.receive(current,{code,host,base,following,approved:true,now:now()+offset});
  if(decision?.action&&decision.song){departing=true;navigate(decision.want);}
 }
 const currentCb=snap=>{current=snap.val();process();};
 const clockCb=snap=>{const value=snap.val();if(typeof value==='number'&&Number.isFinite(value)&&Number.isSafeInteger(Math.round(now()+value))){offset=value;process();}};
 function sync(){
  if(active()&&!subscribed){subscribed=true;onValue(clockRef,clockCb);onValue(currentRef,currentCb);}
  else if(!active()&&subscribed){subscribed=false;off(clockRef,'value',clockCb);off(currentRef,'value',currentCb);current=null;offset=0;}
 }
 const hostCb=snap=>{host=snap.val();sync();};
 const memberCb=snap=>{member=snap.val();sync();};
 onValue(hostRef,hostCb);onValue(memberRef,memberCb);
 return ()=>{stopped=true;sync();off(hostRef,'value',hostCb);off(memberRef,'value',memberCb);};
}
