import {CHORD_SAMPLES,CHORD_HOP,RATE,chordId,ChordDetector,GuitarGuide} from './sing-guitar.js';
import {anchorTarget,lyricScroller} from './sing-scroll.js';
import {words,stepFromTranscript} from './sing-match.js';
import {lookaheadForStall,normalizeLookahead} from './sing-window.js';
import {savedModel,eraseModel} from './sing-cache.js';
import {stashSing,takeSing} from './sing-session.js';
const button=document.getElementById('sing-toggle');
const language=document.getElementById('sing-language'),modelSelect=document.getElementById('sing-model'),note=document.getElementById('sing-status'),view=document.getElementById('view');
const floating=document.getElementById('sing-floating'),mic=document.getElementById('sing-mic');
const trash=document.getElementById('sing-delete'),storage=document.getElementById('sing-storage'),options=document.getElementById('sing-options');
const params=new URLSearchParams(location.search);
const guitarPilot=params.get('kytara')==='1'&&params.get('id')==='songs/152-srdce-jako-knize-rohan-richard-muller.pro';
const guitar=guitarPilot?{guide:new GuitarGuide(),detector:new ChordDetector(),sample:new Float32Array(CHORD_SAMPLES),at:0,shape:'',pending:null}:null;
const scroller=lyricScroller(view);
const handoff=takeSing(),prefKey='zpj-sing-preferences';
const allowed={czech:['ctc','base','tiny'],slovak:['base','tiny'],english:['base','tiny']};
const suggested={ctc:'asi 32 MB',base:'asi 100 MB',tiny:'asi 65 MB'};
let active=false,checking=true,deleting=false,cacheState={stored:false,any:false},check=0;
let worker=null,ready=false,loading=false,phase='idle',run=0,res=null,focus=-1,busy=false;
let ring=new Float32Array(16000*7),written=0,lastSent=0,acc=0,count=0,phaseFraction=0;
let lastSignal=0,signalInRequest=0;
let consumed=0,lastConfirmedAt=0,repeatPrimed=false;
const resetAudio=()=>{ring=new Float32Array(16000*7);written=0;lastSent=0;acc=0;count=0;phaseFraction=0;lastSignal=0;signalInRequest=0;consumed=0;lastConfirmedAt=0;repeatPrimed=false;busy=false;if(guitar){guitar.detector.reset();guitar.guide.reset();guitar.at=0;guitar.shape='';guitar.pending=null;}};
// Only model operations and problems are shown, inside the settings the user opens.
const say=(message='',error=false)=>{
 note.hidden=!message;note.textContent=message;
 options.toggleAttribute('data-error',error);
};
function preferences(value){
 try{if(value)localStorage.setItem(prefKey,JSON.stringify(value));else return JSON.parse(localStorage.getItem(prefKey));}catch{}
 return null;
}
function renderControls(){
 button.disabled=!supported||checking||deleting||(!active&&rows().length<2);
 button.setAttribute('aria-pressed',String(active));
 button.setAttribute('aria-busy',String(loading));
 button.textContent=active?'Posun podle zpěvu: zapnutý':cacheState.stored?'Posun podle zpěvu: vypnutý':'Stáhnout model pro posun';
 floating.hidden=!active||rows().length<2;
 mic.disabled=deleting;
 mic.setAttribute('aria-pressed',String(phase!=='idle'));
 const label=phase==='idle'?'Zapnout mikrofon':'Vypnout mikrofon';
 mic.setAttribute('aria-label',label);mic.title=label;
 trash.hidden=!cacheState.any;trash.disabled=checking||deleting||loading;
 modelSelect.disabled=loading||deleting;
 language.disabled=loading||deleting;
 storage.textContent=deleting?'Mažu model…':checking?'Kontroluji uložený model…':cacheState.stored
  ?'Model je uložený v tomto zařízení.'
  :cacheState.any?'Stažení není úplné.':'Model není stažený ('+suggested[modelSelect.value]+').';
}
async function inspect(){
 const id=++check,key=modelSelect.value;checking=true;renderControls();
 let next={stored:false,any:false};
 try{next=await savedModel(key);}catch{}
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
  result.push({node,raw,tokens,chords,barrier});barrier=false;
 }
 cachedRows={container:view.firstElementChild,result};
 return result;
}
function clearAnchors(){
 view.querySelectorAll('.sing-line,.sing-next').forEach(line=>{
  line.classList.remove('sing-line','sing-next','sing-estimated');line.removeAttribute('aria-current');
 });
}
function anchors(which,scroll=true,{estimated=false,lyrics=rows()}={}){
 if(!lyrics[which])return;
 clearAnchors();
 if(!estimated)focus=which;
 const node=lyrics[which].node;node.classList.add('sing-line');node.setAttribute('aria-current','true');
 if(estimated)node.classList.add('sing-estimated');
 lyrics[which+1]?.node.classList.add('sing-next');
 if(!scroll)return;
 const chromeBottom=document.body.classList.contains('chrome-hidden')?0:document.getElementById('chrome')?.getBoundingClientRect().bottom??0;
 scroller.to(anchorTarget(view,node,chromeBottom,lyrics[which-1]?.node));
}
function guitarProbe(){
 if(!guitar||written<CHORD_SAMPLES||written-guitar.at<CHORD_HOP)return;
 guitar.at=written;
 for(let i=0;i<CHORD_SAMPLES;i++)guitar.sample[i]=ring[(written-CHORD_SAMPLES+i)%ring.length];
 const time=(written-CHORD_SAMPLES/2)/RATE;
 const transition=guitar.detector.push(guitar.sample,time);
 if(transition)guitar.pending=transition;
 const cue=guitar.pending;
 if(!cue||!guitar.guide.paces.length)return;
 // A strum can land slightly before the model confirms the preceding lyric.
 // Give it a short retry window, and only while its chord is still audible.
 if(time-cue.time>.80||cue.time<guitar.guide.at-.55||guitar.detector.stable!==cue.to){guitar.pending=null;return;}
 if(time-guitar.detector.last>.36)return;
 const lyrics=rows();
 const index=guitar.guide.chord({...cue,time},lyrics);
 if(index!==null){
  guitar.pending=null;
  anchors(index,true,{estimated:true,lyrics});
 }
}
function initWorker(){
 if(worker)return;
 const current=worker=new Worker(new URL('./sing-worker.js',import.meta.url),{type:'module'});
 worker.onmessage=({data})=>{
  if(worker!==current)return;
  if(data.type==='progress'&&loading){say('Stahuji místní model '+data.part+' · '+data.progress+' %');return;}
  if(data.type==='ready'){
   loading=false;ready=true;renderControls();void inspect();
   if(!options.hasAttribute('data-error'))say();
   return;
  }
  if(data.type==='error'){
   deactivate(data.stage==='load'?'Model se nepodařilo načíst. Zkontroluj připojení.':'Místní rozpoznávání přestalo odpovídat.');
   void inspect();return;
  }
  if(data.type==='decoded'){
   if(data.id!==run||phase!=='on')return;
   busy=false;
   const aligned=Object.hasOwn(data,'step');
   if(!aligned&&!words(data.text).length)return;
   const lyrics=rows();
   if(focus>=lyrics.length-1)return;
   const lookahead=normalizeLookahead(data.lookahead);
   let step=aligned?data.step:null;
   if(!aligned&&focus>=0){
    const matched=stepFromTranscript(lyrics.map(line=>line.tokens),data.text,focus,repeatPrimed,lookahead);
    if(matched)step={...matched,consumed:data.windowEnd};
   }
   if(step&&(step.anchor===null||(step.anchor>focus&&step.anchor<=focus+lookahead&&step.anchor<lyrics.length))){
    repeatPrimed=step.repeatPrimed;
    if(Number.isFinite(step.consumed))consumed=Math.max(consumed,step.consumed);
    if(step.anchor!==null){
     lastConfirmedAt=Number.isFinite(step.consumed)?Math.min(written,step.consumed):written;
     if(guitar&&Number.isFinite(step.consumed))guitar.guide.confirm(step.anchor,step.consumed/RATE,lyrics,step.fraction);
     anchors(step.anchor,true,{lyrics});
    }
   }
  }
 };
 worker.onerror=()=>{if(worker===current){deactivate('Místní model se nepodařilo spustit.');void inspect();}};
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
 ++run; phase='idle'; scroller.stop();release(res);res=null;view.classList.remove('sing-active');resetAudio();
 clearAnchors();
 renderControls();say(message,error);
}
function deactivate(message=''){
 active=false;focus=-1;disposeWorker();stop(message);
}
function loadModel(){
 if(loading||ready)return;
 try{
  initWorker();loading=true;renderControls();
  say(cacheState.stored?'Načítám uložený model…':'Stahuji model do zařízení…');
  worker.postMessage({type:'load',model:modelSelect.value});
 }catch{deactivate('Místní model se nepodařilo spustit.');}
}
function chunk(buffer,rate,instance){
 if(!ready||phase!=='on'||instance!==run)return;
 let energy=0;
 for(const x of buffer){
  energy+=x*x;
  acc+=x;count++;phaseFraction+=16000;
  if(phaseFraction>=rate){ring[written++%ring.length]=acc/count;phaseFraction-=rate;count=0;acc=0;}
 }
 if(Math.sqrt(energy/buffer.length)>0.00125)lastSignal=written;
 if(guitar)guitarProbe();
 const ctc=modelSelect.value==='ctc';
 if(busy||written<16000*(ctc?2.15:3.2)||written-lastSent<16000*(ctc?.95:1.55)||lastSignal<=signalInRequest)return;
 const start=Math.max(0,written-ring.length,ctc?0:consumed);
 const n=written-start;if(n<16000*(ctc?1:1.35)||written-consumed<16000*(ctc?.52:.7))return;
 const clip=new Float32Array(n);
 for(let i=0;i<n;i++)clip[i]=ring[(start+i)%ring.length];
 lastSent=written;signalInRequest=lastSignal;busy=true;
 worker.postMessage({type:'decode',id:instance,language:language.value,audio:clip,lines:ctc?rows().map(l=>l.raw):undefined,cursor:focus,timing:{start,end:written,after:consumed,repeatPrimed,lookahead:lookaheadForStall((written-lastConfirmedAt)/RATE)}},[clip.buffer]);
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
  anchors(focus<0?0:focus,true,{lyrics});
  renderControls();
  audio.ctx.addEventListener('statechange',()=>{if(res===audio&&phase==='on'&&audio.ctx.state!=='running')stop('Prohlížeč pozastavil zvuk. Zapni mikrofon znovu.');});
 }catch(e){
  release(audio);
  if(instance===run)stop(e?.name==='NotAllowedError'?'Mikrofon není povolený. Povol ho v nastavení webu, nebo posouvej ručně.':'Mikrofon se nepodařilo spustit. Posouvání rukou zůstává dostupné.');
 }
}
const supported=window.isSecureContext&&navigator.mediaDevices?.getUserMedia&&window.Worker&&(window.AudioContext||window.webkitAudioContext)&&window.AudioWorkletNode;
function selectPrefs(value){
 language.value=Object.hasOwn(allowed,value?.language)?value.language:'czech';
 modelSelect.querySelector('[value=ctc]').disabled=language.value!=='czech';
 modelSelect.value=allowed[language.value].includes(value?.model)?value.model:allowed[language.value][0];
}
function currentPrefs(){return {language:language.value,model:modelSelect.value};}
async function settingChanged(){
 deactivate();
 preferences(currentPrefs());await inspect();
}
button.onclick=()=>{
 if(active){deactivate();void inspect();return;}
 active=true;focus=-1;loadModel();
 if(cacheState.stored)void start();
};
mic.onclick=()=>{if(phase!=='idle')stop();else{loadModel();void start();}};
trash.onclick=async()=>{
 if(!confirm('Smazat model „'+modelSelect.selectedOptions[0].textContent+'“ z tohoto zařízení? Písničky zůstanou uložené.'))return;
 deleting=true;deactivate();const key=modelSelect.value;
 try{const erased=await eraseModel(key);say(erased?'Model je smazaný. Písničky zůstaly uložené.':'Model se nepodařilo smazat celý.',!erased);}
 catch{say('Model se nepodařilo smazat.',true);}
 finally{deleting=false;await inspect();}
};
modelSelect.onchange=settingChanged;
language.onchange=()=>{selectPrefs(currentPrefs());void settingChanged();};
selectPrefs(handoff??preferences());
if(!supported)say('Tento prohlížeč nepodporuje místní posun podle zpěvu.',true);
async function initialize(){
 await inspect();
 if(!supported||document.hidden||!handoff||active)return;
 if(rows().length<2){active=true;return;}
 if(!cacheState.stored){say('Uložený model není dostupný. Stáhneš ho tlačítkem nahoře.',true);return;}
 active=true;loadModel();
 if(!handoff.listen)return;
 try{
  const ticket=run;
  const permission=await navigator.permissions.query({name:'microphone'});
  if(permission.state==='granted'&&active&&run===ticket)void start();
 }catch{} // Browsers without a permission query require an explicit tap.
}
if(window.zpjSongLoaded)void initialize();
else window.addEventListener('zpj-song-loaded',initialize,{once:true});
window.addEventListener('zpj-sing-navigate',e=>{
 if(active&&!document.hidden)stashSing(e.detail,{...currentPrefs(),listen:phase==='on'||phase==='starting'||(!rows().length&&handoff?.listen===true)});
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
 anchors(ix,false);
});
new MutationObserver(()=>{
 cachedRows=null;
 if(phase!=='on'||focus<0)return;
 const lyrics=rows();
 if(guitar){
  const shape=lyrics.map(l=>l.chords.join(',')).join('|');
  if(guitar.shape&&guitar.shape!==shape){guitar.guide.reset();guitar.detector.reset();guitar.pending=null;}
  guitar.shape=shape;
 }
 const predicted=guitar?.guide.prediction?.index;
 anchors(predicted??focus,scroller.moving(),{estimated:predicted!=null,lyrics});
}).observe(view,{childList:true});
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(phase!=='idle')stop();else ++run;}});
window.addEventListener('pagehide',()=>deactivate());
