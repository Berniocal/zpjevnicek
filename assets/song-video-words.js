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
// A fallback for a recording with no aligned rows. This is generated
// on-device from the score and the player duration, and is never persisted.
export function estimateVideoRows(lines,duration){
 if(!Number.isFinite(duration)||duration<6)return {rows:[],end:0};
 const weighted=lines.flatMap(({text='',chordCount=0,sectionStart=false},i)=>{
  const plan=wordPlan(text);
  if(!plan.words.some(w=>/\p{L}/u.test(text.slice(w.from,w.to)))&&!chordCount)return [];
  const weight=plan.words.length
   ?1+Math.min(3,Math.sqrt(plan.total)*.68)
   :1.15+Math.min(1.7,chordCount*.32);
  return [[i,weight,sectionStart]];
 });
 if(!weighted.length)return {rows:[],end:0};
 const chordOnly=entry=>!String(lines[entry[0]].text??'').trim()&&lines[entry[0]].chordCount>0;
 const start=chordOnly(weighted[0])?0:Math.min(5,duration*.035);
 const end=duration-(chordOnly(weighted.at(-1))?0:Math.min(4,duration*.025));
 const unit=weighted.reduce((sum,[,weight,section],i)=>sum+weight+(i&&section ? .45 : 0),0);
 let spent=0;
 const rows=weighted.map(([row,weight,section],i)=>{
  if(i&&section)spent+=.45;
  const seconds=start+(end-start)*spent/unit;
  spent+=weight;
  return [seconds,row];
 });
 return {rows,end};
}
export function chordsForWord(chords,plan,index){
 const word=plan.words[index];if(!word)return [];
 const from=plan.words[index-1]?.to??0;
 return chords.filter(c=>c.offset>=from&&c.offset<word.to);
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
export function wordPosition(plan,seconds,start,end,explicit){
 const index=wordAt(plan,seconds,start,end,explicit);
 if(index<0)return {index,fraction:0};
 const span=Math.max(.15,end-start);
 const timed=Array.isArray(explicit)&&explicit.length===plan.words.length&&explicit.every((t,i,a)=>Number.isFinite(t)&&t>=0&&(i===0||t>=a[i-1]));
 const a=timed?start+explicit[index]:start+span*plan.words[index].offset/plan.total;
 const b=timed&&index+1<explicit.length?start+explicit[index+1]:
   index+1<plan.words.length?start+span*plan.words[index+1].offset/plan.total:end;
 return {index,fraction:Math.max(0,Math.min(1,(seconds-a)/Math.max(.06,b-a)))};
}
export function chordAt(offsets,position){
 let index=-1;
 for(let i=0;i<offsets.length;i++){
  if(offsets[i]>position)break;
  index=i;
 }
 return index;
}
export function phraseEnd(cue,nextCue,wordCount){
 const span=nextCue?nextCue[0]-cue[0]:Infinity;
 const nominal=Math.max(1.6,Math.min(8.5,wordCount*.85));
 return cue[0]+(span<=11?Math.max(.16,span):nominal);
}
export function makeWordDisplay(doc){
 const stored=new WeakMap();
 let displayed=null, painted=-1;
 const clear=()=>{
  if(displayed)for(const parts of displayed.target)for(const node of parts){
   node.classList.remove('video-word-current','video-word-played');
   node.style.removeProperty('--video-word-fill');
  }
  displayed=null;painted=-1;
 };
 const register=row=>{
  const saved=stored.get(row);
  if(saved)return saved;
  const lyric=[...row.querySelectorAll('.ly')].filter(el=>!el.closest('.ch-only'));
  const chords=[];
  let offset=0;
  for(const seg of row.querySelectorAll('.seg')){
   const change=seg.querySelector('.ch');
   if(change&&/^[A-H]/.test(change.textContent.trim()))chords.push({node:change,offset});
   if(!seg.classList.contains('ch-only'))offset+=seg.querySelector('.ly')?.textContent.length??0;
  }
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
  const entry={plan,target,chords};stored.set(row,entry);return entry;
 };
 return {
  plan(row){return register(row).plan;},
  chords(row){return register(row).chords;},
  mark(row,index,fraction=0){
   const entry=register(row);
   if(entry!==displayed){clear();displayed=entry;}
   if(index!==painted){
    for(const [i,parts] of entry.target.entries())for(const node of parts){
     node.classList.toggle('video-word-current',i===index);
     node.classList.toggle('video-word-played',i<index);
    }
    painted=index;
   }
   const parts=entry.target[index]||[],total=parts.reduce((n,node)=>n+node.textContent.length,0);
   let remaining=fraction*total;
   for(const node of parts){
    const len=node.textContent.length;
    node.style.setProperty('--video-word-fill',(100*Math.min(1,Math.max(0,remaining/len))).toFixed(1)+'%');
    remaining-=len;
   }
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
  const delta=desired-position, limit=(82+Math.min(238,Math.abs(delta)*.64))*dt;
  const movement=Math.sign(delta)*Math.min(limit,Math.abs(delta)*Math.min(1,dt*6));
  position=Math.abs(delta)<.25?desired:position+movement;
  view.scrollTo({top:position,behavior:"instant"});
  if(position!==desired)id=win.requestAnimationFrame(step);
  else prev=0;
 };
 return {
  set(value){
   desired=Math.max(0,Math.min(view.scrollHeight-view.clientHeight,value));
   if(reduced?.matches){view.scrollTo({top:desired,behavior:"instant"});position=desired;return;}
   if(!id&&Math.abs(view.scrollTop-desired)>.25){position=view.scrollTop;id=win.requestAnimationFrame(step);}
  },
  stop(){desired=null;position=null;prev=0;if(id)win.cancelAnimationFrame(id);id=0;}
 };
}
