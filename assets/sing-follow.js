import {words,findLine} from './sing-match.js';
const button=document.getElementById('sing-toggle');
const language=document.getElementById('sing-language'),modelSelect=document.getElementById('sing-model'),note=document.getElementById('sing-status'),view=document.getElementById('view');
const floating=document.getElementById('sing-floating'),stopButton=document.getElementById('sing-stop');
let worker=null,ready=false,loading=false,phase='idle',run=0,res=null,focus=-1,busy=false;
let ring=new Float32Array(16000*7),written=0,lastSent=0,acc=0,count=0,phaseFraction=0;
let lastSignal=0,signalInRequest=0,lastTextAt=0,lastMatchAt=0,lastMeter=0,didHear=false;
const resetAudio=()=>{ring=new Float32Array(16000*7);written=0;lastSent=0;acc=0;count=0;phaseFraction=0;lastSignal=0;signalInRequest=0;lastTextAt=0;lastMatchAt=0;lastMeter=0;didHear=false;busy=false;};
const say=s=>{note.textContent=s;};
function rows(){
 return [...view.querySelectorAll('.cp .line')].map(node=>{
  const parts=node.querySelectorAll('.ly');
  const raw=parts.length?[...parts].map(p=>p.textContent).join(''):node.textContent;
  return {node,raw,tokens:words(raw)};
 }).filter(x=>x.tokens.length>1&&!/^\s*\{|^\s*(ref(?:ren|ren\.|\.)?|chorus|verse|sloka|intro|bridge|solo|mezihra)\s*:?\s*$/i.test(x.raw));
}
function anchors(which,scroll=true){
 const lyrics=rows();
 view.querySelectorAll('.sing-line').forEach(l=>{l.classList.remove('sing-line');l.removeAttribute('aria-current');});
 if(!lyrics[which])return;
 focus=which;
 const node=lyrics[focus].node;node.classList.add('sing-line');node.setAttribute('aria-current','true');
 if(!scroll)return;
 const viewport=view.getBoundingClientRect(),line=node.getBoundingClientRect();
 const chrome=document.getElementById('chrome')?.getBoundingClientRect();
 const top=document.body.classList.contains('chrome-hidden')?viewport.top:Math.max(viewport.top,chrome?.bottom??0);
 const desired=top+(viewport.bottom-top)*.34;
 view.scrollTo({top:Math.max(0,view.scrollTop+line.top-desired),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
}
function initWorker(){
 if(worker)return;
 worker=new Worker(new URL('./sing-worker.js',import.meta.url),{type:'module'});
 worker.onmessage=({data})=>{
  if(data.type==='progress'&&loading){say('Stahuji místní model '+data.part+' · '+data.progress+' %');return;}
  if(data.type==='ready'){loading=false;ready=true;button.disabled=false;if(modelSelect)modelSelect.disabled=false;button.textContent='Zapnout mikrofon';say('Model je připravený. Až zapneš mikrofon, můžeš začít zpívat.');return;}
  if(data.type==='error'){const stage=data.stage;disposeWorker();stop(stage==='load'?'Model se nepodařilo načíst. Zkus připojení nebo jiný prohlížeč.':'Místní rozpoznávání na tomto zařízení přestalo odpovídat.');return;}
  if(data.type==='decoded'){
   if(data.id!==run||phase!=='on')return;
   busy=false;
   const aligned=Object.hasOwn(data,'anchor');
   if(!aligned&&!words(data.text).length)return;
   lastTextAt=Date.now();
   const lyrics=rows(), hit=aligned?data.anchor:findLine(lyrics.map(l=>l.tokens),data.text,focus);
   if(hit!==null){lastMatchAt=Date.now();anchors(hit);say('Sleduji řádek '+(hit+1)+'. Klepnutím na jiný řádek posun srovnáš.');}
   else if(Date.now()-lastMatchAt>3500) say('Zvuk přijímám, ale zatím jsem nenašel odpovídající řádek. Zkus dvě nebo tři slova bez doprovodu.');
  }
 };
 worker.onerror=()=>{disposeWorker();stop('Místní model se nepodařilo spustit. Zkus jiný prohlížeč nebo zařízení.');};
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
 ++run; phase='idle'; release(res);res=null;floating.hidden=true;view.classList.remove('sing-active');resetAudio();
 view.querySelectorAll('.sing-line').forEach(l=>{l.classList.remove('sing-line');l.removeAttribute('aria-current');});
 button.disabled=loading;button.setAttribute('aria-pressed','false');
 button.textContent=ready?'Zapnout mikrofon':loading?'Načítám model…':'Připravit posun podle zpěvu';
 language.disabled=false;if(modelSelect)modelSelect.disabled=loading;say(message);
}
function chunk(buffer,rate,instance){
 if(phase!=='on'||instance!==run)return;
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
  if(!didHear||written-lastSignal>16000*4)say('Mikrofon je zapnutý, ale neslyším dostatečný zvuk. Zkontroluj vstup nebo zazpívej blíž.');
  else if(now-lastTextAt>5500&&now-lastMatchAt>4500)say(busy?'Zvuk přijímám, rozpoznávám slova…':'Mikrofon přijímá zvuk; čekám na první slova.');
 }
 if(busy||written<16000*3.5||written-lastSent<16000*1.6||lastSignal<=signalInRequest)return;
 const n=Math.min(written,ring.length),clip=new Float32Array(n);
 for(let i=0;i<n;i++)clip[i]=ring[(written-n+i)%ring.length];
 lastSent=written;signalInRequest=lastSignal;busy=true;
 worker.postMessage({type:'decode',id:instance,language:language.value,audio:clip,lines:modelSelect?.value==='ctc'?rows().map(l=>l.raw):undefined,cursor:focus},[clip.buffer]);
}
async function start(){
 if(phase!=='idle')return;
 if(rows().length<2){say('Tato písnička zatím nemá dost řádků textu pro sledování zpěvu.');return;}
 const AUDIO=window.AudioContext||window.webkitAudioContext;
 const instance=++run, audio={};res=audio;
 phase='starting';button.disabled=true;language.disabled=true;if(modelSelect)modelSelect.disabled=true;say('Čekám na povolení mikrofonu…');
 try{
  audio.ctx=new AUDIO();
  await audio.ctx.resume();
  if(instance!==run){release(audio);return;}
  await audio.ctx.audioWorklet.addModule(new URL('./sing-audio.js',import.meta.url));
  if(instance!==run){release(audio);return;}
  audio.stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:{ideal:1},echoCancellation:false,noiseSuppression:false,autoGainControl:{ideal:true}},video:false});
  if(instance!==run){release(audio);return;}
  // On mobile a permission prompt can suspend a previously unlocked context.
  if(audio.ctx.state!=='running')await audio.ctx.resume();
  if(instance!==run){release(audio);return;}
  audio.source=audio.ctx.createMediaStreamSource(audio.stream);
  audio.tap=new AudioWorkletNode(audio.ctx,'zpj-audio',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]});
  audio.sink=audio.ctx.createGain();audio.sink.gain.value=0;
  audio.source.connect(audio.tap).connect(audio.sink).connect(audio.ctx.destination);
  audio.tap.port.onmessage=({data})=>chunk(data,audio.ctx.sampleRate,instance);
  for(const t of audio.stream.getAudioTracks())t.addEventListener('ended',()=>{if(instance===run)stop();});
  phase='on';resetAudio();view.classList.add('sing-active');
  const visible=rows().findIndex(l=>l.node.getBoundingClientRect().bottom>=Math.max(0,document.getElementById('chrome')?.getBoundingClientRect().bottom??0));
  focus=visible>0?visible-1:-1;
  floating.hidden=false;button.disabled=false;button.textContent='Vypnout mikrofon';button.setAttribute('aria-pressed','true');
  say('Mikrofon je zapnutý. Čekám na zvuk…');
  audio.ctx.addEventListener('statechange',()=>{if(instance===run&&phase==='on'&&audio.ctx.state!=='running')say('Prohlížeč pozastavil zvuk. Vypni a znovu zapni mikrofon.');});
 }catch(e){
  release(audio);
  if(instance===run)stop(e?.name==='NotAllowedError'?'Mikrofon není povolený. Povol ho v nastavení webu, nebo posouvej ručně.':'Mikrofon se nepodařilo spustit. Posouvání rukou zůstává dostupné.');
 }
}
const supported=window.isSecureContext&&navigator.mediaDevices?.getUserMedia&&window.Worker&&(window.AudioContext||window.webkitAudioContext)&&window.AudioWorkletNode;
if(!supported){button.disabled=true;say('V tomto prohlížeči není místní posun podle zpěvu dostupný.');}
else button.onclick=()=>{
 if(phase==='on'){stop();return;}
 if(ready){start();return;}
 if(loading)return;
 if(rows().length<2){say('Tato písnička zatím nemá dost řádků textu pro sledování zpěvu.');return;}
 try{initWorker();loading=true;button.disabled=true;button.textContent='Načítám model…';say('Připravuji rozpoznávací model. Mikrofon je zatím vypnutý.');if(modelSelect)modelSelect.disabled=true;worker.postMessage({type:'load',model:modelSelect?.value??'base'});}
 catch{disposeWorker();stop('Místní model se nepodařilo spustit.');}
};
if(modelSelect)modelSelect.onchange=()=>{disposeWorker();stop('Vybraný model načteš tlačítkem Připravit. Mikrofon je vypnutý.');};
language.onchange=()=>{
 if(!modelSelect)return;
 const cs=modelSelect.querySelector('[value=ctc]');
 if(cs)cs.disabled=language.value!=='czech';
 if(cs?.disabled&&modelSelect.value==='ctc'){modelSelect.value='base';modelSelect.onchange();}
 if(!cs?.disabled&&language.value==='czech'&&modelSelect.value==='base'){modelSelect.value='ctc';modelSelect.onchange();}
};
stopButton.onclick=()=>stop();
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
document.addEventListener('visibilitychange',()=>{if(document.hidden&&phase!=='idle')stop();});
window.addEventListener('pagehide',()=>{stop();disposeWorker();});
