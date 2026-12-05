import {words,stepFromTranscript} from './sing-match.js';
import {SING_LOOKAHEAD} from './sing-window.js';
import {savedModel,eraseModel} from './sing-cache.js';
import {stashSing,takeSing} from './sing-session.js';
const button=document.getElementById('sing-toggle');
const language=document.getElementById('sing-language'),modelSelect=document.getElementById('sing-model'),note=document.getElementById('sing-status'),view=document.getElementById('view');
const floating=document.getElementById('sing-floating'),mic=document.getElementById('sing-mic');
const trash=document.getElementById('sing-delete'),storage=document.getElementById('sing-storage');
const handoff=takeSing(),prefKey='zpj-sing-preferences';
const allowed={czech:['ctc','base','tiny'],slovak:['base','tiny'],english:['base','tiny']};
const suggested={ctc:'asi 32 MB',base:'asi 100 MB',tiny:'asi 65 MB'};
let active=false,checking=true,deleting=false,cacheState={stored:false,any:false},check=0;
let worker=null,ready=false,loading=false,phase='idle',run=0,res=null,focus=-1,busy=false;
let ring=new Float32Array(16000*7),written=0,lastSent=0,acc=0,count=0,phaseFraction=0;
let lastSignal=0,signalInRequest=0,lastTextAt=0,lastMatchAt=0,lastMeter=0,didHear=false;
let consumed=0,repeatPrimed=false;
const resetAudio=()=>{ring=new Float32Array(16000*7);written=0;lastSent=0;acc=0;count=0;phaseFraction=0;lastSignal=0;signalInRequest=0;lastTextAt=0;lastMatchAt=0;lastMeter=0;didHear=false;consumed=0;repeatPrimed=false;busy=false;};
const say=s=>{note.hidden=!s;note.textContent=s;};
function preferences(value){
 try{if(value)localStorage.setItem(prefKey,JSON.stringify(value));else return JSON.parse(localStorage.getItem(prefKey));}catch{}
 return null;
}
function renderControls(){
 button.disabled=!supported||checking||deleting||(!active&&rows().length<2);
 button.setAttribute('aria-pressed',String(active));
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
function rows(){
 return [...view.querySelectorAll('.cp .line')].map(node=>{
  const parts=node.querySelectorAll('.ly');
  const raw=parts.length?[...parts].map(p=>p.textContent).join(''):node.textContent;
  return {node,raw,tokens:words(raw)};
 }).filter(x=>x.tokens.some(t=>/\p{L}/u.test(t))&&!/^\s*\{|^\s*(ref(?:r[eé]n|r[eé]n\.|\.)?|chorus|verse|sloka|intro|outro|bridge|s[oó]lo|mezihra|předehra|dohra)\s*:?\s*$/i.test(x.raw));
}
function clearAnchors(){
 view.querySelectorAll('.sing-line,.sing-next').forEach(line=>{
  line.classList.remove('sing-line','sing-next');line.removeAttribute('aria-current');
 });
}
function anchors(which,scroll=true){
 const lyrics=rows();clearAnchors();
 if(!lyrics[which])return;
 focus=which;
 const node=lyrics[focus].node;node.classList.add('sing-line');node.setAttribute('aria-current','true');
 const next=lyrics[focus+1]?.node;
 next?.classList.add('sing-next');
 if(!scroll)return;
 const viewport=view.getBoundingClientRect(),line=node.getBoundingClientRect();
 const chrome=document.getElementById('chrome')?.getBoundingClientRect();
 const top=document.body.classList.contains('chrome-hidden')?viewport.top:Math.max(viewport.top,chrome?.bottom??0);
 const desired=top+(viewport.bottom-top)*.34;
 let shift=line.top-desired;
 if(next){
  const upcoming=next.getBoundingClientRect();
  // Give the upcoming line room without pushing the confirmed line under the header.
  const preferred=upcoming.top-(top+(viewport.bottom-top)*.59);
  shift=Math.max(shift,Math.min(line.top-top-10,preferred));
 }
 view.scrollTo({top:Math.max(0,view.scrollTop+shift),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
}
function initWorker(){
 if(worker)return;
 const current=worker=new Worker(new URL('./sing-worker.js',import.meta.url),{type:'module'});
 worker.onmessage=({data})=>{
  if(worker!==current)return;
  if(data.type==='progress'&&loading){say('Stahuji místní model '+data.part+' · '+data.progress+' %');return;}
  if(data.type==='ready'){
   loading=false;ready=true;renderControls();void inspect();
   if(phase==='on')say('Sleduji řádek '+(focus+1)+'.');
   else if(phase==='idle')say('Model je připravený. Mikrofon zapneš vpravo dole.');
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
   lastTextAt=Date.now();
   const lyrics=rows();
   if(focus>=lyrics.length-1){say('Poslední řádek. Pro nový začátek klepni na první řádek.');return;}
   let step=aligned?data.step:null;
   if(!aligned&&focus>=0){
    const matched=stepFromTranscript(lyrics.map(line=>line.tokens),data.text,focus,repeatPrimed);
    if(matched)step={...matched,consumed:data.windowEnd};
   }
   if(step&&(step.anchor===null||(step.anchor>focus&&step.anchor<=focus+SING_LOOKAHEAD&&step.anchor<lyrics.length))){
    repeatPrimed=step.repeatPrimed;
    if(Number.isFinite(step.consumed))consumed=Math.max(consumed,step.consumed);
    lastMatchAt=Date.now();
    if(step.anchor!==null)anchors(step.anchor);
    say(focus===lyrics.length-1?'Poslední řádek. Pro nový začátek klepni na první řádek.':'Sleduji řádek '+(focus+1)+'; další je předznačený.');
   }else if(Date.now()-lastMatchAt>3500) say('Řádek '+(focus+1)+': čekám na shodu v dalších řádcích.');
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
function stop(message='Mikrofon je vypnutý.'){
 ++run; phase='idle'; release(res);res=null;view.classList.remove('sing-active');resetAudio();
 clearAnchors();
 renderControls();say(message);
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
 const rms=Math.sqrt(energy/buffer.length),now=Date.now();
 if(rms>0.00125){lastSignal=written;didHear=true;}
 if(now-lastMeter>1100){
  lastMeter=now;
  if(focus===rows().length-1&&lastMatchAt){say('Poslední řádek. Pro nový začátek klepni na první řádek.');return;}
  if(!didHear||written-lastSignal>16000*4)say('Mikrofon je zapnutý, ale neslyším dostatečný zvuk. Zkontroluj vstup nebo zazpívej blíž.');
  else if(now-lastTextAt>5500&&now-lastMatchAt>4500)say(busy?'Zvuk přijímám, rozpoznávám slova…':'Mikrofon přijímá zvuk; čekám na první slova.');
 }
 const ctc=modelSelect.value==='ctc';
 if(busy||written<16000*(ctc?2.15:3.2)||written-lastSent<16000*(ctc?.95:1.55)||lastSignal<=signalInRequest)return;
 const start=Math.max(0,written-ring.length,ctc?0:consumed);
 const n=written-start;if(n<16000*(ctc?1:1.35)||written-consumed<16000*(ctc?.52:.7))return;
 const clip=new Float32Array(n);
 for(let i=0;i<n;i++)clip[i]=ring[(start+i)%ring.length];
 lastSent=written;signalInRequest=lastSignal;busy=true;
 worker.postMessage({type:'decode',id:instance,language:language.value,audio:clip,lines:ctc?rows().map(l=>l.raw):undefined,cursor:focus,timing:{start,end:written,after:consumed,repeatPrimed}},[clip.buffer]);
}
async function start(){
 if(!active||document.hidden||phase!=='idle')return;
 if(rows().length<2){say('Tato písnička zatím nemá dost řádků textu pro sledování zpěvu.');return;}
 const AUDIO=window.AudioContext||window.webkitAudioContext;
 const instance=++run, audio={};res=audio;
 phase='starting';renderControls();say('Spouštím mikrofon…');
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
  anchors(focus<0?0:focus);
  renderControls();
  say(ready?'Sleduji řádek '+(focus+1)+'. Klepnutím můžeš vybrat jiný.':'Mikrofon je zapnutý, čekám na model…');
  audio.ctx.addEventListener('statechange',()=>{if(res===audio&&phase==='on'&&audio.ctx.state!=='running')say('Prohlížeč pozastavil zvuk. Vypni a znovu zapni mikrofon.');});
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
 try{say(await eraseModel(key)?'Model je smazaný. Písničky zůstaly uložené.':'Model se nepodařilo smazat celý.');}
 catch{say('Model se nepodařilo smazat.');}
 finally{deleting=false;await inspect();}
};
modelSelect.onchange=settingChanged;
language.onchange=()=>{selectPrefs(currentPrefs());void settingChanged();};
selectPrefs(handoff??preferences());
if(!supported)say('Tento prohlížeč nepodporuje místní posun podle zpěvu.');
async function initialize(){
 await inspect();
 if(!supported||document.hidden||!handoff||active)return;
 if(rows().length<2){active=true;return;}
 if(!cacheState.stored){say('Uložený model není dostupný. Stáhneš ho tlačítkem nahoře.');return;}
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
view.addEventListener('click',e=>{
 if(phase!=='on')return;
 const ix=rows().findIndex(l=>l.node===e.target.closest('.line'));
 if(ix<0)return;
 ++run; resetAudio();
 const audio=res,instance=run;
 if(audio?.tap)audio.tap.port.onmessage=({data})=>chunk(data,audio.ctx.sampleRate,instance);
 anchors(ix,false);
});
new MutationObserver(()=>{if(phase==='on'&&focus>=0)anchors(focus,false);}).observe(view,{childList:true});
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(phase!=='idle')stop();else ++run;}});
window.addEventListener('pagehide',()=>deactivate());
