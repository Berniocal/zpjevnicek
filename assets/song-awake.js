// A tiny silent loop as a companion to Screen Wake Lock. No downloads,
// microphone, settings or controls. The loop is embedded for offline play.
const VIDEO_URL='data:video/mp4;base64,AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAANEbW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAAC7gAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAm90cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAC7gAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAABAAAAAQAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAAu4AAAAAAABAAAAAAHnbWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAABAAAAAwABVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAABkm1pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAAVJzdGJsAAAAunN0c2QAAAAAAAAAAQAAAKphdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAABAAEABIAAAASAAAAAAAAAABFUxhdmM2MS4xOS4xMDEgbGlieDI2NAAAAAAAAAAAAAAAGP//AAAAMGF2Y0MBQsAK/+EAF2dCwAqmEXsBEAAAAwAQAAADAEDxImEYAQAGaMhCDyyAAAAAEHBhc3AAAAABAAAAAQAAABRidHJ0AAAAAAAAB3gAAAAAAAAAGHN0dHMAAAAAAAAAAQAAAAYAACAAAAAAHHN0c3MAAAAAAAAAAwAAAAEAAAADAAAABQAAABxzdHNjAAAAAAAAAAEAAAABAAAABgAAAAEAAAAsc3RzegAAAAAAAAAAAAAABgAAAoUAAAAOAAAADwAAAA4AAAAPAAAADgAAABRzdGNvAAAAAAAAAAEAAAN0AAAAYXVkdGEAAABZbWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAbWRpcmFwcGwAAAAAAAAAAAAAAAAsaWxzdAAAACSpdG9vAAAAHGRhdGEAAAABAAAAAExhdmY2MS43LjEwMwAAAAhmcmVlAAAC1W1kYXQAAAJyBgX//27cRem95tlIt5Ys2CDZI+7veDI2NCAtIGNvcmUgMTY0IHIzMTA4IDMxZTE5ZjkgLSBILjI2NC9NUEVHLTQgQVZDIGNvZGVjIC0gQ29weWxlZnQgMjAwMy0yMDIzIC0gaHR0cDovL3d3dy52aWRlb2xhbi5vcmcveDI2NC5odG1sIC0gb3B0aW9uczogY2FiYWM9MCByZWY9MTYgZGVibG9jaz0xOjA6MCBhbmFseXNlPTB4MToweDEzMSBtZT11bWggc3VibWU9MTAgcHN5PTEgcHN5X3JkPTEuMDA6MC4wMCBtaXhlZF9yZWY9MSBtZV9yYW5nZT0yNCBjaHJvbWFfbWU9MSB0cmVsbGlzPTIgOHg4ZGN0PTAgY3FtPTAgZGVhZHpvbmU9MjEsMTEgZmFzdF9wc2tpcD0xIGNocm9tYV9xcF9vZmZzZXQ9LTIgdGhyZWFkcz0xIGxvb2thaGVhZF90aHJlYWRzPTEgc2xpY2VkX3RocmVhZHM9MCBucj0wIGRlY2ltYXRlPTEgaW50ZXJsYWNlZD0wIGJsdXJheV9jb21wYXQ9MCBjb25zdHJhaW5lZF9pbnRyYT0wIGJmcmFtZXM9MCB3ZWlnaHRwPTAga2V5aW50PTI1MCBrZXlpbnRfbWluPTIgc2NlbmVjdXQ9NDAgaW50cmFfcmVmcmVzaD0wIHJjX2xvb2thaGVhZD02MCByYz1jcmYgbWJ0cmVlPTEgY3JmPTIzLjAgcWNvbXA9MC42MCBxcG1pbj0wIHFwbWF4PTY5IHFwc3RlcD00IGlwX3JhdGlvPTEuNDAgYXE9MToxLjAwAIAAAAALZYiCAl5MUAAcUcAAAAAKQYiECXkxQABqJwAAAAtliIEAl5MUAAcUcAAAAApBiIQJeTFAAGonAAAAC2WIggJeTFAAHFHAAAAACkGIhAl5MUAAaic=';

function silentLoop(doc){
 const video=doc.createElement('video');
 video.muted=true;video.defaultMuted=true;video.loop=true;video.playsInline=true;
 video.disablePictureInPicture=true;video.disableRemotePlayback=true;
 video.setAttribute('muted','');video.setAttribute('playsinline','');
 video.setAttribute('aria-hidden','true');video.tabIndex=-1;
 Object.assign(video.style,{position:'fixed',left:'1px',bottom:'1px',width:'1px',height:'1px',
  opacity:'.01',pointerEvents:'none',zIndex:'2147483647'});
 video.src=VIDEO_URL;
 doc.body.append(video);
 return video;
}

export function bindSongAwake({doc,win,wakeLock,makeVideo=()=>silentLoop(doc)}){
 let video=null,playPending=false,lock=null,lockPending=false,leaving=false;
 let generation=0,active=false;
 const needed=()=>!leaving&&doc.visibilityState==='visible'&&doc.getElementById('view')?.dataset.songAwake==='true';
 const release=handle=>{if(handle&&!handle.released)void handle.release().catch(()=>{});};

 function sync(){
  const wanted=needed();
  if(wanted!==active){active=wanted;generation++;}
  if(!wanted){
   video?.pause();release(lock);lock=null;
   return;
  }
  video??=makeVideo();
  if(video.paused&&!playPending){
   playPending=true;
   // If muted autoplay is blocked, the next real gesture tries again.
   try{
    void Promise.resolve(video.play()).catch(()=>{}).finally(()=>{
     playPending=false;
     if(!needed())video.pause();
    });
   }catch{playPending=false;}
  }
  if(wakeLock?.request&&!lockPending&&(!lock||lock.released)){
   lockPending=true;
   const epoch=generation;
   void wakeLock.request('screen').then(handle=>{
    if(!needed()||epoch!==generation){release(handle);return;}
    lock=handle;
    handle.addEventListener('release',()=>{if(lock===handle)lock=null;},{once:true});
   }).catch(()=>{}).finally(()=>{
    lockPending=false;
    if(epoch!==generation&&needed())sync();
   });
  }
 }
 doc.addEventListener('visibilitychange',sync);
 doc.addEventListener('pointerdown',sync,{passive:true,capture:true});
 doc.addEventListener('keydown',sync,{capture:true});
 win.addEventListener('zpj-playable-ready',sync);
 win.addEventListener('pagehide',()=>{leaving=true;sync();});
 win.addEventListener('pageshow',()=>{leaving=false;sync();});
 sync();
}

if(typeof window!=='undefined'){
 bindSongAwake({doc:document,win:window,wakeLock:navigator.wakeLock});
}
