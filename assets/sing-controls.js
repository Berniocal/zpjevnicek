import {DurationRecovery,mappedVideoDuration,dockClearance,vocalPosition,vocalProfile,timeFromVocalPosition,readVideoDuration,validDuration} from './sing-duration.js';
import {videoId} from './song-youtube.js';
import {CHORD_SAMPLES,CHORD_HOP,RATE,chordId,localHarmony,ChordDetector,ChordSequence,RowTempo,MusicActivity,voiceCanSupport} from './sing-guitar.js';
import {anchorTarget,lyricScroller} from './sing-scroll.js';
import {repeatParts,expandRepeats,repeatLimit,repeatWindow,RepeatChordSequence} from './sing-repeat.js';
import {words} from './sing-match.js';
import {songTempoKey,tempoRecord,readOwnBpm,hintFitsChordInterval} from './sing-tempo.js';
import {lookaheadForStall,normalizeLookahead} from './sing-window.js';
import {savedModel,eraseModel} from './sing-cache.js';
import {SING_PREF_KEY,readSingPreferences,saveSingPreferences} from './sing-preferences.js';
const button=document.getElementById('sing-toggle'),labelText=document.getElementById('sing-label');
const note=document.getElementById('sing-status'),view=document.getElementById('view');
const floating=document.getElementById('sing-floating'),mic=document.getElementById('sing-mic');
const trash=document.getElementById('sing-delete'),storage=document.getElementById('sing-storage'),options=document.getElementById('sing-options');
const params=new URLSearchParams(location.search);
const CONTEXT_ROWS=3;
const highlightInput=document.getElementById('sing-highlight');
const modeInput=document.getElementById('sing-mode'),timeOptions=document.getElementById('sing-time-options');
const timeButton=document.getElementById('sing-time-toggle'),timeInfo=document.getElementById('sing-time-info');
const videoScrollButton=document.getElementById('song-video-mini-scroll');
const selectedSong=params.get('id')||'';
let catalogueVideo='',recordingLengths={},singingWindows={},videoClock=null,firstVideoPaint=false;
const stored=(key)=>{try{return localStorage.getItem(key);}catch{return null;}};
const assignedVideo=()=>videoId(stored('zpj-youtube-video:'+selectedSong))||catalogueVideo;
const duration=()=>{
 const id=assignedVideo();
 return readVideoDuration(id,{getItem:stored})??mappedVideoDuration(recordingLengths,selectedSong,id);
};
let localClock=null,clockFrame=null,timeLastFrame=null,timePosition=null,pausedLocalSecond=null,lastTimedPaint=null,dragUntil=0,localPaused=false;
let recoveryFrame=null,recoveryTarget=0;
function cancelRecoveryMotion(){
 if(recoveryFrame!==null)window.cancelAnimationFrame?.(recoveryFrame);
 recoveryFrame=null;
}
function glideRecovery(target){
 recoveryTarget=target;
 if(recoveryFrame!==null||typeof window.requestAnimationFrame!=='function')return;
 const move=()=>{
  const left=recoveryTarget-view.scrollTop;
  if(left<=1){if(left>0)view.scrollTop=recoveryTarget;recoveryFrame=null;return;}
  view.scrollTop+=Math.max(1,left*.27);
  recoveryFrame=window.requestAnimationFrame(move);
 };
 recoveryFrame=window.requestAnimationFrame(move);
}
const durationRecovery=new DurationRecovery();
const timed=()=>preferences.mode==='timed';
const needsMic=()=>!timed()&&!videoOpen;
async function loadDurations(){
 if(!selectedSong||typeof fetch!=='function')return;
 const get=url=>fetch(url,{cache:'no-cache'}).then(r=>r.ok?r.json():{}).catch(()=>({}));
 const [videos,lengths,windows]=await Promise.all([get('/zpjevnicek/data/song-videos.json'),get('/zpjevnicek/data/song-video-durations.json'),get('/zpjevnicek/data/song-vocal-windows.json')]);
 catalogueVideo=videoId(Object.hasOwn(videos,selectedSong)?videos[selectedSong]:'');
 recordingLengths=lengths;singingWindows=windows;
 renderTimeOptions();
 if(timed()&&active&&!videoOpen&&!localPaused&&!localClock)startLocalClock();
}
const songId=songTempoKey(params.get('id'));
// Keep previously saved tempos and the internal reference as hints only.
let ownBpm=readOwnBpm(songId),referenceBpm=null;
const bpm=()=>ownBpm??referenceBpm?.bpm??null;

async function loadTempo(){
 if(!songId)return;
 try{
  const response=await fetch(new URL('../data/song-tempos.json',import.meta.url));
  if(response.ok)referenceBpm=tempoRecord(await response.json(),songId);
 }catch{}
}
const guitar={tempo:new RowTempo(),activity:new MusicActivity(),nextProbe:0,recoveryChord:null,observed:null,changeAt:-Infinity,confirmed:null,sequence:new ChordSequence(),detector:new ChordDetector(),sample:new Float32Array(CHORD_SAMPLES),enabled:false,at:0,shape:'',harmonyAt:-Infinity,support:null};
const scroller=lyricScroller(view);
let preferences=readSingPreferences(),leaving=false,tunerOpen=false,videoOpen=false,restoreTicket=0;
function remember(enabled,microphone){preferences=saveSingPreferences({...preferences,enabled,microphone});++restoreTicket;}
function renderHighlightPreference(){
 const visible=preferences.highlight!==false;
 if(highlightInput)highlightInput.checked=visible;
 if(modeInput)modeInput.value=preferences.mode;
 if(visible)view.classList.remove('sing-no-highlight');
 else view.classList.add('sing-no-highlight');
}
highlightInput?.addEventListener('change',()=>{
 preferences=saveSingPreferences({...readSingPreferences(),highlight:highlightInput.checked});
 renderHighlightPreference();
});
renderHighlightPreference();
let remoteMark=null,lastLocalKey='',shown=null;
let active=false,checking=true,deleting=false,cacheState={stored:false,any:false},check=0;
let worker=null,ready=false,loading=false,phase='idle',run=0,res=null,focus=-1,busy=false;
let ring=new Float32Array(16000*7),written=0,lastSent=0,acc=0,count=0,phaseFraction=0;
let lastSignal=0,signalInRequest=0;
let consumed=0,lastConfirmedAt=0,repeatPrimed=false;
const resetAudio=()=>{durationRecovery.reset();ring=new Float32Array(16000*7);written=0;lastSent=0;acc=0;count=0;phaseFraction=0;lastSignal=0;signalInRequest=0;consumed=0;lastConfirmedAt=0;repeatPrimed=false;busy=false;guitar.detector.reset();guitar.at=0;guitar.shape='';guitar.harmonyAt=-Infinity;guitar.support=null;guitar.tempo.reset();guitar.activity.reset();guitar.nextProbe=0;guitar.recoveryChord=null;guitar.confirmed=null;guitar.observed=null;guitar.changeAt=-Infinity;};
// Only model operations and problems are shown, inside the settings the user opens.
const say=(message='',error=false)=>{
 note.hidden=!message;note.textContent=message;
 options.toggleAttribute('data-error',error);
};
function renderControls(){
 button.disabled=Boolean(remoteMark)||(!supported&&needsMic())||checking||deleting||(!active&&rows().length<2);
 button.setAttribute('aria-pressed',String(active||Boolean(remoteMark)));
 button.setAttribute('aria-busy',String(loading));
 if(labelText)labelText.textContent=remoteMark?'Posuv od hlavního':'Automatický posuv';
 else button.textContent=remoteMark?'Posuv od hlavního':'Automatický posuv: '+(active?'zapnutý':'vypnutý');
 floating.hidden=!needsMic()||!active||rows().length<2;
 mic.disabled=!needsMic()||deleting;
 mic.setAttribute('aria-pressed',String(phase!=='idle'));
 const label=phase==='idle'?'Zapnout mikrofon':'Vypnout mikrofon';
 mic.setAttribute('aria-label',label);mic.title=label;
 trash.hidden=!cacheState.any;trash.disabled=checking||deleting||loading;
 storage.textContent=deleting?'Mažu model…':checking?'Kontroluji uložený model…':cacheState.stored
  ?'Model je uložený v tomto zařízení.'
  :cacheState.any?'Stažení není úplné.':'Model není stažený (asi 32 MB).';
 renderTimeOptions();
}
async function inspect(){
 const id=++check;checking=true;renderControls();
 let next={stored:false,any:false};
 try{next=await savedModel();}catch{}
 if(id!==check)return;
 cacheState=next;checking=false;renderControls();
}
let cachedRows=null;
const chartChord=token=>token.trim()&&!/^\|+$/.test(token);
function ordinaryRows(nodes){
 let result=[];let barrier=false,sectionStart=false;
 for(const node of nodes){
  const parts=node.querySelectorAll('.ly');
  const raw=parts.length?[...parts].map(p=>p.textContent).join(''):node.textContent;
  const tokens=words(raw);
  const chords=(node.dataset.singChords??'').split(/\s+/).filter(chartChord).map(chordId);
  const labeledSection=/^\s*(?:ref(?:r[eé]n|r[eé]n\.|\.)?|chorus|verse|sloka)(?:\s+\d+)?\s*:?\s*$/i.test(raw);
  const heading=/^\s*\{|^\s*(?:intro|outro|bridge|s[oó]lo|mezihra|předehra|dohra)\s*:?\s*$/i.test(raw);
  sectionStart ||= node.previousElementSibling?.tagName==='BR';
  const instrumental=!raw.trim()&&chords.length>0;
  if(labeledSection&&!chords.length){sectionStart=true;continue;}
  if(heading||(!instrumental&&!tokens.some(t=>/\p{L}/u.test(t)))){
   if(chords.length||raw.trim())barrier=true;
   continue;
  }
  result.push({node,raw,tokens,chords,barrier,sectionStart,instrumental,sourceRow:Number(node.dataset.singRow)});
  barrier=false;sectionStart=false;
 }
 // Instrumental rows carry the chord sequence through introductions and breaks.
 guitar.enabled=new Set(result.flatMap(line=>line.chords).filter(chord=>chord!==null)).size>=2;
 if(!guitar.enabled)result=result.filter(line=>!line.instrumental);
 return result;
}
function writtenRepeatRows(nodes,parsedNodes){
 let entries=[];let barrier=false,sectionStart=false,previous=null;
 for(const node of nodes){
  const parts=node.querySelectorAll('.ly');
  const raw=parts.length?[...parts].map(p=>p.textContent).join(''):node.textContent;
  const labels=(node.dataset.singChords??'').split(/\s+/).filter(Boolean);
  const parsed=parsedNodes.get(node);
  const pieces=parsed??[{raw,chords:labels}];
  sectionStart ||= node.previousElementSibling?.tagName==='BR';
  for(const piece of pieces){
   if(piece.marker){entries.push({marker:piece.marker,node,previous});continue;}
   const text=piece.raw,tokens=words(text),chords=piece.chords.filter(chartChord).map(chordId);
   const shortRepeatLabel=parsed&&pieces[0]===piece&&pieces[1]?.marker==='/:'&&/^\s*r[.:]\s*$/i.test(text);
   const labeledSection=shortRepeatLabel||/^\s*(?:ref(?:r[eé]n|r[eé]n\.|\.)?|chorus|verse|sloka)(?:\s+\d+)?\s*:?\s*$/i.test(text);
   const heading=/^\s*\{|^\s*(?:intro|outro|bridge|s[oó]lo|mezihra|předehra|dohra)\s*:?\s*$/i.test(text);
   const instrumental=!text.trim()&&chords.length>0;
   if(labeledSection&&!chords.length){sectionStart=true;continue;}
   if(heading||(!instrumental&&!tokens.some(t=>/\p{L}/u.test(t)))){
    if(chords.length||text.trim())barrier=true;
    continue;
   }
   entries.push({node,raw:text,tokens,chords,barrier,sectionStart,instrumental,previous,sourceRow:Number(node.dataset.singRow)});
   barrier=false;sectionStart=false;
  }
  previous=node;
 }
 guitar.enabled=new Set(entries.flatMap(line=>line.chords??[]).filter(chord=>chord!==null)).size>=2;
 if(!guitar.enabled)entries=entries.filter(line=>!line.instrumental);
 return expandRepeats(entries);
}
function rows(){
 if(cachedRows?.container===view.firstElementChild&&cachedRows.result.length)return cachedRows.result;
 const nodes=view.querySelectorAll('.cp .line'),parsedNodes=new Map();
 let opened=false,paired=false;
 for(const node of nodes){
  if(!node.dataset.singSource)continue;
  const parsed=repeatParts(node.dataset.singSource,JSON.parse(node.dataset.singChordTokens||'[]'));
  if(!parsed)continue;
  parsedNodes.set(node,parsed);
  for(const part of parsed){
   if(part.marker==='/:')opened=true;
   else if(part.marker===':/'&&opened){paired=true;opened=false;}
  }
 }
 const expanded=paired?writtenRepeatRows(nodes,parsedNodes):null;
 const repeats=expanded?.some(line=>line.repeatPass===2)===true;
 const result=repeats?expanded:ordinaryRows(nodes);
 if(repeats!==(guitar.sequence instanceof RepeatChordSequence)){
  guitar.sequence=repeats?new RepeatChordSequence():new ChordSequence();
  guitar.sequence.reset(Math.max(0,shown?.index??focus));
 }
 // A repeat may revisit the same printed node; context is by printed row,
 // not by its index in the expanded performance.
 const printed=[...new Map(result.map(line=>[line.sourceRow,line.node]))].sort(([a],[b])=>a-b);
 const context=new Map(printed.map(([row],i)=>[row,printed.slice(Math.max(0,i-CONTEXT_ROWS),i).map(([,node])=>node)]));
 cachedRows={container:view.firstElementChild,result,repeats,context,endRows:[...nodes]};
 return result;
}
const lyricLimit=(lyrics,index)=>cachedRows?.repeats?repeatLimit(lyrics,index):lyrics.length-1;
const chordShape=lyrics=>JSON.stringify(lyrics.map(l=>l.chords));
function clearAnchors(){
 view.querySelectorAll('.sing-line,.sing-next').forEach(line=>{
  line.classList.remove('sing-line','sing-next','sing-estimated');line.removeAttribute('aria-current');
 });
}
function relayLocalLyric(mark){
 const key=mark?mark.row+':'+(mark.visit??0)+':'+Number(mark.estimated):'';
 if(key===lastLocalKey)return;
 lastLocalKey=key;
 window.dispatchEvent(new CustomEvent('zpj-local-lyric',{detail:mark}));
}
const isRecovering=()=>guitar.tempo.recovery?.moving||shown?.source==='duration'&&shown.estimated;
function anchors(which,scroll=true,{estimated=false,lyrics=rows(),remote=false,source='voice',time=written/RATE}={}){
 if(!lyrics[which])return false;
 // A late match can re-sync the engine but cannot rewind the local display.
 // A tap (or an explicit position sent by the host) remains an intentional seek.
 if(!remote&&source!=='manual'&&shown&&which<shown.index){
  // When the real performance catches up behind a preview, renew the
  // recovery budget without winding back either screen or training tempo.
  if(shown.estimated&&!estimated&&which>(guitar.confirmed?.index??-1)&&time>=(guitar.confirmed?.time??-Infinity)){
   guitar.confirmed={index:which,estimated:false,source,time};
   guitar.tempo.confirm(which,time,lyrics,{trustedInterval:false});
   lastConfirmedAt=Math.max(lastConfirmedAt,time*RATE);guitar.recoveryChord=null;
   if(source==='voice')focus=Math.max(focus,which);
  }
  return false;
 }
 const wasRecovering=isRecovering();
 clearAnchors();
 if(!remote){
  shown={index:which,estimated,source,time};
  if(!estimated){
   cancelRecoveryMotion();
   guitar.confirmed=shown;
   if(source!=='manual'){
    guitar.tempo.confirm(which,time,lyrics,{trustedInterval:!wasRecovering});
    lastConfirmedAt=Math.max(lastConfirmedAt,time*RATE);guitar.recoveryChord=null;
   }
  }
  const loopBack=!estimated&&lyrics[which].repeatPass===2&&lyrics[which].repeatFence;
  if(source==='voice'||source==='manual'||loopBack){
   if(which!==focus&&loopBack)repeatPrimed=false;
   focus=which;
  }
 }
 const node=lyrics[which].node;node.classList.add('sing-line');node.setAttribute('aria-current','true');
 if(estimated)node.classList.add('sing-estimated');
 if(lyrics[which+1]?.node!==node)lyrics[which+1]?.node.classList.add('sing-next');
 if(!remote&&!estimated&&phase==='on')relayLocalLyric({row:lyrics[which].sourceRow,estimated,...(lyrics[which].visit?{visit:lyrics[which].visit}:{})});
 if(scroll)scrollToLine(which,lyrics);
 return true;
}
function lineGeometry(which,lyrics,allowBack=false){
 const chrome=document.getElementById('chrome');
 const chromeBottom=document.body.classList.contains('chrome-hidden')?0:chrome?.offsetHeight??chrome?.getBoundingClientRect().bottom??0;
 const line=lyrics[which];
 if(!line)return;
 const context=cachedRows?.context.get(line.sourceRow)??[];
 const firstPass=line.repeatPass===1&&line.pin?{
  ...line.pin,contextRows:cachedRows?.context.get(Number(line.pin.start?.dataset.singRow))??[]
 }:undefined;
 return anchorTarget(view,line.node,chromeBottom,context,firstPass,!allowBack&&line.repeatPass===2,cachedRows?.endRows);
}
function scrollToLine(which,lyrics){
 const target=lineGeometry(which,lyrics);
 if(target)scroller.to(target);
}
const usableVideoDuration=()=>videoClock?.duration??duration();
function renderTimeOptions(){
 if(!timeOptions||!timeButton||!timeInfo)return;
 timeOptions.hidden=!timed()&&!videoOpen;
 const seconds=videoOpen?usableVideoDuration():duration();
 const videoManual=videoOpen&&Boolean(active&&!remoteMark&&seconds)&&(!videoClock?.progressSeen||(!videoClock.moving&&!videoClock.paused)||Boolean(localClock?.video))&&!videoClock?.ended;
 if(videoScrollButton){
  videoScrollButton.hidden=!videoManual;
  const label=localClock?.video?'Pozastavit posuv':'Spustit posuv';
  videoScrollButton.setAttribute('aria-label',label);
  videoScrollButton.title=label;
  videoScrollButton.textContent=localClock?.video?'Ⅱ':'▶';
 }
 timeButton.hidden=videoOpen&&!videoManual;
 timeButton.disabled=!active||!seconds;
 timeButton.textContent=localClock?'Pozastavit posuv':'Spustit posuv';
 timeInfo.textContent=seconds?Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0')
  :videoOpen?'Čekám na délku videa.':'Délku zjistíš přehráním přiřazeného videa.';
}
function lyricAboveVideo(geometry,index,lyrics){
 if(!videoOpen||index!==lyrics.length-1)return geometry;
 const last=[...lyrics].reverse().find(x=>!x.instrumental)?.node;
 const dock=document.getElementById('song-video-dock');
 if(!last||!dock||dock.hidden)return geometry;
 const safeBottom=Math.min(view.getBoundingClientRect().bottom,dock.getBoundingClientRect().top)-8;
 const raised=dockClearance(view.scrollTop,Math.max(0,view.scrollHeight-view.clientHeight),last.getBoundingClientRect().bottom,safeBottom);
 return {...geometry,restAt:Math.max(geometry.restAt,raised)};
}
function drawTimed(position,lyrics,{reverse=false,source='duration',time=written/RATE,follow=true,smooth=false}={}){
 const index=Math.min(lyrics.length-1,Math.floor(position));
 if(index<0||!lyrics[index])return;
 if(reverse)shown=null;
 if(shown?.index!==index||!shown.estimated)anchors(index,false,{estimated:true,lyrics,source,time});
 if(!follow)return;
 const from=lineGeometry(index,lyrics,reverse);
 const next=lyrics[index+1];
 const fraction=position-index;
 if(!from)return;
 let to=from;
 if(next&&!(lyrics[index].repeatPass===1&&lyrics[index].pin!==next.pin)&&
    !(lyrics[index].repeatPass===1&&next.repeatPass!==1)){
  to=lineGeometry(index+1,lyrics,reverse)??from;
 }
 // Linear across rows, using the same top context, repeat pin and tail
 // limits as live tracking. It never uses the scrolling engine's catch-up speed.
 const a=lyricAboveVideo(from,index,lyrics).restAt;
 const b=next?lyricAboveVideo(to,index+1,lyrics).restAt:a;
 const target=a+(b-a)*fraction;
 scroller.stop();
 if(smooth){glideRecovery(Math.max(view.scrollTop,target));return;}
 view.scrollTop=reverse?target:Math.max(view.scrollTop,target);
}
function stopTime({reset=false}={}){
 if(clockFrame!==null)window.cancelAnimationFrame?.(clockFrame);
 clockFrame=null;timeLastFrame=null;
 if(localClock)pausedLocalSecond=localClock.seconds;
 localClock=null;
 if(reset){timePosition=null;pausedLocalSecond=null;lastTimedPaint=null;localPaused=false;}
 renderTimeOptions();
}
function requestTimeFrame(){
 if(clockFrame===null&&typeof window.requestAnimationFrame==='function')clockFrame=window.requestAnimationFrame(tickTime);
}
function tickTime(now){
 clockFrame=null;
 if(!active||leaving||remoteMark||tunerOpen||document.hidden||(!videoOpen&&!localClock))return;
 const lyrics=rows();
 if(lyrics.length<2)return;
 let position,reverse=false;
 const profile=seconds=>vocalProfile(singingWindows,selectedSong,videoClock?.id??assignedVideo(),seconds);
 if(videoOpen&&!localClock?.video){
  const seconds=usableVideoDuration();
  if(!videoClock||!seconds)return;
  const age=Math.max(0,Math.min(.22,(now-videoClock.received)/1000));
  const videoTime=videoClock.time+(videoClock.playing?age*videoClock.rate:0);
  position=vocalPosition(videoTime,seconds,lyrics.length,profile(seconds));
  reverse=Boolean(videoClock.rewind);
  videoClock.rewind=false;
 }else{
  const seconds=videoOpen?usableVideoDuration():duration();
  if(!seconds){stopTime();return;}
  if(timeLastFrame!==null)localClock.seconds+=Math.max(0,Math.min(.1,(now-timeLastFrame)/1000));
  position=vocalPosition(localClock.seconds,seconds,lyrics.length,profile(seconds));
 }
 if(videoOpen&&firstVideoPaint){reverse=true;firstVideoPaint=false;}
 timeLastFrame=now;
 if(reverse||timePosition===null||position>timePosition)timePosition=position;
 view.classList.add('sing-active');
 // The same song fraction must not creep because a new read of the
 // scroll geometry has shifted the interpolated goal during an interlude.
 if(reverse||lastTimedPaint===null||Math.abs(timePosition-lastTimedPaint)>.0001){
  const follow=reverse||now>=dragUntil;
  drawTimed(timePosition,lyrics,{reverse,follow});
  if(follow)lastTimedPaint=timePosition;
 }
 if(position>=lyrics.length&&localClock){stopTime();localPaused=true;return;}
 if(localClock||videoClock?.playing)requestTimeFrame();
}
window.addEventListener('resize',()=>{
 lastTimedPaint=null;
 if(active&&(videoOpen||localClock))requestTimeFrame();
});
function startLocalClock(){
 const seconds=videoOpen?usableVideoDuration():duration(),length=rows().length;
 if(!active||(!timed()&&!videoOpen)||!seconds||length<2||tunerOpen||document.hidden||leaving||remoteMark)return;
 if(timePosition!==null&&timePosition>=length){timePosition=null;pausedLocalSecond=null;shown=null;view.scrollTop=0;}
 const profile=vocalProfile(singingWindows,selectedSong,videoClock?.id??assignedVideo(),seconds);
 const start=Math.max(pausedLocalSecond??0,videoOpen?(videoClock?.time??0):0,timeFromVocalPosition(timePosition??0,seconds,length,profile));
 localPaused=false;localClock={video:videoOpen,seconds:start};
 timeLastFrame=null;renderTimeOptions();requestTimeFrame();
}
const toggleTime=()=>{
 if(localClock){localPaused=true;stopTime();}
 else startLocalClock();
};
timeButton?.addEventListener('click',toggleTime);
videoScrollButton?.addEventListener('click',toggleTime);
modeInput?.addEventListener('change',()=>{
 preferences=saveSingPreferences({...preferences,mode:modeInput.value});
 ++restoreTicket;stopTime({reset:true});
 if(timed()&&phase!=='idle')stop();
 if(timed()&&active&&!videoOpen)startLocalClock();
 else if(!videoOpen)void restorePreferences();
 renderControls();
});
window.addEventListener('zpj-video-clock',e=>{
 if(!videoOpen)return;
 const m=e.detail;
 if(!Number.isFinite(m?.time))return;
 const changed=videoClock?.id!==m.id;
 let rewind=videoClock?.rewind||(!changed&&m.time<videoClock.time-.45);
 const refresh=changed||m.playing||videoClock?.playing!==m.playing||Math.abs(m.time-videoClock.time)>.05;
 const trusted=Boolean(m.moving&&m.playing&&m.time>.07);
 const progressSeen=trusted||(!changed&&videoClock?.progressSeen);
 if(changed&&!localClock?.video)timePosition=null;
 if(localClock?.video&&trusted){
  const localSeconds=localClock.seconds;
  stopTime();pausedLocalSecond=null;
  if(Math.abs(localSeconds-m.time)>1.5){timePosition=null;if(localSeconds>m.time)rewind=true;}
 }
 videoClock={...m,duration:validDuration(m.duration),rewind,progressSeen,rate:Number.isFinite(m.rate)&&m.rate>0?m.rate:1,received:window.performance.now()};
 renderTimeOptions();
 if(active&&refresh)requestTimeFrame();
});
function overdue(lyrics,now=written/RATE){
 const mark=guitar.confirmed;
 return guitar.tempo.overdue(now,lyrics[mark?.index??0],mark?.time??0);
}
function sectionSupport(lyrics,now=written/RATE){
 const target=guitar.sequence.sharedSection(lyrics);
 const mark=guitar.confirmed;
 // A structural break changes the interpretation of a voice match only
 // near the expected entrance, and only for the first row in that section.
 return target!==null&&mark?.index===target-1&&guitar.tempo.sectionWindow(now,lyrics[mark.index],mark.time)?target:null;
}
function applyVoiceSupport(lyrics,now=written/RATE){
 if(!guitar.enabled)return;
 const seq=guitar.sequence,mark=guitar.support,current=guitar.confirmed;
 if(mark&&(mark.index>lyricLimit(lyrics,shown?.index??0)||now-mark.time>3.5||mark.index<=(current?.index??-1)||mark.time<(current?.time??-Infinity)-.24)){guitar.support=null;return;}
 const inRecovery=isRecovering()&&mark?.index>=shown?.index&&mark.index<=shown.index+3&&mark.time>=shown.time-1.6;
 if(!voiceCanSupport(mark,current,now,seq.synchronized&&!inRecovery,guitar.harmonyAt,overdue(lyrics,now),mark?.index===sectionSupport(lyrics,mark?.time)))return;
 guitar.support=null;
 if(Number.isFinite(mark.consumed))consumed=Math.max(consumed,mark.consumed);
 const d=guitar.detector;
 const fresh=d.last!==null&&now-d.last<1&&Math.abs(mark.time-d.last)<.7&&d.vote===d.stable?d.stable:null;
 seq.followVoice(mark.index,lyrics,fresh);
 anchors(mark.index,true,{lyrics,source:'voice',time:mark.time});
}
function guitarProbe(end=written){
 if(!guitar.enabled||end<CHORD_SAMPLES)return;
 for(let i=0;i<CHORD_SAMPLES;i++)guitar.sample[i]=ring[(end-CHORD_SAMPLES+i)%ring.length];
 const time=(end-CHORD_SAMPLES/2)/RATE,d=guitar.detector,seq=guitar.sequence;
 const lyrics=rows();
 // The shorter window improves timing only once the score is in sync.
 // It cannot promote a distant guess or resync an uncertain progression.
 const hint=bpm();
 const upcoming=d.canUseRapid(hint)&&seq.synchronized&&seq.offset>=0?seq.ahead(lyrics,seq.row,seq.offset,seq.current,1)[0]:null;
 const expected=upcoming&&upcoming.row<=seq.row+1?upcoming.id:null;
 const change=d.push(guitar.sample,time,expected,hint,localHarmony(seq,lyrics));
 const fresh=d.stable!==null&&d.vote===d.stable&&d.last!==null&&time-d.last<=.33;
 if(!fresh){
  if(guitar.support)applyVoiceSupport(lyrics);
  return;
 }
 const changed=d.stable!==guitar.observed;
 if(changed){
  if(guitar.observed!==null)guitar.changeAt=time;
  guitar.observed=d.stable;
 }
 const reliable=change?.confirmed===true||d.reliable===true;
 let index=seq.hear(d.stable,lyrics,time,reliable);
 if(seq.synchronized&&seq.current===d.stable){
  guitar.harmonyAt=time;
 }
 if(isRecovering()&&shown?.estimated&&changed&&reliable&&(index===null||index<shown.index)){
  const prior=guitar.recoveryChord;
  if(prior&&time-prior.time<=4.2){
   const candidates=cachedRows.repeats?repeatWindow(lyrics,shown.index):lyrics;
   index=seq.recover(prior.id,d.stable,candidates,shown.index)??index;
  }
  guitar.recoveryChord={id:d.stable,time};
 }
 if(index!==null&&anchors(index,true,{lyrics,source:'chord',time})&&guitar.support?.index<=index)guitar.support=null;
 if(guitar.support)applyVoiceSupport(lyrics);
 const sharedSection=seq.sharedSection(lyrics);
 const predicted=isRecovering()?null:guitar.tempo.predict(time,lyrics,{
  searching:!seq.synchronized,music:sharedSection!==null||time-guitar.changeAt<1.1,sharedSection
 });
 if(predicted!==null)anchors(predicted,true,{estimated:true,lyrics,source:'tempo',time});
}

function workerFailed(message){
 if(guitar.enabled){disposeWorker();renderControls();say(message+' Posuv podle akordů zůstává zapnutý.',true);}
 else deactivate(message);
 void inspect();
}
function initWorker(){
 if(worker)return;
 const current=worker=new Worker(new URL('./sing-worker.js',import.meta.url),{type:'module'});
 worker.onmessage=({data})=>{
  if(worker!==current)return;
  if(data.type==='ready'){
   loading=false;ready=true;renderControls();void inspect();
   if(!options.hasAttribute('data-error'))say();
   return;
  }
  if(data.type==='error'){
   workerFailed(data.stage==='load'?'Model se nepodařilo načíst.':'Místní rozpoznávání zpěvu přestalo odpovídat.');return;
  }
  if(data.type==='decoded'){
   if(data.id!==run||phase!=='on')return;
   busy=false;
   const lyrics=rows();
   if(focus>=lyrics.length-1)return;
   const lookahead=normalizeLookahead(data.lookahead);
   const cursor=Number.isInteger(data.cursor)?data.cursor:focus;
   const limit=lyricLimit(lyrics,shown?.index??cursor);
   const step=data.step;
   if(step&&(step.anchor===null||(step.anchor>cursor&&step.anchor<=cursor+lookahead&&step.anchor<lyrics.length&&step.anchor<=limit))){
    if(!step.fragment)repeatPrimed=step.repeatPrimed;
    if(!step.fragment&&Number.isFinite(step.consumed))consumed=Math.max(consumed,step.consumed);
    if(step.anchor!==null){
     const at=Number.isFinite(step.consumed)?Math.min(written,step.consumed):written;
     const time=at/RATE;
     if(step.fragment&&!overdue(lyrics,time)&&sectionSupport(lyrics,time)!==step.anchor)return;
     if(guitar.enabled){
      if(step.anchor>(guitar.confirmed?.index??-1)&&(!guitar.support||guitar.support.time<=time))guitar.support={index:step.anchor,time,fragment:step.fragment===true,strong:step.strong===true,consumed:step.consumed};
      applyVoiceSupport(lyrics);
     }else{
      if(step.fragment&&Number.isFinite(step.consumed))consumed=Math.max(consumed,step.consumed);
      anchors(step.anchor,true,{lyrics,source:'voice',time});
     }
    }
   }
  }
 };
 worker.onerror=()=>{if(worker===current)workerFailed('Místní model se nepodařilo spustit.');};
}
function disposeWorker(){worker?.terminate();worker=null;ready=false;loading=false;busy=false;}
function release(audio){
 if(!audio)return;
 audio.source?.disconnect();audio.tap?.disconnect();audio.sink?.disconnect();
 if(audio.tap)audio.tap.port.onmessage=null;
 for(const t of audio.stream?.getTracks()??[])t.stop();
 if(audio.ctx&&audio.ctx.state!=='closed')audio.ctx.close().catch(()=>{});
}
function stop(message='',error=Boolean(message)){
 if(active&&(shown||guitar.confirmed))focus=(shown??guitar.confirmed).index;
 shown=null;cancelRecoveryMotion();
 ++run; phase='idle'; scroller.stop();release(res);res=null;view.classList.remove('sing-active');resetAudio();
 clearAnchors();relayLocalLyric(null);
 renderControls();say(message,error);
}
function deactivate(message=''){
 active=false;focus=-1;stopTime({reset:true});disposeWorker();stop(message);
}
function loadModel(){
 if(loading||ready)return;
 try{
  initWorker();loading=true;renderControls();
  say(cacheState.stored?'Načítám uložený model…':'Stahuji model do zařízení…');
  worker.postMessage({type:'load'});
 }catch{workerFailed('Místní model se nepodařilo spustit.');}
}
function chunk(buffer,rate,instance){
 if((!ready&&!guitar.enabled)||phase!=='on'||instance!==run)return;
 let energy=0;
 for(const x of buffer){
  energy+=x*x;
  acc+=x;count++;phaseFraction+=16000;
  if(phaseFraction>=rate){ring[written++%ring.length]=acc/count;phaseFraction-=rate;count=0;acc=0;}
 }
 if(Math.sqrt(energy/buffer.length)>0.00125)lastSignal=written;
 // Probe regularly even on hardware that batches more than one hop.
 while(guitar.enabled&&guitar.at+CHORD_HOP<=written){
  guitar.at+=CHORD_HOP;
  if(guitar.at>=CHORD_SAMPLES)guitarProbe(guitar.at);
 }
 // Still runs when neither recognizer returns a match, and while the worker
 // is busy. Catch up only in audio time, not in time spent on a pause.
 while(guitar.nextProbe+CHORD_HOP<=written){
  guitar.nextProbe+=CHORD_HOP;
  const at=guitar.nextProbe/RATE;
  const detected=guitar.detector;
  const hint=ownBpm??(detected.rapidCount>=1&&at-(detected.lastChange??-Infinity)<5&&
   hintFitsChordInterval(referenceBpm?.bpm,detected.lastInterval)?referenceBpm.bpm:null);
  const length=duration();
  const playing=(length!==null||guitar.tempo.count>0||hint!==null&&hint!==undefined)&&guitar.activity.push(ring,guitar.nextProbe);
  const lyrics=rows();
  if(length!==null){
   if(!playing)cancelRecoveryMotion();
   const position=durationRecovery.step(at,guitar.confirmed,shown,lyrics.length,length,playing);
   if(position!==null)drawTimed(position,lyrics,{time:at,follow:window.performance.now()>=dragUntil,smooth:true});
  }else{
   const predicted=guitar.tempo.recover(at,lyrics,shown,playing,hint);
   if(predicted!==null)anchors(predicted,true,{estimated:true,lyrics,source:'tempo',time:at});
  }
 }
 if(!ready||busy||written<RATE*2.15||written-lastSent<RATE*.95||lastSignal<=signalInRequest)return;
 const start=Math.max(0,written-ring.length);
 const n=written-start;if(n<RATE||written-consumed<RATE*.52)return;
 const clip=new Float32Array(n);
 for(let i=0;i<n;i++)clip[i]=ring[(start+i)%ring.length];
 lastSent=written;signalInRequest=lastSignal;busy=true;
 const lyrics=rows();
 const late=overdue(lyrics);
 let cursor=guitar.enabled?Math.max(focus,guitar.sequence.row):focus;
 if((guitar.tempo.recovery?.moving||shown?.source==='duration')&&shown?.estimated)cursor=Math.max(cursor,shown.index-2);
 const candidates=cachedRows.repeats?repeatWindow(lyrics,Math.max(cursor,shown?.index??-1)):lyrics;
 worker.postMessage({type:'decode',id:instance,audio:clip,lines:candidates.map(l=>l.raw),cursor,timing:{start,end:written,after:consumed,repeatPrimed:cursor===focus&&repeatPrimed,rescue:late||(guitar.enabled&&sectionSupport(lyrics)!==null),lookahead:Math.max(late||guitar.enabled?4:3,lookaheadForStall((written-lastConfirmedAt)/RATE))}},[clip.buffer]);
}
async function start(){
 if(!active||!preferences.microphone||remoteMark||tunerOpen||!needsMic()||leaving||document.hidden||phase!=='idle')return;
 if(rows().length<2)return;
 const AUDIO=window.AudioContext||window.webkitAudioContext;
 const instance=++run, audio={};res=audio;
 phase='starting';renderControls();if(options.hasAttribute('data-error'))say();
 try{
  audio.ctx=new AUDIO();
  // A fresh document may block AudioContext until capture has started.
  const resume=audio.ctx.resume().catch(()=>{});
  audio.stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:{ideal:1},echoCancellation:false,noiseSuppression:false,autoGainControl:{ideal:true}},video:false});
  if(instance!==run){release(audio);return;}
  let timeout;
  try{
   await Promise.race([audio.ctx.state==='running'?resume:audio.ctx.resume(),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('Audio context did not resume')),3000);})]);
  }finally{clearTimeout(timeout);}
  if(instance!==run){release(audio);return;}
  await audio.ctx.audioWorklet.addModule(new URL('./sing-audio.js',import.meta.url));
  if(instance!==run){release(audio);return;}
  audio.source=audio.ctx.createMediaStreamSource(audio.stream);
  audio.tap=new AudioWorkletNode(audio.ctx,'zpj-audio',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]});
  audio.sink=audio.ctx.createGain();audio.sink.gain.value=0;
  audio.source.connect(audio.tap).connect(audio.sink).connect(audio.ctx.destination);
  audio.tap.port.onmessage=({data})=>chunk(data,audio.ctx.sampleRate,instance);
  for(const t of audio.stream.getAudioTracks())t.addEventListener('ended',()=>{if(res===audio)stop();});
  phase='on';resetAudio();view.classList.add('sing-active');
  const lyrics=rows();
  guitar.shape=chordShape(lyrics);
  anchors(focus<0?0:focus,true,{lyrics,source:'manual',time:0});
  guitar.sequence.reset(focus);
  renderControls();
  audio.ctx.addEventListener('statechange',()=>{if(res===audio&&phase==='on'&&audio.ctx.state!=='running')stop('Prohlížeč pozastavil zvuk. Zapni mikrofon znovu.');});
 }catch(e){
  release(audio);
  if(instance===run)stop(e?.name==='NotAllowedError'?'Mikrofon není povolený. Povol ho v nastavení webu, nebo posouvej ručně.':'Mikrofon se nepodařilo spustit. Posouvání rukou zůstává dostupné.');
 }
}
const supported=window.isSecureContext&&navigator.mediaDevices?.getUserMedia&&window.Worker&&(window.AudioContext||window.webkitAudioContext)&&window.AudioWorkletNode;
button.onclick=()=>{
 if(remoteMark||tunerOpen||leaving)return;
 if(active){remember(false,false);deactivate();void inspect();return;}
 remember(true,needsMic()||preferences.microphone);active=true;focus=-1;
 if(videoOpen){renderControls();requestTimeFrame();return;}
 if(timed()){renderControls();startLocalClock();return;}
 loadModel();void start();
};
mic.onclick=()=>{
 if(remoteMark||tunerOpen||!needsMic()||leaving||!active)return;
 if(phase!=='idle'){remember(true,false);stop();}
 else{remember(true,true);loadModel();void start();}
};
trash.onclick=async()=>{
 if(!confirm('Smazat český model z tohoto zařízení? Písničky zůstanou uložené.'))return;
 deleting=true;remember(false,false);deactivate();
 try{const erased=await eraseModel();say(erased?'Model je smazaný. Písničky zůstaly uložené.':'Model se nepodařilo smazat celý.',!erased);}
 catch{say('Model se nepodařilo smazat.',true);}
 finally{deleting=false;await inspect();}
};
if(!supported)say('Tento prohlížeč nepodporuje místní posun podle zpěvu.',true);
async function restorePreferences({autoMic=true}={}){
 const ticket=++restoreTicket;
 preferences=readSingPreferences();
 renderHighlightPreference();
 if(leaving||remoteMark||tunerOpen||(!supported&&needsMic())||!window.zpjSongLoaded||rows().length<2)return;
 if(!preferences.enabled){if(active)deactivate();return;}
 active=true;
 if(videoOpen){renderControls();requestTimeFrame();return;}
 if(timed()){
  if(phase!=='idle')stop();
  else renderControls();
  if(!localClock&&!localPaused)startLocalClock();
  return;
 }
 if(localClock)stopTime({reset:true});
 if(!preferences.microphone&&phase!=='idle')stop();
 else renderControls();
 if(!preferences.microphone||!autoMic||phase!=='idle'||document.hidden)return;
 try{
  const permission=await navigator.permissions.query({name:'microphone'});
  if(ticket!==restoreTicket||leaving||document.hidden||remoteMark||tunerOpen||videoOpen||!active||!preferences.microphone||!needsMic())return;
  if(permission.state!=='granted')return; // Don't prompt just from opening a song.
  loadModel();
  void start();
 }catch{} // Where a permission query is unavailable, the microphone button still works.
}
async function initialize(){
 void loadTempo();void loadDurations();
 await inspect();
 void restorePreferences();
}
const remoteIndex=lyrics=>{
 const index=lyrics.findIndex(line=>line.sourceRow===remoteMark.row&&line.visit===(remoteMark.visit??0));
 return index>=0?index:lyrics.findIndex(line=>line.sourceRow===remoteMark.row);
};
function applyRemoteLyric(scroll=true){
 if(!remoteMark||videoOpen)return;
 const lyrics=rows();
 const index=remoteIndex(lyrics);
 if(index<0)return;
 view.classList.add('sing-active');
 anchors(index,scroll,{estimated:remoteMark.estimated,lyrics,remote:true});
}
window.addEventListener('zpj-share-lyric',e=>{
 const mark=e.detail;
 if(!mark||mark.song!==params.get('id')){
  if(!remoteMark)return;
  remoteMark=null;scroller.stop();clearAnchors();
  if(phase!=='on')view.classList.remove('sing-active');
  renderControls();void restorePreferences();return;
 }
 ++restoreTicket;
 if(active)deactivate();
 remoteMark=mark;applyRemoteLyric();renderControls();
});
window.addEventListener('zpj-song-loaded',()=>applyRemoteLyric(),{once:true});
if(window.zpjSongLoaded)void initialize();
else window.addEventListener('zpj-song-loaded',initialize,{once:true});
let tapTimer=null,ignoreTouchClickUntil=-Infinity;
function cancelRowTap(){
 if(tapTimer!==null)clearTimeout(tapTimer);
 tapTimer=null;
}
const dragLyrics=()=>{cancelRowTap();scroller.stop();cancelRecoveryMotion();dragUntil=(window.performance?.now()??0)+1600;};
view.addEventListener('wheel',dragLyrics,{passive:true});
view.addEventListener('touchmove',dragLyrics,{passive:true});
view.addEventListener('touchcancel',cancelRowTap,{passive:true});
view.addEventListener('zpj-toolbar-double-tap',e=>{
 cancelRowTap();
 if(e.detail?.touch)ignoreTouchClickUntil=Date.now()+500;
 // Preserve the audio and the current lyric; only adjust scroll geometry.
 if(scroller.moving()){
  const lyrics=rows();
  const index=remoteMark?remoteIndex(lyrics):shown?.index;
  if(index!=null)scrollToLine(index,lyrics);
 }
});
view.addEventListener('click',e=>{
 if(e.detail>1){cancelRowTap();return;}
 if(phase!=='on')return;
 const touch=e.pointerType==='touch'||e.sourceCapabilities?.firesTouchEvents;
 if(Date.now()<ignoreTouchClickUntil&&(touch||!e.pointerType))return;
 const tapped=e.target.closest?.('.line');
 if(!tapped||e.target.closest?.('a,button,input,select,textarea,[contenteditable="true"]'))return;
 const tappedRun=run;
 cancelRowTap();
 // The first click of a double click looks like a single click.
 tapTimer=setTimeout(()=>{
  tapTimer=null;
  if(phase!=='on'||run!==tappedRun)return;
  const lyrics=rows(),current=lyrics[shown?.index];
  const inPass=current?.pin?lyrics.findIndex(l=>l.node===tapped&&l.pin===current.pin&&l.repeatPass===current.repeatPass):-1;
  const ix=inPass>=0?inPass:lyrics.findIndex(l=>l.node===tapped);
  if(ix<0)return;
  ++run;scroller.stop();resetAudio();
  const audio=res,instance=run;
  if(audio?.tap)audio.tap.port.onmessage=({data})=>chunk(data,audio.ctx.sampleRate,instance);
  anchors(ix,false,{source:'manual',time:0});
  guitar.sequence.reset(ix);guitar.shape=chordShape(lyrics);
 },touch?350:520);
});
new MutationObserver(()=>{
 cachedRows=null;
 if(remoteMark){applyRemoteLyric(scroller.moving());return;}
 if(phase!=='on'||focus<0)return;
 const lyrics=rows();
 const shape=chordShape(lyrics);
 if(guitar.shape&&guitar.shape!==shape){
  guitar.detector.reset();guitar.sequence.reset(guitar.confirmed?.index??focus);
  guitar.harmonyAt=-Infinity;guitar.support=null;guitar.recoveryChord=null;guitar.observed=null;guitar.changeAt=-Infinity;
 }
 guitar.shape=shape;
 anchors(shown?.index??focus,scroller.moving(),{...shown,lyrics});
}).observe(view,{childList:true});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){++restoreTicket;stopTime();if(phase!=='idle')stop();else ++run;}
 else void restorePreferences();
});
window.addEventListener('pagehide',()=>{leaving=true;++restoreTicket;deactivate();});
window.addEventListener('pageshow',e=>{if(e.persisted){leaving=false;void restorePreferences();}});
window.addEventListener('zpj-tuner',e=>{
 tunerOpen=e.detail===true;++restoreTicket;
 if(tunerOpen){stopTime();if(phase!=='idle')stop();}
 else if(!document.hidden&&!leaving)void restorePreferences();
});
window.addEventListener('storage',e=>{if(e.key===SING_PREF_KEY||e.key===null)void restorePreferences({autoMic:false});});

window.addEventListener('zpj-video-mode',e=>{
 videoOpen=e.detail===true;firstVideoPaint=videoOpen;++restoreTicket;stopTime({reset:true});videoClock=null;
 if(videoOpen){
  stop();
 }else if(!document.hidden&&!leaving){
  shown=null;clearAnchors();view.classList.remove('sing-active');
  localPaused=timed();
  if(remoteMark)applyRemoteLyric(false);
  void restorePreferences({autoMic:false});
 }
 renderControls();
});
