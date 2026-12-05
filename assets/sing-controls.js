import {CHORD_SAMPLES,CHORD_HOP,RATE,chordId,ChordDetector,ChordSequence,voiceCanSupport} from './sing-guitar.js';
import {anchorTarget,lyricScroller} from './sing-scroll.js';
import {words} from './sing-match.js';
import {lookaheadForStall,normalizeLookahead} from './sing-window.js';
import {savedModel,eraseModel} from './sing-cache.js';
import {stashSing,takeSing} from './sing-session.js';
const button=document.getElementById('sing-toggle');
const modelName=document.getElementById('sing-model-name'),modeLink=document.getElementById('sing-guitar-mode'),note=document.getElementById('sing-status'),view=document.getElementById('view');
const floating=document.getElementById('sing-floating'),mic=document.getElementById('sing-mic');
const trash=document.getElementById('sing-delete'),storage=document.getElementById('sing-storage'),options=document.getElementById('sing-options');
const params=new URLSearchParams(location.search);
const rohan=params.get('id')==='songs/152-srdce-jako-knize-rohan-richard-muller.pro';
const chordOnly=rohan&&params.get('kytara')==='akordy';
const combined=rohan&&['spolu','1'].includes(params.get('kytara'));
const guitar=(chordOnly||combined)?{sequence:new ChordSequence(),detector:new ChordDetector(),sample:new Float32Array(CHORD_SAMPLES),at:0,shape:'',harmonyAt:-Infinity,support:null}:null;
const scroller=lyricScroller(view);
const handoff=takeSing();
if(rohan){
 function mode(link,value,label){
  const target=new URL(location.href);
  if(value)target.searchParams.set('kytara',value);else target.searchParams.delete('kytara');
  link.href=target.href;link.textContent=label;link.hidden=false;
 }
 mode(modeLink,chordOnly?'':'akordy',chordOnly?'Jen zpěv':'Jen akordy');
 mode(document.getElementById('sing-combined-mode'),combined?'':'spolu',combined?'Jen zpěv':'Zpěv a akordy');
}
modelName.hidden=chordOnly;
let remoteMark=null,lastLocalKey='',shown=null;
let active=false,checking=true,deleting=false,cacheState={stored:false,any:false},check=0;
let worker=null,ready=false,loading=false,phase='idle',run=0,res=null,focus=-1,busy=false;
let ring=new Float32Array(16000*7),written=0,lastSent=0,acc=0,count=0,phaseFraction=0;
let lastSignal=0,signalInRequest=0;
let consumed=0,lastConfirmedAt=0,repeatPrimed=false;
const resetAudio=()=>{ring=new Float32Array(16000*7);written=0;lastSent=0;acc=0;count=0;phaseFraction=0;lastSignal=0;signalInRequest=0;consumed=0;lastConfirmedAt=0;repeatPrimed=false;busy=false;if(guitar){guitar.detector.reset();guitar.at=0;guitar.shape='';guitar.harmonyAt=-Infinity;guitar.support=null;}};
// Only model operations and problems are shown, inside the settings the user opens.
const say=(message='',error=false)=>{
 note.hidden=!message;note.textContent=message;
 options.toggleAttribute('data-error',error);
};
function renderControls(){
 button.disabled=Boolean(remoteMark)||!supported||checking||deleting||(!active&&rows().length<2);
 button.setAttribute('aria-pressed',String(active||Boolean(remoteMark)));
 button.setAttribute('aria-busy',String(loading));
 button.textContent=remoteMark?'Posuv od hlavního':chordOnly?('Posun podle akordů: '+(active?'zapnutý':'vypnutý'))
  :combined&&(active||cacheState.stored)?('Zpěv a akordy: '+(active?'zapnuto':'vypnuto'))
  :active?'Posun podle zpěvu: zapnutý':cacheState.stored?'Posun podle zpěvu: vypnutý':'Stáhnout model pro posun';
 floating.hidden=!active||rows().length<2;
 mic.disabled=deleting;
 mic.setAttribute('aria-pressed',String(phase!=='idle'));
 const label=phase==='idle'?'Zapnout mikrofon':'Vypnout mikrofon';
 mic.setAttribute('aria-label',label);mic.title=label;
 trash.hidden=chordOnly||!cacheState.any;trash.disabled=checking||deleting||loading;
 storage.textContent=chordOnly?'Zkus zahrát akordy od začátku nebo klepni na řádek, kde začínáš. Zpívat nemusíš.':deleting?'Mažu model…':checking?'Kontroluji uložený model…':cacheState.stored
  ?'Model je uložený v tomto zařízení.'
  :cacheState.any?'Stažení není úplné.':'Model není stažený (asi 32 MB).';
}
async function inspect(){
 const id=++check;checking=!chordOnly;renderControls();
 if(chordOnly)return;
 let next={stored:false,any:false};
 try{next=await savedModel();}catch{}
 if(id!==check)return;
 cacheState=next;checking=false;renderControls();
}
let cachedRows=null;
function rows(){
 if(cachedRows?.container===view.firstElementChild&&cachedRows.result.length)return cachedRows.result;
 const result=[];let barrier=false;
 for(const node of view.querySelectorAll('.cp .line')){
  const parts=node.querySelectorAll('.ly');
  const raw=parts.length?[...parts].map(p=>p.textContent).join(''):node.textContent;
  const tokens=words(raw);
  const chords=guitar?(node.dataset.singChords??'').split(/\s+/).map(chordId).filter(x=>x!==null):[];
  if(!tokens.some(t=>/\p{L}/u.test(t))||/^\s*\{|^\s*(ref(?:r[eé]n|r[eé]n\.|\.)?|chorus|verse|sloka|intro|outro|bridge|s[oó]lo|mezihra|předehra|dohra)\s*:?\s*$/i.test(raw)){
   if(chords.length||raw.trim())barrier=true;
   continue;
  }
  result.push({node,raw,tokens,chords,barrier,sourceRow:Number(node.dataset.singRow)});barrier=false;
 }
 cachedRows={container:view.firstElementChild,result};
 return result;
}
function clearAnchors(){
 view.querySelectorAll('.sing-line,.sing-next').forEach(line=>{
  line.classList.remove('sing-line','sing-next','sing-estimated');line.removeAttribute('aria-current');
 });
}
function relayLocalLyric(mark){
 const key=mark?mark.row+':'+Number(mark.estimated):'';
 if(key===lastLocalKey)return;
 lastLocalKey=key;
 window.dispatchEvent(new CustomEvent('zpj-local-lyric',{detail:mark}));
}
function anchors(which,scroll=true,{estimated=false,lyrics=rows(),remote=false,source='voice',time=written/RATE}={}){
 if(!lyrics[which])return;
 clearAnchors();
 if(!remote){
  shown={index:which,estimated,source,time};
  if(source==='voice'||source==='manual')focus=which;
 }
 const node=lyrics[which].node;node.classList.add('sing-line');node.setAttribute('aria-current','true');
 if(estimated)node.classList.add('sing-estimated');
 lyrics[which+1]?.node.classList.add('sing-next');
 if(!remote&&phase==='on')relayLocalLyric({row:lyrics[which].sourceRow,estimated});
 if(!scroll)return;
 const chromeBottom=document.body.classList.contains('chrome-hidden')?0:document.getElementById('chrome')?.getBoundingClientRect().bottom??0;
 scroller.to(anchorTarget(view,node,chromeBottom,lyrics[which-1]?.node));
}
function applyVoiceSupport(lyrics,now=written/RATE){
 if(!combined)return;
 const seq=guitar.sequence,mark=guitar.support;
 if(mark&&(now-mark.time>3.5||mark.index<=(shown?.index??-1)||mark.time<(shown?.time??-Infinity)-.24)){guitar.support=null;return;}
 if(!voiceCanSupport(mark,shown,now,seq.synchronized,guitar.harmonyAt))return;
 guitar.support=null;
 const d=guitar.detector;
 const fresh=d.last!==null&&now-d.last<1&&Math.abs(mark.time-d.last)<.7&&d.vote===d.stable?d.stable:null;
 seq.followVoice(mark.index,lyrics,fresh);
 lastConfirmedAt=mark.time*RATE;
 anchors(mark.index,true,{lyrics,source:'voice',time:mark.time});
}
function guitarProbe(){
 if(!guitar||written<CHORD_SAMPLES||written-guitar.at<CHORD_HOP)return;
 guitar.at=written;
 for(let i=0;i<CHORD_SAMPLES;i++)guitar.sample[i]=ring[(written-CHORD_SAMPLES+i)%ring.length];
 const time=(written-CHORD_SAMPLES/2)/RATE,d=guitar.detector,seq=guitar.sequence;
 d.push(guitar.sample,time);
 const fresh=d.stable!==null&&d.vote===d.stable&&d.last!==null&&time-d.last<=.33;
 if(!fresh){
  if(combined&&guitar.support)applyVoiceSupport(rows());
  return;
 }
 const lyrics=rows();
 const index=seq.hear(d.stable,lyrics);
 if(seq.synchronized&&seq.current===d.stable)guitar.harmonyAt=time;
 if(index!==null){
  lastConfirmedAt=time*RATE;
  anchors(index,true,{lyrics,source:'chord',time});
  if(guitar.support?.index<=index)guitar.support=null;
 }
 if(combined&&guitar.support)applyVoiceSupport(lyrics);
}

function workerFailed(message){
 if(combined){disposeWorker();renderControls();say(message+' Posuv podle akordů zůstává zapnutý.',true);}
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
   const step=data.step;
   if(step&&(step.anchor===null||(step.anchor>cursor&&step.anchor<=cursor+lookahead&&step.anchor<lyrics.length))){
    repeatPrimed=step.repeatPrimed;
    if(Number.isFinite(step.consumed))consumed=Math.max(consumed,step.consumed);
    if(step.anchor!==null){
     const at=Number.isFinite(step.consumed)?Math.min(written,step.consumed):written;
     const time=at/RATE;
     if(combined){
      if(step.anchor>(shown?.index??-1)&&(!guitar.support||guitar.support.time<=time))guitar.support={index:step.anchor,time};
      applyVoiceSupport(lyrics);
     }else{
      lastConfirmedAt=at;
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
 if(shown&&!shown.estimated&&active)focus=shown.index;
 shown=null;
 ++run; phase='idle'; scroller.stop();release(res);res=null;view.classList.remove('sing-active');resetAudio();
 clearAnchors();relayLocalLyric(null);
 renderControls();say(message,error);
}
function deactivate(message=''){
 active=false;focus=-1;disposeWorker();stop(message);
}
function loadModel(){
 if(chordOnly||loading||ready)return;
 try{
  initWorker();loading=true;renderControls();
  say(cacheState.stored?'Načítám uložený model…':'Stahuji model do zařízení…');
  worker.postMessage({type:'load'});
 }catch{workerFailed('Místní model se nepodařilo spustit.');}
}
function chunk(buffer,rate,instance){
 if((!ready&&!guitar)||phase!=='on'||instance!==run)return;
 let energy=0;
 for(const x of buffer){
  energy+=x*x;
  acc+=x;count++;phaseFraction+=16000;
  if(phaseFraction>=rate){ring[written++%ring.length]=acc/count;phaseFraction-=rate;count=0;acc=0;}
 }
 if(Math.sqrt(energy/buffer.length)>0.00125)lastSignal=written;
 if(guitar)guitarProbe();
 if(!ready||chordOnly||busy||written<RATE*2.15||written-lastSent<RATE*.95||lastSignal<=signalInRequest)return;
 const start=Math.max(0,written-ring.length);
 const n=written-start;if(n<RATE||written-consumed<RATE*.52)return;
 const clip=new Float32Array(n);
 for(let i=0;i<n;i++)clip[i]=ring[(start+i)%ring.length];
 lastSent=written;signalInRequest=lastSignal;busy=true;
 const cursor=combined?Math.max(focus,guitar.sequence.row-2):focus;
 worker.postMessage({type:'decode',id:instance,audio:clip,lines:rows().map(l=>l.raw),cursor,timing:{start,end:written,after:consumed,repeatPrimed:cursor===focus&&repeatPrimed,lookahead:lookaheadForStall((written-lastConfirmedAt)/RATE)}},[clip.buffer]);
}
async function start(){
 if(!active||document.hidden||phase!=='idle')return;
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
  if(guitar)guitar.shape=lyrics.map(l=>l.chords.join(',')).join('|');
  anchors(focus<0?0:focus,true,{lyrics,source:'manual',time:0});
  if(guitar)guitar.sequence.reset(focus);
  renderControls();
  audio.ctx.addEventListener('statechange',()=>{if(res===audio&&phase==='on'&&audio.ctx.state!=='running')stop('Prohlížeč pozastavil zvuk. Zapni mikrofon znovu.');});
 }catch(e){
  release(audio);
  if(instance===run)stop(e?.name==='NotAllowedError'?'Mikrofon není povolený. Povol ho v nastavení webu, nebo posouvej ručně.':'Mikrofon se nepodařilo spustit. Posouvání rukou zůstává dostupné.');
 }
}
const supported=window.isSecureContext&&navigator.mediaDevices?.getUserMedia&&(chordOnly||window.Worker)&&(window.AudioContext||window.webkitAudioContext)&&window.AudioWorkletNode;
button.onclick=()=>{
 if(remoteMark)return;
 if(active){deactivate();void inspect();return;}
 active=true;focus=-1;loadModel();
 if(guitar||cacheState.stored)void start();
};
mic.onclick=()=>{if(phase!=='idle')stop();else{loadModel();void start();}};
trash.onclick=async()=>{
 if(!confirm('Smazat český model z tohoto zařízení? Písničky zůstanou uložené.'))return;
 deleting=true;deactivate();
 try{const erased=await eraseModel();say(erased?'Model je smazaný. Písničky zůstaly uložené.':'Model se nepodařilo smazat celý.',!erased);}
 catch{say('Model se nepodařilo smazat.',true);}
 finally{deleting=false;await inspect();}
};
if(!supported)say('Tento prohlížeč nepodporuje místní posun podle zpěvu.',true);
async function initialize(){
 await inspect();
 if(remoteMark||!supported||document.hidden||!handoff||active)return;
 if(rows().length<2){active=true;return;}
 if(!chordOnly&&!cacheState.stored){say('Uložený model není dostupný. Stáhneš ho tlačítkem nahoře.',true);return;}
 active=true;loadModel();
 if(!handoff.listen)return;
 try{
  const ticket=run;
  const permission=await navigator.permissions.query({name:'microphone'});
  if(permission.state==='granted'&&active&&run===ticket)void start();
 }catch{} // Browsers without a permission query require an explicit tap.
}
function applyRemoteLyric(scroll=true){
 if(!remoteMark)return;
 const lyrics=rows();
 const index=lyrics.findIndex(line=>line.sourceRow===remoteMark.row);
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
  renderControls();return;
 }
 if(active)deactivate();
 remoteMark=mark;applyRemoteLyric();renderControls();
});
window.addEventListener('zpj-song-loaded',()=>applyRemoteLyric(),{once:true});
if(window.zpjSongLoaded)void initialize();
else window.addEventListener('zpj-song-loaded',initialize,{once:true});
window.addEventListener('zpj-sing-navigate',e=>{
 if(active&&!chordOnly&&!document.hidden)stashSing(e.detail,{listen:phase==='on'||phase==='starting'||(!rows().length&&handoff?.listen===true)});
});
view.addEventListener('wheel',()=>scroller.stop(),{passive:true});
view.addEventListener('touchstart',()=>scroller.stop(),{passive:true});
view.addEventListener('click',e=>{
 if(phase!=='on')return;
 const ix=rows().findIndex(l=>l.node===e.target.closest('.line'));
 if(ix<0)return;
 ++run;scroller.stop();resetAudio();
 const audio=res,instance=run;
 if(audio?.tap)audio.tap.port.onmessage=({data})=>chunk(data,audio.ctx.sampleRate,instance);
 anchors(ix,false,{source:'manual',time:0});
 if(guitar){guitar.sequence.reset(ix);guitar.shape=rows().map(l=>l.chords.join(',')).join('|');}
});
new MutationObserver(()=>{
 cachedRows=null;
 if(remoteMark){applyRemoteLyric(scroller.moving());return;}
 if(phase!=='on'||focus<0)return;
 const lyrics=rows();
 if(guitar){
  const shape=lyrics.map(l=>l.chords.join(',')).join('|');
  if(guitar.shape&&guitar.shape!==shape){guitar.detector.reset();guitar.sequence.reset(shown?.index??focus);guitar.harmonyAt=-Infinity;guitar.support=null;}
  guitar.shape=shape;
 }
 anchors(shown?.index??focus,scroller.moving(),{...shown,lyrics});
}).observe(view,{childList:true});
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(phase!=='idle')stop();else ++run;}});
window.addEventListener('pagehide',()=>deactivate());
