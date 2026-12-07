import vm from 'node:vm';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as guitar from '../assets/sing-guitar.js';
import * as repeats from '../assets/sing-repeat.js';
import * as songTempo from '../assets/sing-tempo.js';
import * as windowing from '../assets/sing-window.js';
import {words} from '../assets/sing-match.js';
const ev=[],geometry=[],callbacks=new Map();
function make(){
 const cls=new Set();
 return {classList:{add:x=>cls.add(x),remove:(...a)=>a.forEach(x=>cls.delete(x)),contains:x=>cls.has(x)},
 addEventListener(){},setAttribute(){},removeAttribute(){},hasAttribute(){return false;},toggleAttribute(){},getBoundingClientRect:()=>({bottom:48})};
}
const ids={};const get=id=>ids[id]??=make();
const lines=['První sloka','Písnička pokračuje','Přesně slova během akordu','Další sloka','Pokračování bez změny','Konec písně'];
const nodes=lines.map((raw,i)=>({...make(),textContent:raw,dataset:{singRow:String(i),singChords:['F C','Am G','G','F C','Am G','F C'][i]},querySelectorAll:()=>[]}));
const view=get('view'),viewEvents=new Map();
view.firstElementChild={};
view.addEventListener=(type,handler)=>viewEvents.set(type,[...(viewEvents.get(type)??[]),handler]);
view.dispatchEvent=e=>{for(const handler of viewEvents.get(e.type)??[])handler(e);};
let ms=1000,tid=0,hidden=false,retargets=0,stops=0;
const timers=new Map();
function tick(by){
 ms+=by;
 for(const [id,t] of timers)if(t.at<=ms){timers.delete(id);t.fn();}
}
view.querySelectorAll=s=>s==='.cp .line'?nodes:nodes.filter(n=>n.classList.contains('sing-line')||n.classList.contains('sing-next'));
const session={...guitar,...windowing,...repeats,...songTempo,words,anchorTarget:(...args)=>{geometry.push(args);return {};},lyricScroller:()=>({to(){retargets++;},stop(){stops++;},moving:()=>true}),
 Date:{now:()=>ms},setTimeout:(fn,delay)=>{timers.set(++tid,{fn,at:ms+delay});return tid;},clearTimeout:id=>timers.delete(id),
 justSwipedTs:0,setChromeHidden:b=>{hidden=b;session.document.body.classList[b?'add':'remove']('chrome-hidden');},
 URL,URLSearchParams,Float32Array,navigator:{mediaDevices:{getUserMedia(){}}},location:new URL('https://bernio.cz/zpjevnicek/song.html?id=005-1-signalni-chinaski'),
 savedModel:async()=>({stored:true,any:true}),eraseModel:async()=>true,SING_PREF_KEY:'test',readSingPreferences:()=>({enabled:false,microphone:false}),saveSingPreferences:value=>value,
 document:{getElementById:get,body:make(),addEventListener(){}},
 window:{isSecureContext:true,Worker:true,AudioContext:true,AudioWorkletNode:true,addEventListener:(k,cb)=>callbacks.set(k,cb),dispatchEvent:e=>ev.push(e.detail)},
 Worker:class {postMessage(){}},MutationObserver:class {observe(){}},
 CustomEvent:class {constructor(type,{detail}){Object.assign(this,{type,detail});}}};
const html=readFileSync(new URL('../song.html',import.meta.url),'utf8');
assert.match(html,/id="sing-label">Automatický posuv<\/span>/);
assert.match(html,/id="sing-toggle"[^>]*aria-labelledby="sing-label"/);
assert.doesNotMatch(html,/sing-guitar-mode|sing-combined-mode/,'there is no mode chooser');
const load=readFileSync(new URL('../assets/sing-controls.js',import.meta.url),'utf8').replaceAll('import.meta.url','location.href').replace(/^import.*\n/gm,'');
vm.createContext(session);
vm.runInContext(load,session);
vm.runInContext(`
phase='on';active=true;run=1;initWorker();anchors(0,true,{source:'manual'});
guitar.sequence.reset(0);
guitar.detector.push=function(_,time){this.stable=this.vote=this.test;this.last=this.test===null?null:time;};
function push(name,at){written=RATE*at;guitar.detector.test=chordId(name);guitarProbe();}
function sung(index,now,heard,cursor=0){
 written=RATE*now;worker.onmessage({data:{type:'decoded',id:run,cursor,lookahead:3,step:{anchor:index,consumed:RATE*heard,fraction:.4}}});
}
push('F',1);push('C',2);push('Am',3.3);push('G',4.2);
`,session);
const line=()=>nodes.findIndex(n=>n.classList.contains('sing-line'));
assert.equal(line(),1);
vm.runInContext(`push('G',5.45);sung(2,5.7,5.4);`,session);
assert.equal(line(),1,'CTC listens but G remains authoritative at a healthy chord');
vm.runInContext(`push('G',6);push('F',6.25);push('C',6.8);`,session);
assert.equal(line(),3,'next distinct chord skips over the repeated G without a timer');
vm.runInContext(`push('G',7.4);sung(4,7.8,7.55,2);`,session);
assert.equal(line(),4,'voice realigns when a written Am is missed');
vm.runInContext(`push('F',8.4);`,session);
assert.equal(line(),5,'chord progression carries on from the voice anchor');
assert.deepEqual(ev.map(m=>m.row),[0,1,3,4,5],'it sends the same row sequence to sharing');
vm.runInContext(`run++;resetAudio();anchors(0,true,{source:'manual'});guitar.sequence.reset(0);sung(1,2.4,2.1);`,session);
assert.equal(line(),1,'voice alone controls from the first lyric when no guitar plays');
vm.runInContext(`push('Am',2.7);push('G',3.6);sung(2,3.8,3.7,1);`,session);
assert.equal(line(),1,'guitar takes over as soon as its chord locks');
vm.runInContext(`push(null,5.15);`,session);
assert.equal(line(),2,'latest recognized words take over after guitar stops');
nodes.forEach(n=>{n.dataset.singChords='G';});
vm.runInContext(`run++;resetAudio();cachedRows=null;anchors(0,true,{source:'manual'});sung(1,2.4,2.1);`,session);
assert.equal(vm.runInContext('guitar.enabled',session),false,'a chart with just one recognizable harmony relies on speech');
assert.equal(line(),1,'one unchanging chord cannot block speech indefinitely');
console.log('Default controls without a mode URL: chord-first, no repeated-chord timer, skipped chord recovery, voice only and shared row events: OK');
nodes[0].textContent=' ';
nodes[3].textContent=' ';
nodes.forEach((n,i)=>{n.dataset.singChords=['Am F C G Am','F C G Am','F C G Am','F C G Am','F C G Am','F C G'][i];});
vm.runInContext(`
run++;resetAudio();cachedRows=null;guitar.sequence.reset(0);anchors(0,true,{source:'manual'});
push('Am',.3);push('F',.6);push('C',.9);push('G',1.2);push('Am',1.5);
`,session);
assert.equal(line(),0,'the introductory chord-only row does not match the first lyric prematurely');
vm.runInContext(`push('F',1.8);push('C',2.1);push('G',2.4);push('Am',2.7);push('F',3);`,session);
assert.equal(line(),2);
vm.runInContext(`push('C',3.3);push('G',3.6);push('Am',3.9);push('F',4.2);`,session);
assert.equal(line(),3,'an instrumental line is part of the actual playback sequence');
vm.runInContext(`push('C',4.5);push('G',4.8);push('Am',5.1);push('F',5.4);push('C',5.7);push('G',6);push('Am',6.3);
guitar.tempo.reset();
guitar.tempo.confirm(1,1.8,rows());guitar.tempo.confirm(2,3,rows());guitar.tempo.confirm(4,5.4,rows());
guitar.tempo.count=2;guitar.tempo.seconds=.19;
push('D',7.9);
`,session);
assert.equal(line(),5,'a stuck follower can tentatively move ahead when it still hears changes');
assert.equal(ev.at(-1).row,4,'a local tempo guess is not broadcast as confirmed');
vm.runInContext(`push('Am',8.2);`,session);
assert.equal(line(),5,'recovering the old chord does not pull the tentative row back');
assert.equal(ev.at(-1).row,4,'do not publish an estimated row as confirmed');
vm.runInContext(`anchors(4,true,{source:'voice'});`,session);
assert.equal(line(),5,'late evidence from any automatic source does not move backwards');
vm.runInContext(`push('F',8.55);`,session);
assert.equal(line(),5,'the next real chord catches up without a backwards jump');
assert.equal(ev.at(-1).row,5,'the guessed row is shared when it is confirmed');
assert.equal(nodes[5].classList.contains('sing-estimated'),false);
vm.runInContext(`anchors(4,false,{source:'manual'});`,session);
assert.equal(line(),4,'a deliberate manual reanchor can still move backwards');
console.log('Shipped controls: chord-only sections, forward-only tentative highlight, and deliberate manual seek: OK');

nodes.forEach((n,i)=>{n.textContent=lines[i];n.dataset.singChords='F C G';});
vm.runInContext(`
run++;resetAudio();cachedRows=null;guitar.sequence.reset(0);anchors(0,true,{source:'manual'});
guitar.tempo.seconds=.24;
push('F',.4);push('C',.7);push('G',1);
function heardFragment(at,voiceAt){
 written=RATE*at;worker.onmessage({data:{type:'decoded',id:run,cursor:0,lookahead:4,step:{anchor:3,consumed:RATE*voiceAt,fragment:true}}});
}
heardFragment(1.05,1);
`,session);
assert.equal(line(),0,'a fragment never overrides chords while keeping up');
vm.runInContext(`push('G',3.44);heardFragment(3.55,3.52);`,session);
assert.equal(line(),0,'a long recognized chord keeps priority over a fragment');
vm.runInContext(`push(null,4.8);`,session);
assert.equal(line(),3,'a recent fragment recovers when the guitar actually falls away');
assert.equal(ev.at(-1).row,3,'the voice reanchor drives the same position in sharing');
vm.runInContext(`push('F',5);push('C',5.3);push('G',5.6);push('F',5.9);`,session);
assert.equal(line(),4,'a known chord resumes leadership after the voice takes over');
console.log('Shipped controls: ongoing guitar, voice fragment reanchoring after a tempo stall, chord-first resumes: OK');

const doubleCode=html.slice(html.indexOf('function wireDoubleToggle()'),html.indexOf('function wireSwipeNavigation()'));
vm.runInContext(doubleCode+'wireDoubleToggle();',session);
const clickTarget={closest:selector=>selector==='.line'?nodes[1]:null};
const send=(type,opts={})=>{
 const e={type,target:clickTarget,preventDefault(){this.defaultPrevented=true;},...opts};
 view.dispatchEvent(e);return e;
};
const runBefore=vm.runInContext('run',session);
const stopsBefore=stops,retargetsBefore=retargets;
send('click',{detail:1,pointerType:'mouse'});
tick(250);
assert.equal(line(),4,'first click of a desktop double click does not immediately select a lyric');
send('click',{detail:2,pointerType:'mouse'});
assert.equal(send('dblclick',{detail:2,pointerType:'mouse'}).defaultPrevented,true);
tick(540);
assert.equal(hidden,true);
assert.equal(line(),4);assert.equal(vm.runInContext('run',session),runBefore);
assert.equal(stops,stopsBefore);assert.ok(retargets>retargetsBefore,'recompute active scroll bounds without stopping capture');
const finger={clientX:40,clientY:75};
const touchStart=()=>send('touchstart',{touches:[finger]});
const touchEnd=()=>send('touchend',{touches:[],changedTouches:[finger]});
touchStart();tick(40);touchEnd();send('click',{detail:1,pointerType:'touch'});
tick(170);touchStart();tick(30);
assert.equal(touchEnd().defaultPrevented,true);
send('click',{detail:1,pointerType:'touch'});send('dblclick',{detail:2});
tick(550);
assert.equal(hidden,false,'touch double tap toggles just once, including a synthetic mouse event');
assert.equal(line(),4);assert.equal(vm.runInContext('run',session),runBefore);
touchStart();tick(30);touchEnd();send('click',{detail:1,pointerType:'touch'});
tick(360);assert.equal(line(),1,'one touch still selects a lyric');
const target3={closest:selector=>selector==='.line'?nodes[3]:null};
send('click',{detail:1,pointerType:'mouse',target:target3});
tick(530);assert.equal(line(),3,'one mouse click still selects a lyric');
send('click',{detail:1,pointerType:'mouse'});send('touchmove');tick(530);
assert.equal(line(),3,'moving the text cancels delayed selection');
console.log('Real header and lyric handlers: mouse and touch doubles only toggle toolbar; a single tap still reanchors: OK');

vm.runInContext(`
run++;resetAudio();cachedRows=null;guitar.sequence.reset(0);anchors(0,true,{source:'manual'});
push('F',.4);push('C',.7);push('G',1);push('G',1.8);
written=RATE*2;worker.onmessage({data:{type:'decoded',id:run,cursor:0,lookahead:4,step:{anchor:2,consumed:RATE*1.9,strong:true}}});
`,session);
assert.equal(line(),2,'unambiguous lyrics select a later row even if the guitar keeps its chord');
console.log('Shipped controls: strong sung evidence advances without waiting for guitar; held-chord guard remains: OK');

nodes.forEach((n,i)=>{n.textContent=lines[i];n.dataset.singChords=['C','F','G','G Am','C F','Am'][i];});
nodes[3].previousElementSibling={tagName:'BR'};
vm.runInContext(`
run++;resetAudio();cachedRows=null;guitar.sequence.reset(0);anchors(0,true,{source:'manual'});
push('C',.35);push('F',1.65);push('G',3.3);
`,session);
assert.equal(line(),2);
assert.equal(vm.runInContext('guitar.sequence.sharedSection(rows())',session),3,'actual DOM break is recognized');
const sungSection=()=>vm.runInContext(`
worker.onmessage({data:{type:'decoded',id:run,cursor:2,lookahead:4,step:{anchor:3,consumed:RATE*(written/RATE-.02)}}});
`,session);
vm.runInContext(`push('G',3.4);`,session);sungSection();assert.equal(line(),2,'early fragment is not enough');
vm.runInContext(`push('G',5.25);`,session);sungSection();assert.equal(line(),3,'voice can confirm a shared harmony close to the entrance');
vm.runInContext(`push('Am',5.55);push('C',5.9);`,session);
assert.equal(line(),4,'guitar continues in the new section after the voice confirms its entrance');
delete nodes[3].previousElementSibling;
nodes[3].textContent='Refrén:';nodes[3].dataset.singChords='';
nodes[4].dataset.singChords='G Am';
vm.runInContext(`cachedRows=null;`,session);
assert.equal(vm.runInContext('rows()[3].sectionStart',session),true);
assert.equal(vm.runInContext('rows()[3].barrier',session),false,'a plain chorus heading is not a hard chord barrier');
nodes[3].textContent='Mezihra:';vm.runInContext(`cachedRows=null;`,session);
assert.equal(vm.runInContext('rows()[3].barrier',session),true,'an instrumental heading retains the hard barrier');
console.log('Shipped controls: gap and chorus heading recognized; common chord hands off to nearby voice, then guitar resumes: OK');

// Feed the real microphone chunk handler with pitched, evolving audio while
// the chord recognizer/CTC deliberately miss. No elapsed wall timer is injected.
nodes.forEach((n,i)=>{n.textContent=['Na cestě','Slunce svítí','Jdu po lese','Zpívám tady','Píseň plyne','Závěr léta'][i];n.dataset.singChords='';});
vm.runInContext(`
function newFixture(){
 run++;resetAudio();cachedRows=null;anchors(0,true,{source:'manual'});guitar.sequence.reset(0);
 ready=true;worker.requests=[];
 worker.postMessage=data=>worker.requests.push(data);
}
function feed(seconds,style='phrase'){
 for(let j=0;j<Math.ceil(seconds*RATE/1024);j++){
  const block=new Float32Array(1024);
  for(let i=0;i<block.length;i++){
   const t=(written+i)/RATE,group=Math.floor(t/.48);
   const env=.037*(.22+.78*Math.exp(-4*(t%.48)));
   const f=[133,169,196,149,220][group%5];
   block[i]=style==='silence'?0:style==='hum'?.05*Math.sin(2*Math.PI*100*t):
    env*(Math.sin(2*Math.PI*f*t)+.25*Math.sin(4*Math.PI*f*t));
  }
  chunk(block,RATE,run);
  if(busy)worker.onmessage({data:{type:'decoded',id:run,step:null}});
 }
}
newFixture();
sung(1,2.4,2);sung(2,3.8,3.4,1);
feed(3.1);
`,session);
assert.equal(line(),3,'a multi-second voice recognition outage starts a local tempo recovery');
assert.equal(ev.at(-1).row,2,'estimated rows never get sent to other viewers');
vm.runInContext(`feed(12,'silence');`,session);
assert.equal(line(),3,'silence cannot progress or bank time for later');
vm.runInContext(`feed(.31);`,session);
assert.equal(line(),3,'short resumed sound does not spend the previous silence as tempo');
vm.runInContext(`feed(1.42);`,session);
assert.equal(line(),4,'recovery continues more than one row at learned tempo');
assert.equal(ev.at(-1).row,2);
assert.ok(vm.runInContext('worker.requests.some(r=>r.cursor>=2&&r.timing.rescue)',session),'CTC keeps searching near the visible row during recovery');
vm.runInContext(`feed(12);`,session);
assert.equal(line(),4,'ongoing sound without a matched chord or word cannot run through the rest of the text');
assert.equal(ev.at(-1).row,2,'a longer loss remains local');
vm.runInContext(`sung(3,written/RATE,written/RATE-.15,2);`,session);
assert.equal(line(),4,'late confirmation never rewinds the already highlighted lyric');
assert.equal(vm.runInContext('guitar.confirmed.index',session),3,'late actual words reset the recovery budget without a visual rewind');
assert.equal(ev.at(-1).row,2,'a late confirmation does not rewind a shared screen');
vm.runInContext(`sung(4,written/RATE+.08,written/RATE-.07,2);`,session);
assert.equal(line(),4);
assert.equal(nodes[4].classList.contains('sing-estimated'),false,'a live match at the predicted position confirms it');
assert.equal(ev.at(-1).row,4);
assert.equal(vm.runInContext('guitar.tempo.recovery',session),null,'confirmed syllables exit fallback');
vm.runInContext(`feed(16,'hum');`,session);
assert.equal(line(),4,'steady tonal background cannot auto-scroll');

nodes.forEach((n,i)=>{n.dataset.singChords=['C F','G Am','C G','D A','E H','F Am'][i];});
vm.runInContext(`
newFixture();
guitar.detector.reliable=true;
push('C',.55);push('F',1.14);push('G',1.74);push('Am',2.24);push('C',3.04);
guitar.detector.test=null;
feed(3);
`,session);
assert.equal(line(),3,'guitar still advances by tempo when neither recognizer can classify the sound');
vm.runInContext(`feed(1.6);`,session);
assert.equal(line(),4,'a second missed guitar row cannot stall the follower');
assert.equal(ev.at(-1).row,2);
vm.runInContext(`push('E',written/RATE+.25);`,session);
assert.equal(nodes[4].classList.contains('sing-estimated'),true,'one far chord alone is not enough to confirm the predicted row');
vm.runInContext(`push('H',written/RATE+.5);`,session);
assert.equal(line(),4);
assert.equal(nodes[4].classList.contains('sing-estimated'),false,'two distinctive chords near the prediction recover independent of the old cursor');
assert.equal(ev.at(-1).row,4);
vm.runInContext(`push('F',written/RATE+.6);`,session);
assert.equal(line(),5,'normal guitar-first following resumes');
console.log('Real capture pipeline: prolonged audio-supported recovery, silence and hum pause, CTC search, two-chord relock and no backwards movement: OK');

function repeatFixture(raws){
 nodes.forEach((n,i)=>{
  const raw=raws[i]??'';
  n.textContent=raw.replace(/\[([^\]]+)\]/g,(_,label)=>['/:',':/'].includes(label)?label:'');
  const label=[...raw.matchAll(/\[([^\]]+)\]/g)].map(m=>m[1]);
  n.dataset.singSource=raw;
  n.dataset.singChordTokens=JSON.stringify(label);
  n.dataset.singChords=label.join(' ');
 });
 vm.runInContext('newFixture();guitar.detector.reliable=true;',session);
}
const songWithRepeat=readFileSync(new URL('../songs/005-1-signalni-chinaski.pro',import.meta.url),'utf8').split('\n');
const markedLine=songWithRepeat.find(x=>x.startsWith('/:'));
assert.match(markedLine,/\[F\].*\[B\].*\[Dmi\].*:\//);
repeatFixture(['[C]Před začátkem',markedLine,'[Am]Pokračujeme pryč']);
vm.runInContext(`push('C',.4);push('F',1);push('B',1.45);push('Dmi',1.9);`,session);
assert.equal(line(),1,'first pass of actual single-line repeat');
assert.equal(ev.at(-1).visit,undefined);
vm.runInContext(`push('F',2.4);`,session);
assert.equal(line(),1,'the second pass stays on the same printed line');
assert.equal(ev.at(-1).visit,1,'confirmed second traversal is distinguishable to viewers');
vm.runInContext(`push('Am',2.7);`,session);
assert.equal(line(),1,'the next section cannot steal the first chord of a second pass');
vm.runInContext(`push('B',3);push('Dmi',3.4);push('Am',3.9);`,session);
assert.equal(line(),2,'after both written passes the following line is reachable');

repeatFixture(['Úvod písně','R: /:Mám rád víno','Moravská krev tudy proudí:/','Závěr za refrénem']);
vm.runInContext(`sung(2,1.3,1.18,0);`,session);
assert.equal(line(),0,'voice must not leap over the first repeat boundary');
vm.runInContext(`sung(1,1.55,1.4,0);sung(2,2.7,2.5,1);`,session);
assert.equal(line(),2);
vm.runInContext(`sung(5,3.8,3.5,2);`,session);
assert.equal(line(),2,'voice must not bypass the second pass');
vm.runInContext(`sung(3,3.9,3.7,2);`,session);
assert.equal(line(),1,'second entrance visibly returns to the start, using a forward logical cursor');
assert.equal(ev.at(-1).visit,1);
assert.equal(vm.runInContext('shown.index',session),3);
vm.runInContext(`sung(2,4.2,4.1,1);sung(4,4.9,4.75,3);`,session);
assert.equal(line(),2);
vm.runInContext(`sung(5,5.9,5.75,4);`,session);
assert.equal(line(),3,'after the second pass the visual cap is released');
assert.equal(vm.runInContext('rows()[shown.index].pin',session),undefined);
console.log('Real capture pipeline: one-line Chinaski repeat via chord order, multiline voice repeat, no bypass and correct shared pass: OK');


// A recurring E–H pair farther down an ordinary song must not make the
// identical pair just under the highlighted row ambiguous.
const chart=Array.from({length:14},(_,i)=>' [C][G]Řádek '+i);
chart[4]='[E][H]Tady se znovu chytí';
chart[10]='[E][H]Stejné akordy daleko';
while(nodes.length<chart.length)nodes.push({...make(),dataset:{singRow:String(nodes.length)},querySelectorAll:()=>[]});
repeatFixture(chart);
vm.runInContext(`
anchors(4,false,{estimated:true,source:'tempo',time:4});
guitar.tempo.recovery={moving:true};
push('E',4.2);push('H',4.8);
`,session);
assert.equal(line(),4);
assert.equal(ev.at(-1).row,4,'a far-away copy of a chord pair must not delay local relock on a plain chart');
assert.equal(nodes[4].classList.contains('sing-estimated'),false);
assert.equal(vm.runInContext('guitar.sequence.constructor===ChordSequence',session),true,'plain songs use the unmodified recognizer');
const plain=chart.slice(0,5);
plain[1]='{komentář bez hraných slov}';
repeatFixture(plain);
vm.runInContext(`anchors(1,true,{source:'voice',time:1});`,session);
assert.equal(line(),2);
assert.deepEqual([...geometry.at(-1)[3]],[nodes[0]],'normal scrolling uses preceding playable lines, not a non-sung heading');
assert.equal(geometry.at(-1)[4],undefined,'no repeat cap is used on ordinary charts');
console.log('Plain chart regression: nearby chord pair re-locks despite a later duplicate; previous playable row anchors scroll: OK');

vm.runInContext(`anchors(3,true,{source:'voice',time:4});`,session);
assert.deepEqual([...geometry.at(-1)[3]],[nodes[0],nodes[2],nodes[3]],'send three preceding playable lines in printed order');
repeatFixture(['[F]Před začátkem','/:[F]Jedna [C]sloka','[G]Další [C]sloka:/','[Am]Pokračování']);
vm.runInContext(`anchors(3,true,{source:'voice',time:2});`,session);
assert.deepEqual([...geometry.at(-1)[3]],[nodes[0]],'at the repeat wrap, duplicate rows must not count as earlier printed context');
repeatFixture(['[F]Tři','[C]Dva','[G]Jeden','/:[F]Jedna [C]sloka','[G]Další [C]sloka:/','[Am]Pokračování']);
vm.runInContext(`anchors(3,true,{source:'voice',time:2});`,session);
assert.deepEqual([...geometry.at(-1)[4].contextRows],nodes.slice(0,3),'actual controls pin the three lines before the repeat entrance');
const repeatStart=geometry.at(-1)[4].start;
vm.runInContext(`anchors(4,true,{source:'voice',time:3});`,session);
assert.equal(geometry.at(-1)[4].start,repeatStart,'same viewport anchor throughout the first pass');
vm.runInContext(`anchors(5,true,{source:'voice',time:4});`,session);
assert.equal(geometry.at(-1)[4],undefined,'the repeat-specific cap is removed on the second pass');
assert.equal(geometry.at(-1)[5],true,'the second pass cannot rewind the viewport');

// Feed modeled microphone audio through the shipped controls on actual chart
// openings, not a detector stub. Neither BPM metadata nor speech is needed.
const demo=[
 ['084-u-vcelina-divokej-bill',.30],
 ['048-dobre-rano-tomas-klus',.85],['152-srdce-jako-knize-rohan-richard-muller',.57],
 ['175-na-kameni-kamen-jan-nedved',.56],['178-nechte-vlajky-vlat-ales-brichta',.26]
];
const shapes={C:[48,52,55,60,64],D:[50,57,62,66],F:[41,48,53,57,60,65],G:[43,47,50,55,59],A:[45,52,57,61,64],Em:[40,47,52,55,59,64],Am:[45,52,57,60,64],Hm:[47,54,59,62,66],Dm:[50,57,62,65]};
const byId=Object.fromEntries(Object.entries(shapes).map(([label,notes])=>[guitar.chordId(label),notes]));
function pluckBlock(notes,time){
 return notes.reduce((sum,n,i)=>{
  const t=time-i*.005;
  if(t<0)return sum;
  const phase=2*Math.PI*440*2**((n-69)/12)*t;
  return sum+.046*Math.exp(-3.2*t)*(Math.sin(phase)+.28*Math.sin(phase*2)+.18*Math.sin(phase*3));
 },0);
}
function inject(samples,playing){
 const length=Math.round(samples*guitar.RATE);
 for(let start=0;start<length;start+=1024){
  const n=Math.min(length-start,1024);
  session.audio=Float32Array.from({length:n},(_,i)=>playing((start+i)/guitar.RATE));
  vm.runInContext('chunk(audio,RATE,run);',session);
 }
}
for(const [id,duration] of demo){
 const raw=readFileSync(new URL('../songs/'+id+'.pro',import.meta.url),'utf8').split(/\r?\n/).filter(x=>x.trim()&&!x.startsWith('{')).slice(0,8);
 repeatFixture(raw);
 session.location=new URL('https://bernio.cz/zpjevnicek/song.html?id=songs%2F'+id+'.pro');
 vm.runInContext(`
 guitar.detector=new ChordDetector(); ready=false; ownBpm=null;referenceBpm=null;
 globalThis.simTimes=rows().slice(0,10).flatMap(l=>l.chords);
 `,session);
 const chords=vm.runInContext('simTimes.splice(0)',session);
 assert.ok(chords.length>6&&chords.every(n=>byId[n]),id+' real chart mapped');
 const held=byId[chords[0]];
 inject(4.0,t=>pluckBlock(held,t%.37));
 assert.equal(line(),0,id+' stays on one chord even with repeated strums');
 vm.runInContext('newFixture(); ready=false;',session);
 inject(chords.length*duration+.3,t=>{
  const shape=byId[chords[Math.floor(t/duration)]];
  return shape?pluckBlock(shape,t%duration):0;
 });
 const position=vm.runInContext('guitar.sequence.row',session);
 assert.ok(position>=5,id+' follows multiple rows with the live microphone pipeline, got '+position);
}
console.log('Five real chart openings with simulated audio: acoustic following with no BPM, right through fast chords; long repeated strums stay on the same row: OK');

nodes.splice(6);nodes.forEach((n,i)=>{delete n.dataset.singSource;n.textContent=lines[i];n.dataset.singChords=['C','F','G','Am','C','F'][i];});
vm.runInContext(`
 newFixture();ready=true;listenVideo=true;
 guitar.detector.push=function(_,time){this.stable=this.vote=this.test;this.last=time;this.reliable=true;return {confirmed:true};};
 push('C',.4);push('F',.9);
`,session);
assert.equal(line(),0,'a quick chord does not pull the recording ahead of its lyric');
vm.runInContext(`sung(1,1.6,1.4);push('G',1.8);push('Am',2.2);`,session);
assert.equal(line(),1,'the sung match has priority over changing chords');
vm.runInContext(`sung(2,2.4,2.3,1);push('G',2.7);push('Am',3.3);`,session);
assert.equal(line(),2,'clear adjacent sung text still advances promptly');
vm.runInContext(`push('Am',6.5);`,session);
assert.equal(line(),3,'a held, matching chord can advance one row during a vocal gap');
vm.runInContext(`push('C',6.8);push('F',7.0);`,session);
assert.equal(line(),3,'chord fallback cannot skip ahead several lines');
console.log('YouTube microphone: voice first, sparse adjacent chord fallback, no chord sprint: OK');
