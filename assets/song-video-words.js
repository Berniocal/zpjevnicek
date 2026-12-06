const tokenRX=/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu;
const vocalWeight=word=>{
 const groups=word.toLowerCase().match(/[aeiouyáéěíóúůýäô]+/g)?.length||1;
 return groups + Math.min(.55,word.length*.035);
};
export function wordPlan(text){
 const words=[...text.matchAll(tokenRX)].map(m=>({from:m.index,to:m.index+m[0].length,weight:vocalWeight(m[0])}));
 let total=0;
 for(const word of words){word.offset=total;total+=word.weight;}
 return {words,total};
}
export function wordAt(plan,seconds,start,end,explicit){
 if(!plan.words.length||seconds<start)return -1;
 if(Array.isArray(explicit)&&explicit.length===plan.words.length&&explicit.every((t,i,a)=>Number.isFinite(t)&&t>=0&&(i===0||t>=a[i-1]))){
  let i=-1;
  while(i+1<explicit.length&&start+explicit[i+1]<=seconds)i++;
  return i;
 }
 const position=Math.max(0,Math.min(1,(seconds-start)/Math.max(.15,end-start)))*plan.total;
 let i=0;
 while(i+1<plan.words.length&&plan.words[i+1].offset<=position)i++;
 return i;
}
export function phraseEnd(cue,nextCue,wordCount){
 const span=nextCue?nextCue[0]-cue[0]:Infinity;
 const nominal=Math.max(1.6,Math.min(8.5,wordCount*.85));
 return cue[0]+(span<=11?Math.max(.16,span):nominal);
}
export function makeWordDisplay(doc){
 const stored=new WeakMap();
 let painted=[];
 const clear=()=>{for(const node of painted)node.classList.remove('video-word-current');painted=[];};
 const register=row=>{
  const saved=stored.get(row);
  if(saved)return saved;
  const lyric=[...row.querySelectorAll('.ly')].filter(el=>!el.closest('.ch-only'));
  const roots=lyric.length?lyric:row.querySelector('.seg')?[]:[row];
  const textNodes=[];
  let text='';
  for(const root of roots){
   const walker=doc.createTreeWalker(root,4);
   for(let node=walker.nextNode();node;node=walker.nextNode()){
    textNodes.push({node,from:text.length});
    text+=node.data;
   }
  }
  const plan=wordPlan(text), target=plan.words.map(()=>[]);
  for(const {node,from} of textNodes){
   const to=from+node.data.length,frag=doc.createDocumentFragment();
   let offset=0,used=false;
   for(const [i,w] of plan.words.entries()){
    if(w.to<=from)continue;
    if(w.from>=to)break;
    const a=Math.max(0,w.from-from),b=Math.min(node.data.length,w.to-from);
    if(a>offset)frag.append(doc.createTextNode(node.data.slice(offset,a)));
    const part=doc.createElement('span');part.className='video-word';
    part.textContent=node.data.slice(a,b);frag.append(part);target[i].push(part);offset=b;used=true;
   }
   if(!used)continue;
   if(offset<node.data.length)frag.append(doc.createTextNode(node.data.slice(offset)));
   node.replaceWith(frag);
  }
  const entry={plan,target};stored.set(row,entry);return entry;
 };
 return {
  plan(row){return register(row).plan;},
  mark(row,index){
   const next=register(row).target[index]||[];
   if(next===painted)return;
   clear();painted=next;
   for(const node of painted)node.classList.add('video-word-current');
  },clear
 };
}
export function followVideoScroll(win,view){
 let desired=null,position=null,id=0,prev=0;
 const reduced=win.matchMedia?.('(prefers-reduced-motion: reduce)');
 const step=time=>{
  id=0;if(desired===null)return;
  const dt=prev?Math.min(.045,(time-prev)/1000):1/60;prev=time;
  if(position===null)position=view.scrollTop;
  const delta=desired-position, limit=(Math.abs(delta)>150?320:100)*dt;
  const movement=Math.sign(delta)*Math.min(limit,Math.abs(delta)*Math.min(1,dt*6));
  position=Math.abs(delta)<.25?desired:position+movement;
  view.scrollTop=position;
  if(position!==desired)id=win.requestAnimationFrame(step);
  else prev=0;
 };
 return {
  set(value){
   desired=Math.max(0,Math.min(view.scrollHeight-view.clientHeight,value));
   if(reduced?.matches){view.scrollTop=desired;position=desired;return;}
   if(!id&&Math.abs(view.scrollTop-desired)>.25){position=view.scrollTop;id=win.requestAnimationFrame(step);}
  },
  stop(){desired=null;position=null;prev=0;if(id)win.cancelAnimationFrame(id);id=0;}
 };
}
