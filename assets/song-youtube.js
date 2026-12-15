import {saveVideoDuration,readVideoDuration,validDuration,VideoProgress} from './sing-duration.js';
const idPattern=/^[A-Za-z0-9_-]{11}$/;
export function videoId(value){
 const input=typeof value==='string'?value.trim():'';
 if(idPattern.test(input))return input;
 let url;try{url=new URL(input);}catch{return '';}
 if(url.protocol!=='https:'||url.port||url.username||url.password)return '';
 let candidate='';
 if(url.hostname==='youtu.be')candidate=url.pathname.slice(1);
 else if(['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com','www.youtube-nocookie.com'].includes(url.hostname)){
  candidate=url.pathname==='/watch'?url.searchParams.get('v'):url.pathname.match(/^\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{11})$/)?.[1];
 }
 return idPattern.test(candidate??'')?candidate:'';
}
export const searchURL=(author,title)=>'https://www.youtube.com/results?search_query='+encodeURIComponent([author,title].filter(Boolean).join(' '));
// Initialize the official API only when the user explicitly opens a video.
let apiPromise;
function youtubeAPI(doc,win){
 if(win.YT?.Player)return Promise.resolve(win.YT);
 if(apiPromise)return apiPromise;
 apiPromise=new Promise((resolve,reject)=>{
  const prior=win.onYouTubeIframeAPIReady;
  const script=doc.createElement('script');
  let done=false;
  const finish=api=>{
   if(done)return;
   done=true;win.clearTimeout(timeout);
   if(win.onYouTubeIframeAPIReady===ready)win.onYouTubeIframeAPIReady=prior;
   if(api)resolve(api);
   else{script.remove();reject(new Error('YouTube API unavailable'));}
  };
  const ready=()=>{try{prior?.();}finally{finish(win.YT?.Player?win.YT:null);}};
  const timeout=win.setTimeout(()=>finish(null),8000);
  win.onYouTubeIframeAPIReady=ready;
  script.src='https://www.youtube.com/iframe_api';script.async=true;
  script.onerror=()=>finish(null);
  doc.head.appendChild(script);
 }).catch(e=>{apiPromise=null;throw e;});
 return apiPromise;
}
export function bindSongVideo(doc,win){
 const by=id=>doc.getElementById(id);
 const toggle=by('song-video-toggle'),dock=by('song-video-dock');
 if(!toggle||!dock)return;
 const frameBox=by('song-video-frame'),watch=by('song-video-watch'),search=by('song-video-search');
 const status=by('song-video-status'),form=by('song-video-form'),input=by('song-video-input'),tuner=by('tuner-open');
 const currentId=new URL(win.location.href).searchParams.get('id')||'';
 const key='zpj-youtube-video:'+currentId;
 const author=()=>by('meta').textContent.trim();
 const title=()=>by('title').textContent.replace(/^[^·]*·\s*/,'').trim();
 let frame=null,player=null,timer=null,active=false,ticket=0,selected='',lookup,videoMode=false;
 const emitMode=value=>{
  if(videoMode===value)return;
  videoMode=value;
  if(tuner)tuner.disabled=value;
  // The live microphone must be off while the YouTube iframe is on screen.
  win.dispatchEvent(new CustomEvent('zpj-video-mode',{detail:value}));
 };
 const halt=()=>{
  frame=null;
  if(timer!==null){win.clearInterval(timer);timer=null;}
  const old=player;player=null;try{old?.destroy();}catch{}
  frameBox.replaceChildren();
  dock.classList.remove('video-has-frame');
  emitMode(false);
 };
 const sync=()=>{
  const ready=!doc.hidden&&active&&!dock.hidden;
  if(ready&&frame&&(frame.clientWidth<200||frame.clientHeight<200||win.innerHeight<380)){
   halt();
   status.textContent='Na téhle velikosti obrazovky použij Otevřít na YouTube.';
   status.hidden=false;
  }
  doc.body.classList.toggle('song-video-visible',ready);
  doc.documentElement.style.setProperty('--song-video-height',ready?Math.ceil(dock.getBoundingClientRect().height)+'px':'0px');
 };
 if(win.ResizeObserver)new win.ResizeObserver(sync).observe(dock);
 win.addEventListener('resize',sync);
 function hide({focus=false}={}){
  active=false;++ticket;
  halt();dock.hidden=true;toggle.setAttribute('aria-expanded','false');
  sync();
  if(focus&&!doc.body.classList.contains('chrome-hidden'))toggle.focus();
 }
 function display(value){
  halt();selected=value;
  watch.hidden=!value;
  watch.href=value?'https://www.youtube.com/watch?v='+value:search.href;
  status.hidden=false;
  if(!value){status.textContent='Pro tuhle píseň zatím není vybraná nahrávka.';sync();return;}
  if(win.navigator.onLine===false){status.textContent='K přehrání videa je potřeba internet.';sync();return;}
  if((win.innerWidth||0)<252||(win.innerHeight||0)<380){status.textContent='Na téhle velikosti obrazovky použij Otevřít na YouTube.';sync();return;}
  status.hidden=true;
  const iframe=doc.createElement('iframe');
  iframe.title='YouTube: '+title();
  iframe.referrerPolicy='strict-origin-when-cross-origin';
  iframe.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';
  iframe.allowFullscreen=true;
  iframe.src='https://www.youtube.com/embed/'+value+'?autoplay=1&playsinline=1&enablejsapi=1&origin='+encodeURIComponent(win.location.origin);
  frame=iframe;
  dock.classList.add('video-has-frame');
  frameBox.appendChild(iframe);
  emitMode(true);
  sync();
  if(frame!==iframe)return;
  void youtubeAPI(doc,win).then(api=>{
   if(frame!==iframe)return;
   let lastSeconds=null;const progress=new VideoProgress();
   const update=target=>{
    if(frame!==iframe)return;
    try{
     const actual=videoId(target.getVideoUrl?.());
     if(actual&&actual!==value)return;
     const seen=validDuration(target.getDuration());
     const time=target.getCurrentTime(),state=target.getPlayerState(),rate=target.getPlaybackRate?.()||1;
     const duration=seen??readVideoDuration(value,{getItem:key=>win.localStorage.getItem(key)});
     if(!Number.isFinite(time))return;
     if(actual===value&&seen&&seen!==lastSeconds){
      lastSeconds=seen;
      try{saveVideoDuration(value,seen,win.localStorage);}catch{}
     }
     const playing=progress.sample(time,state,win.performance.now(),rate);
     win.dispatchEvent(new CustomEvent('zpj-video-clock',{detail:{id:value,duration,time,playing,moving:progress.moving,paused:state===2,ended:state===0,rate}}));
    }catch{}
   };
   player=new api.Player(iframe,{events:{
    onReady:e=>{if(frame!==iframe)return;update(e.target);timer=win.setInterval(()=>update(e.target),180);},
    onStateChange:e=>update(e.target),
    onAutoplayBlocked:e=>update(e.target),
    onPlaybackRateChange:e=>update(e.target)
   }});
  }).catch(()=>{}); // The normal iframe remains usable if its clock cannot load.
 }
 async function show(){
  if(!currentId||doc.hidden)return;
  active=true;const request=++ticket;
  toggle.setAttribute('aria-expanded','true');dock.hidden=false;
  search.href=searchURL(author(),title());
  status.hidden=false;status.textContent='Hledám přiřazenou nahrávku…';
  watch.hidden=true;
  sync();
  let local='';try{local=videoId(win.localStorage.getItem(key));}catch{}
  if(local){display(local);return;}
  lookup??=win.fetch('/zpjevnicek/data/song-videos.json',{cache:'no-cache'}).then(r=>r.ok?r.json():{}).catch(()=>({}));
  const map=await lookup;
  if(!active||request!==ticket||doc.hidden)return;
  display(videoId(Object.hasOwn(map,currentId)?map[currentId]:''));
 }
 toggle.addEventListener('click',()=>active?hide():void show());
 for(const close of [by('song-video-close'),by('song-video-mini-close')]){
  const dismiss=e=>{e.preventDefault();e.stopPropagation();if(active)hide({focus:true});};
  close?.addEventListener('click',dismiss);
  close?.addEventListener('pointerup',e=>{if(e.pointerType==='touch')dismiss(e);});
 }
 form.addEventListener('submit',e=>{
  e.preventDefault();
  const id=videoId(input.value);
  if(!id){input.setCustomValidity('Vlož platný odkaz na YouTube video.');input.reportValidity();return;}
  try{win.localStorage.setItem(key,id);}catch{}
  ++ticket;display(id);input.value='';
 });
 input.addEventListener('input',()=>input.setCustomValidity(''));
 doc.addEventListener('visibilitychange',()=>{if(doc.hidden)hide();});
 win.addEventListener('pagehide',()=>hide());
 return {show,hide,get selected(){return selected;}};
}
if(typeof window!=='undefined')bindSongVideo(document,window);
