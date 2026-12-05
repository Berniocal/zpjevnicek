import {STRINGS,makePitchDetector,stringReading} from './tuner-pitch.js';

const byId=id=>document.getElementById(id);
const launch=byId('tuner-open'),dialog=byId('tuner-dialog'),close=byId('tuner-close'),restart=byId('tuner-start');
const note=byId('tuner-note'),freq=byId('tuner-hz'),target=byId('tuner-target');
const needle=byId('tuner-needle'),meter=byId('tuner-meter'),message=byId('tuner-message');
const choices=[...dialog.querySelectorAll('[data-tune-string]')];
const hzFormat=new Intl.NumberFormat('cs-CZ',{minimumFractionDigits:1,maximumFractionDigits:1});
let state=null,frameId=null,run=0,selected=null,filtered=null,missed=0;

function setMessage(label){if(message.textContent!==label)message.textContent=label;}
function render(hz){
 const measured=stringReading(hz,selected);
 const string=measured?.string??STRINGS.find(s=>s.number===selected);
 note.textContent=string?string.name+' · '+string.number+'. struna':'—';
 freq.textContent=measured?hzFormat.format(measured.hz)+' Hz':'— Hz';
 target.textContent=string?'Cíl: '+hzFormat.format(string.hz)+' Hz':'';
 needle.hidden=!measured;
 if(!measured){meter.classList.remove('in-tune');return;}
 const cents=measured.cents,tuned=Math.abs(cents)<=4;
 needle.style.left=(50+Math.max(-48,Math.min(48,cents)))+'%';
 meter.classList.toggle('in-tune',tuned);
 setMessage(tuned?'Naladěno':cents<0?'Přitáhni strunu':'Povol strunu');
}
function release(audio){
 if(!audio)return;
 audio.source?.disconnect();audio.analyser?.disconnect();audio.gain?.disconnect();
 for(const t of audio.stream?.getTracks()??[])t.stop();
 if(audio.ctx&&audio.ctx.state!=='closed')audio.ctx.close().catch(()=>{});
}
function stop(){
 ++run;
 if(frameId!==null){cancelAnimationFrame(frameId);frameId=null;}
 release(state);state=null;filtered=null;missed=0;
 render(null);
}
function tick(audio,now){
 if(state!==audio||document.hidden||!dialog.open)return;
 if(now-audio.last>=85){
  audio.last=now;audio.analyser.getFloatTimeDomainData(audio.samples);
  const hz=audio.detect(audio.samples);
  if(hz===null){
   if(++missed>=3){filtered=null;render(null);setMessage('Brnkni na jednu strunu.');}
  }else{
   missed=0;
   filtered=filtered===null||Math.abs(1200*Math.log2(hz/filtered))>55?hz:.48*hz+.52*filtered;
   render(filtered);
  }
 }
 frameId=requestAnimationFrame(time=>tick(audio,time));
}
async function start(){
 if(state||!dialog.open||document.hidden)return;
 const Audio=window.AudioContext||window.webkitAudioContext;
 if(!Audio||!navigator.mediaDevices?.getUserMedia){
  restart.hidden=true;setMessage('Tento prohlížeč ladičku s mikrofonem nepodporuje.');return;
 }
 const ticket=++run,audio={last:-Infinity};state=audio;
 restart.hidden=true;setMessage('Zapínám mikrofon…');
 try{
  audio.ctx=new Audio();
  const resumed=audio.ctx.resume().catch(()=>{});
  audio.stream=await navigator.mediaDevices.getUserMedia({video:false,audio:{channelCount:{ideal:1},echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
  if(ticket!==run||!dialog.open||document.hidden){release(audio);return;}
  let timer;
  try{
   await Promise.race([audio.ctx.state==='running'?resumed:audio.ctx.resume(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Audio paused')),2600);})]);
  }finally{clearTimeout(timer);}
  if(ticket!==run||!dialog.open||document.hidden){release(audio);return;}
  audio.source=audio.ctx.createMediaStreamSource(audio.stream);
  audio.analyser=audio.ctx.createAnalyser();
  audio.analyser.fftSize=4096;
  audio.samples=new Float32Array(audio.analyser.fftSize);
  audio.detect=makePitchDetector(audio.ctx.sampleRate,audio.samples.length);
  audio.gain=audio.ctx.createGain();audio.gain.gain.value=0;
  audio.source.connect(audio.analyser).connect(audio.gain).connect(audio.ctx.destination);
  for(const track of audio.stream.getAudioTracks())track.addEventListener('ended',()=>{
   if(state!==audio)return;
   stop();restart.hidden=false;setMessage('Mikrofon je vypnutý.');
  });
  setMessage('Brnkni na jednu strunu.');
  frameId=requestAnimationFrame(time=>tick(audio,time));
 }catch(error){
  if(ticket!==run){release(audio);return;}
  stop();restart.hidden=false;
  setMessage(error?.name==='NotAllowedError'?'Povol mikrofon pro tento web a zkus to znovu.':'Mikrofon se nepodařilo spustit.');
 }
}
const tunerEvent=open=>window.dispatchEvent(new CustomEvent('zpj-tuner',{detail:open}));
launch.addEventListener('click',()=>{
 if(dialog.open)return;
 dialog.showModal();
 tunerEvent(true);void start();
});
restart.addEventListener('click',()=>void start());
function finish(){
 stop();
 if(dialog.open)dialog.close();
 tunerEvent(false);
}
close.addEventListener('click',finish);
dialog.addEventListener('cancel',e=>{e.preventDefault();finish();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&dialog.open)finish();});
window.addEventListener('pagehide',()=>{if(dialog.open)finish();});
for(const button of choices)button.addEventListener('click',()=>{
 selected=Number(button.dataset.tuneString)||null;
 for(const choice of choices)choice.setAttribute('aria-pressed',String(choice===button));
 render(filtered);
});
