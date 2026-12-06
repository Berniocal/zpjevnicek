export function normalizeCues(items,rowCount=Infinity){
 if(!Array.isArray(items))return [];
 const good=[];
 for(const a of items){
  if(!Array.isArray(a))continue;
  const [t,row,chord]=a;
  if(!Number.isFinite(t)||t<0||!Number.isInteger(row)||row<0||row>=rowCount)continue;
  good.push(Number.isInteger(chord)&&chord>=0?[t,row,chord]:[t,row]);
 }
 return good.sort((a,b)=>a[0]-b[0]).filter((a,i,all)=>i===0||a[0]>all[i-1][0]);
}
export function cueAt(cues,seconds){
 let l=0,r=cues.length;
 while(l<r){const m=(l+r)>>>1;if(cues[m][0]<=seconds)l=m+1;else r=m;}
 return cues[l-1]??null;
}
export function matchingDuration(duration,reference){
 return Number.isFinite(duration)&&duration>0&&Number.isFinite(reference)&&reference>0
   &&Math.abs(duration-reference)<=Math.max(3,reference*.018);
}
let api;
function youtubeAPI(w,d){
 if(w.YT?.Player)return Promise.resolve(w.YT);
 if(api)return api;
 api=new Promise((resolve,reject)=>{
  const previous=w.onYouTubeIframeAPIReady;
  const fail=()=>{w.clearTimeout(timer);api=undefined;reject(new Error('YouTube API unavailable'));};
  const timer=w.setTimeout(fail,11000);
  w.onYouTubeIframeAPIReady=()=>{w.clearTimeout(timer);previous?.();resolve(w.YT);};
  const script=d.createElement('script');
  script.src='https://www.youtube.com/iframe_api';
  script.async=true;
  script.addEventListener('error',fail,{once:true});
  d.head.append(script);
 });
 return api;
}
export function observePlayer(frame,{win,doc,video,onTick,onError}){
 let player=null,timer=null,closed=false,ready=false;
 const tick=()=>{
  if(!ready||closed||doc.hidden)return;
  try {
   // Ignore a different recommendation if the viewer follows one from YouTube.
   const url=new URL(player.getVideoUrl()), playing=url.searchParams.get('v');
   if(playing&&playing!==video){onTick(null);return;}
   const duration=player.getDuration(),seconds=player.getCurrentTime();
   const state=player.getPlayerState();
   const rate=typeof player.getPlaybackRate==="function"?player.getPlaybackRate():1;
   if(Number.isFinite(seconds))onTick({seconds,duration,state,rate});
  }catch{}
 };
 youtubeAPI(win,doc).then(YT=>{
  if(closed)return;
  player=new YT.Player(frame,{events:{
   onReady:()=>{if(closed)return;ready=true;tick();timer=win.setInterval(tick,180);},
   onStateChange:tick,
   onError:()=>{onTick(null);onError?.();}
  }});
 }).catch(()=>{if(!closed)onError?.();});
 return ()=>{
  closed=true;if(timer!==null)win.clearInterval(timer);
  try{player?.stopVideo();}catch{}
  try{player?.destroy();}catch{}player=null;
 };
}
