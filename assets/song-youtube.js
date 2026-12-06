import {normalizeCues,cueAt,matchingDuration,observePlayer} from './song-video-clock.js';
import {wordAt,phraseEnd,makeWordDisplay,followVideoScroll} from './song-video-words.js';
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
export function bindSongVideo(doc,win){
 const by=id=>doc.getElementById(id);
 const toggle=by('song-video-toggle'),dock=by('song-video-dock');
 if(!toggle||!dock)return;
 const frameBox=by('song-video-frame'),watch=by('song-video-watch'),search=by('song-video-search'),status=by('song-video-status'),form=by('song-video-form'),input=by('song-video-input'),close=by('song-video-close');
 const hint=by('song-video-clock-note'),rowChords=by('song-video-row-chords'),progress=by('song-video-progress'),view=by('view');
 const capture=by('song-video-capture'),clear=by('song-video-clear'),tuner=by('tuner-open');
 const mini=by('song-video-mini-close'), words=makeWordDisplay(doc), motion=followVideoScroll(win,view);
 let manualScrollUntil=0;
 for(const name of ['wheel','touchmove'])view.addEventListener(name,()=>{manualScrollUntil=Date.now()+1400;motion.stop();},{passive:true});
 let frame=null,active=false,ticket=0,selected='',lookup,clockOff,clockData,manual=[],videoMode=false,currentTick=null,highlight=null,chordNode=null,tap=null,cueLookup;
 const emitMode=value=>{
  if(videoMode===value)return;
  videoMode=value;
  if(tuner)tuner.disabled=value;
  win.dispatchEvent(new CustomEvent('zpj-video-mode',{detail:value}));
 };
 const cueKey=()=>key+':cues:'+selected;
 const rows=()=>[...view.querySelectorAll('.cp .line[data-sing-row]')];
 function unmark(){
  highlight?.classList.remove('video-current-row');chordNode?.classList.remove('video-current-chord');
  highlight=null;chordNode=null;rowChords.hidden=true;rowChords.textContent='';words.clear();
 }
 function tick(sample){
  if(!sample){currentTick=null;unmark();motion.stop();return;}
  currentTick=sample;
  const {seconds,duration,state}=sample;
  if(duration>0){progress.hidden=false;progress.max=duration;progress.value=seconds;}
  if(state===0){unmark();motion.stop();return;}
  const chartRows=rows();
  const valid=clockData&&clockData.video===selected&&matchingDuration(duration,clockData.duration);
  const items=manual.length?manual:valid?clockData.rows:[];
  const cues=normalizeCues(items,chartRows.length),candidate=cueAt(cues,seconds);
  const matched=candidate&&(manual.length||seconds-candidate[0]<14)?candidate:null;
  hint.textContent=capture.checked?'Klepni na řádek, až zazní.':manual.length?'Vlastní časování · slova orientačně':valid?'Slova podle nahrávky · orientační':'Řádky zatím nemají časování.';
  const row=matched?chartRows[matched[1]]:null, ch=row&&matched.length===3?row.querySelectorAll('.ch')[matched[2]]??null:null;
  if(!row){unmark();motion.stop();return;}
  if(highlight!==row||chordNode!==ch){
   unmark();
   row.classList.add('video-current-row');highlight=row;
   const labels=(row.dataset.singChords||'').split(/\s+/).filter(x=>/^[A-H]/.test(x));
   if(labels.length){rowChords.textContent='Akordy řádku: '+labels.join(' · ');rowChords.hidden=false;}
   if(ch){ch.classList.add('video-current-chord');chordNode=ch;}
  }
  const cueIndex=cues.indexOf(matched),next=cues[cueIndex+1];
  const plan=words.plan(row),end=phraseEnd(matched,next,plan.words.length);
  const explicit=manual.length?null:clockData?.wordOffsets?.[cueIndex];
  if(seconds<=end+.45||explicit)words.mark(row,wordAt(plan,seconds,matched[0],end,explicit));
  else words.clear();
  if(Date.now()<manualScrollUntil)return;
  const localTop=el=>el.getBoundingClientRect().top-view.getBoundingClientRect().top+view.scrollTop;
  const first=localTop(row), following=next?chartRows[next[1]]:null;
  const proportion=following?Math.max(0,Math.min(1,(seconds-matched[0])/Math.max(.15,end-matched[0]))):0;
  const target=following?first+(localTop(following)-first)*proportion:first;
  motion.set(target-view.clientHeight*.36);
 }
 function halt(){
  currentTick=null;clockData=null;unmark();motion.stop();manualScrollUntil=0;clockOff?.();clockOff=null;
  frame?.remove();frame=null;progress.hidden=true;hint.textContent='';capture.checked=false;
  dock.classList.remove('video-has-frame');
  if(tap!==null){win.clearTimeout(tap);tap=null;}
  emitMode(false);
 }
 function updateManual(next){
  manual=normalizeCues(next,rows().length);
  try{win.localStorage.setItem(cueKey(),JSON.stringify(manual));}catch{}
  clear.hidden=!manual.length;
  if(currentTick)tick(currentTick,true);
 }
 clear.addEventListener('click',()=>updateManual([]));
 capture.addEventListener('change',()=>{if(currentTick)tick(currentTick,true);});
 view.addEventListener('zpj-toolbar-double-tap',()=>{if(tap!==null){win.clearTimeout(tap);tap=null;}sync();});
 view.addEventListener('click',e=>{
  if(!capture.checked||!currentTick||!frame||e.detail>1)return;
  const row=Number(e.target.closest?.('[data-sing-row]')?.dataset.singRow);
  if(!Number.isInteger(row))return;
  const t=Math.round(currentTick.seconds*20)/20;
  if(tap!==null)win.clearTimeout(tap);
  tap=win.setTimeout(()=>{tap=null;if(frame&&capture.checked)updateManual([...manual.filter(x=>Math.abs(x[0]-t)>.17),[t,row]]);},480);
 });
 const currentId=new URL(win.location.href).searchParams.get('id')||'';
 const key='zpj-youtube-video:'+currentId;
 const author=()=>by('meta').textContent.trim();
 const title=()=>by('title').textContent.replace(/^[^·]*·\s*/,'').trim();
 const sync=()=>{
  const ready=!doc.hidden && active && !dock.hidden;
  doc.body.classList.toggle('song-video-visible',ready);
  doc.documentElement.style.setProperty('--song-video-height',ready?Math.ceil(dock.getBoundingClientRect().height)+'px':'0px');
  if(ready&&frame&&(frame.clientWidth<200||frame.clientHeight<200||win.innerHeight<380)){halt();status.textContent='Na téhle velikosti obrazovky použij Otevřít na YouTube.';status.hidden=false;}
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
  halt();selected=value;manual=[];
  watch.hidden=!value;
  watch.href=value?'https://www.youtube.com/watch?v='+value:search.href;
  status.hidden=false;
  if(!value){status.textContent='Pro tuhle píseň zatím není vybraná nahrávka.';sync();return;}
  if(win.navigator.onLine===false){status.textContent='K přehrání videa je potřeba internet.';sync();return;}
  if((win.innerWidth||0)<216||(win.innerHeight||0)<380){status.textContent='Na téhle velikosti obrazovky použij Otevřít na YouTube.';sync();return;}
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
  try{manual=normalizeCues(JSON.parse(win.localStorage.getItem(cueKey())||'[]'));}catch{}
  clear.hidden=!manual.length;
  hint.textContent='Čekám na čas přehrávače…';
  cueLookup??=win.fetch('/zpjevnicek/data/song-video-cues.json').then(r=>r.ok?r.json():{}).catch(()=>({}));
  void cueLookup.then(map=>{
   if(frame!==iframe)return;
   clockData=Object.hasOwn(map,currentId)?map[currentId]:null;
   if(currentTick)tick(currentTick,true);
  });
  clockOff=observePlayer(iframe,{win,doc,video:value,onTick:tick,onError:()=>{
   hint.textContent='Čas videa není dostupný.';
  }});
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
  lookup??=win.fetch('/zpjevnicek/data/song-videos.json',{cache:'no-cache'}).then(r=>r.ok?r.json():{}).catch(()=>({}));
  const map=await lookup;
  if(!active||request!==ticket||doc.hidden)return;
  display(videoId(Object.hasOwn(map,currentId)?map[currentId]:''));
 }
 toggle.addEventListener('click',()=>active?hide():void show());
 close.addEventListener('click',()=>hide({focus:true}));
 mini?.addEventListener('click',()=>hide());
 form.addEventListener('submit',e=>{
  e.preventDefault();
  const id=videoId(input.value);
  if(!id){input.setCustomValidity('Vlož platný odkaz na YouTube video.');input.reportValidity();return;}
  try{win.localStorage.setItem(key,id);}catch{}
  ++ticket;display(id); input.value='';
 });
 input.addEventListener('input',()=>input.setCustomValidity(''));
 doc.addEventListener('visibilitychange',()=>{if(doc.hidden)hide();});
 win.addEventListener('pagehide',()=>hide());
 return {show,hide,get selected(){return selected;}};
}
if(typeof window!=='undefined')bindSongVideo(document,window);
