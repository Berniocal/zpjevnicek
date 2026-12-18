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
// Explicit chart entries override the legacy shared map; none removes its fallback.
export function sharedVideoId(chartValue, map, songId){
 if(chartValue==='none')return '';
 return videoId(chartValue)||videoId(Object.hasOwn(map??{},songId)?map[songId]:'');
}
export const searchURL=(author,title)=>'https://www.youtube.com/results?search_query='+encodeURIComponent([author,title].filter(Boolean).join(' '));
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
 let frame=null,active=false,ticket=0,selected='',lookup,videoMode=false;
 const emitMode=value=>{
  if(videoMode===value)return;
  videoMode=value;
  if(tuner)tuner.disabled=value;
  // The live microphone must be off while the YouTube iframe is on screen.
  win.dispatchEvent(new CustomEvent('zpj-video-mode',{detail:value}));
 };
 const halt=()=>{
  frame=null;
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
  iframe.src='https://www.youtube.com/embed/'+value+'?autoplay=1&playsinline=1';
  frame=iframe;
  dock.classList.add('video-has-frame');
  emitMode(true);
  frameBox.appendChild(iframe);
  sync();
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
  await win.zpjSongReady;
  if(!active||request!==ticket||doc.hidden)return;
  const chartValue=win.zpjSongSharedYoutube;
  if(chartValue==='none'||videoId(chartValue)){display(sharedVideoId(chartValue,null,currentId));return;}
  lookup??=win.fetch('/zpjevnicek/data/song-videos.json',{cache:'no-cache'}).then(r=>r.ok?r.json():{}).catch(()=>({}));
  const map=await lookup;
  if(!active||request!==ticket||doc.hidden)return;
  display(sharedVideoId(chartValue,map,currentId));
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
