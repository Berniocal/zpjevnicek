import {words,findLine} from './sing-match.js';
const button=document.getElementById('sing-toggle');
const language=document.getElementById('sing-language'),note=document.getElementById('sing-status'),view=document.getElementById('view');
const floating=document.getElementById('sing-floating'),stopButton=document.getElementById('sing-stop');
let worker=null,ready=false,loading=false,phase='idle',run=0,res=null,focus=-1,busy=false;
let ring=new Float32Array(16000*8),written=0,lastSent=0,bufAt=0;
const resetAudio=()=>{ring=new Float32Array(16000*8);written=0;lastSent=0;bufAt=0;busy=false;};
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
  if(data.type==='ready'){loading=false;ready=true;button.disabled=false;button.textContent='Zapnout mikrofon';say('Model je připravený. Až zapneš mikrofon, můžeš začít zpívat.');return;}
  if(data.type==='error'){const stage=data.stage;disposeWorker();stop(stage==='load'?'Model se nepodařilo načíst. Zkus připojení nebo jiný prohlížeč.':'Místní rozpoznávání na tomto zařízení přestalo odpovídat.');return;}
  if(data.type==='decoded'){
   if(data.id!==run||phase!=='on')return;
   busy=false;
   const lyrics=rows(), hit=findLine(lyrics.map(l=>l.tokens),data.text,focus);
   if(hit!==null)anchors(hit);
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
 language.disabled=false;say(message);
}
function chunk(buffer,rate,instance){
 if(phase!=='on'||instance!==run)return;
 const stride=rate/16000;
 for(;bufAt+stride<=buffer.length;bufAt+=stride){
  const a=Math.floor(bufAt),b=Math.max(a+1,Math.floor(bufAt+stride));
  let sum=0;for(let i=a;i<b;i++)sum+=buffer[i];
  ring[written++%ring.length]=sum/(b-a);
 }
 bufAt=Math.max(0,bufAt+stride-buffer.length);
 if(busy||written<16000*4||written-lastSent<16000*2)return;
 const n=Math.min(written,ring.length),clip=new Float32Array(n);
 let loud=0;
 // Check energy at the newest edge; do not loop transcription over silence.
 for(let i=0;i<Math.min(n,16000*2);i++){const x=ring[(written-i-1)%ring.length];loud+=x*x;}
 if(Math.sqrt(loud/(16000*2))<.003)return;
 for(let i=0;i<n;i++)clip[i]=ring[(written-n+i)%ring.length];
 lastSent=written;busy=true;
 worker.postMessage({type:'decode',id:instance,language:language.value,audio:clip},[clip.buffer]);
}
async function start(){
 if(phase!=='idle')return;
 if(rows().length<2){say('Tato písnička zatím nemá dost řádků textu pro sledování zpěvu.');return;}
 const AUDIO=window.AudioContext||window.webkitAudioContext;
 const instance=++run, audio={};res=audio;
 phase='starting';button.disabled=true;language.disabled=true;say('Čekám na povolení mikrofonu…');
 try{
  audio.ctx=new AUDIO();
  await audio.ctx.resume();
  if(instance!==run){release(audio);return;}
  await audio.ctx.audioWorklet.addModule(new URL('./sing-audio.js',import.meta.url));
  if(instance!==run){release(audio);return;}
  audio.stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:false,noiseSuppression:false,autoGainControl:false},video:false});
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
  say('Poslouchám. Klepnutím na řádek můžeš posun ručně srovnat.');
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
 try{initWorker();loading=true;button.disabled=true;button.textContent='Načítám model…';say('Poprvé stahuji rozpoznávací model. Mikrofon je zatím vypnutý.');worker.postMessage({type:'load'});}
 catch{disposeWorker();stop('Místní model se nepodařilo spustit.');}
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
