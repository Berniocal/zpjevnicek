/* Subsequence CTC alignment against known song lines. A token may cover
   multiple letters; their segmentation is decided from the acoustics. */
const NEG=-1e9;
export function normalizedLine(text){
 return ' '+String(text).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}
function tokenValue(raw){
 return raw.startsWith('<')?'':(raw.startsWith('▁')?' ':'')+raw.replace(/^▁/,'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'');
}
function candidates(probs,frames,labels,blank){
 const out=[],cols=labels.length;
 for(let f=0;f<frames;f++){
  const start=f*cols;const best=[];let peak=probs[start+blank];
  for(let id=0;id<cols;id++){
   if(id===blank||!labels[id])continue;
   const val=probs[start+id];if(!Number.isFinite(val))continue;
   peak=Math.max(peak,val);
   if(best.length>=5&&best.at(-1).val>=val)continue;
   best.push({id,val,text:labels[id]});best.sort((a,b)=>b.val-a.val);if(best.length>5)best.pop();
  }
  out.push({strong:best[0]?.val>probs[start+blank]-1,items:best.filter(c=>c.val>=peak-3.1).map(c=>({...c,loss:peak-c.val}))});
 }
 return out;
}
function align(line,frames){
 const n=line.length+1;if(n<5)return null;
 let prev=new Array(n).fill(null),best=null;
 const memo=new Map();
 for(let t=0;t<frames.length;t++){
  const f=frames[t],next=prev.map(x=>!x?null:{...x,score:x.score-(f.strong?.29:.012)});
  for(const tok of f.items){
   const key=tok.id;
   const starts=memo.get(key)??[];
   if(!memo.has(key)){
    for(let i=0;i<line.length;i++)if(line.startsWith(tok.text,i))starts.push(i);
    memo.set(key,starts);
   }
   for(const at of starts){
    const len=tok.text.trim().length;if(!len)continue;
    const gain=Math.min(3.2,len*.8+.4)-tok.loss*.67;if(gain<=0)continue;
    let seed=null,start=NEG;
    for(let skipped=0;skipped<=2;skipped++){
     const x=prev[at-skipped];if(!x||x.last===key&&x.edge===t-1)continue;
     const val=x.score-1.08*skipped;if(val>start){seed=x;start=val;}
    }
    const candidate={score:gain+Math.max(0,start),letters:len+(start>0?seed.letters:0),pieces:1+(start>0?seed.pieces:0),edge:t,last:key};
    const end=at+tok.text.length;
    if(!next[end]||candidate.score>next[end].score)next[end]=candidate;
    if(candidate.letters<Math.min(10,Math.max(6,line.trim().length*.62))||candidate.pieces<3||candidate.score<4.2)continue;
    const lag=frames.length-1-candidate.edge;
    if(lag>24)continue;
    const rank=Math.min(14,candidate.score)+Math.min(2,candidate.letters/line.length*2)-lag*.26;
    if(!best||rank>best.rank)best={...candidate,rank,lag};
   }
  }
  prev=next;
 }
 return best;
}
export function lineFromCtc(data,frameCount,rawLabels,lines,cursor=-1){
 if(data.length!==frameCount*rawLabels.length)return null;
 const blank=rawLabels.indexOf('<blk>');if(blank<0)return null;
 const frames=candidates(data,frameCount,rawLabels.map(tokenValue),blank);
 const hits=[];
 const first=Math.max(0,cursor),last=Math.min(lines.length,first+12);
 for(let i=first;i<last;i++){
  const hit=align(normalizedLine(lines[i]),frames);if(!hit)continue;
  const near=i<=first+5;
  if(!near&&(hit.letters<14||hit.pieces<5||hit.lag>12))continue;
  hits.push({...hit,i,rank:hit.rank-(i-first)*.12-(near?0:1.2)});
 }
 hits.sort((a,b)=>b.rank-a.rank||a.i-b.i);
 const hit=hits[0];if(!hit||hit.i===cursor)return null;
 if(cursor>=0&&hits.some(x=>x.i===cursor&&x.edge===hit.edge&&x.rank>=hit.rank-.5))return null;
 return hit.i;
}
