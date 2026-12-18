import {SING_LOOKAHEAD,normalizeLookahead} from './sing-window.js';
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
function align(line,frames,{fragment=false,fromStart=false,recover=false}={}){
 const n=line.length+1;if(n<(fragment?4:5))return null;
 const lineLetters=line.replace(/ /g,'').length;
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
    const candidate={score:gain+Math.max(0,start),letters:len+(start>0?seed.letters:0),pieces:1+(start>0?seed.pieces:0),edge:t,last:key,begin:start>0?seed.begin:at,firstFrame:start>0?seed.firstFrame:t};
    const end=at+tok.text.length;
    if(!next[end]||candidate.score>next[end].score)next[end]=candidate;
    const minLetters=recover?5:fragment?Math.min(7,Math.max(3,Math.ceil(lineLetters*.46))):Math.min(10,Math.max(6,line.trim().length*.62));
    const wholeShort=fragment&&lineLetters<=4&&candidate.begin<=1&&end===line.length&&candidate.letters===lineLetters&&tok.loss<.35;
    const fullWord=at===0||line[at]===' '||line[at-1]===' ';
   const endsWord=end===line.length||line[end]===' ';
   const distinctWord=fragment&&candidate.pieces===1&&len>=6&&fullWord&&endsWord&&tok.loss<.35;
   const uniqueWord=distinctWord||(fragment&&candidate.pieces===1&&len>=4&&len>=lineLetters*.72&&tok.loss<.4);
    if((!distinctWord&&candidate.letters<minLetters)||(!(uniqueWord||wholeShort)&&candidate.pieces<(fragment?2:3))||candidate.score<(wholeShort?2.45:fragment?3.2:4.2))continue;
    if(fromStart&&candidate.begin>2)continue;
    const lag=frames.length-1-candidate.edge;
    if(lag>(fragment?25:24))continue;
    const rank=Math.min(14,candidate.score)+Math.min(2,candidate.letters/line.length*2)-lag*.26;
    if(!best||rank>best.rank)best={...candidate,rank,lag,end};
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

// A nearby match can advance on a fragment. A recovery across a missed line
// needs more distinct evidence and must not be a repetition of an earlier line.
export function stepFromCtc(data,frameCount,rawLabels,lines,cursor,afterFrame=0,repeatPrimed=false,lookahead=SING_LOOKAHEAD,rescue=false){
 if(cursor<0||cursor>=lines.length-1||!frameCount||data.length!==frameCount*rawLabels.length)return null;
 const blank=rawLabels.indexOf('<blk>');if(blank<0)return null;
 const after=Math.max(0,Math.min(frameCount,Math.ceil(afterFrame)));
 const frames=candidates(data,frameCount,rawLabels.map(tokenValue),blank).slice(after);
 const neighborhood=lines.slice(cursor,cursor+1+normalizeLookahead(lookahead)).map(normalizedLine);
 const cleanRows=neighborhood.map(line=>line.replace(/ /g,''));
 const hits=neighborhood.map((line,i)=>align(line,frames,{fragment:true,fromStart:i===1&&line===neighborhood[0]}));
 const matches=[];
 for(let i=1;i<hits.length;i++){
  const h=hits[i];if(!h)continue;
  const repeatsCurrent=i===1&&neighborhood[0]===neighborhood[1];
  const far=i>SING_LOOKAHEAD;
  if(i>1&&!far&&(h.letters<7||h.pieces<2||h.score<5.4||h.lag>20||cleanRows.slice(0,i).includes(cleanRows[i])))continue;
  if(far){
   const fullShort=cleanRows[i].length>=7&&cleanRows[i].length<=10&&h.begin<=1&&h.letters===cleanRows[i].length;
   if(cleanRows.slice(0,i).includes(cleanRows[i])||h.lag>14||h.pieces<2||h.letters<(fullShort?7:12)||h.score<(fullShort?5.8:6.8))continue;
  }
  if(!repeatsCurrent){
   const section=neighborhood[i].slice(h.begin).replace(/ /g,'').slice(0,h.letters);
   const rival=hits.slice(0,i).some(prior=>prior&&prior.edge>=h.edge-2&&prior.firstFrame<=h.edge&&prior.rank>=h.rank-(i===1?.5:.8));
   const shared=cleanRows.slice(0,i).some(old=>section.length>=3&&old.includes(section)&&(far||h.pieces===1||h.letters<(i===1?10:13)));
   // Recovery must not choose arbitrarily between two distant refrains.
   const laterRival=far&&hits.slice(i+1).some(later=>later&&Math.abs(later.edge-h.edge)<=2&&later.rank>=h.rank-.8);
   if(rival||shared||laterRival)continue;
  }
  matches.push({i,h,repeatsCurrent,far,rank:h.rank-(far?i*.12:(i-1)*1.05)});
 }
 matches.sort((a,b)=>Number(a.far)-Number(b.far)||b.rank-a.rank||a.i-b.i);
 const hit=matches[0];
 if(!hit&&rescue){
  // Use only distinctive recent fragments nearby, and never decide between
  // two rows that contain the same fragment (e.g. a repeated chorus).
  const fragments=[];
  for(let i=1;i<Math.min(neighborhood.length,5);i++){
   const h=align(neighborhood[i],frames,{fragment:true,recover:true});
   const key=cleanRows[i];
   if(!h||h.pieces<2||h.letters<5||h.score<4.4||h.lag>15)continue;
   const start=neighborhood[i].slice(0,h.begin).replace(/ /g,'').length;
   const section=neighborhood[i].slice(h.begin,h.end).replace(/ /g,'');
   if(section!==key.slice(start,start+h.letters)||section.length<5||cleanRows.some((row,j)=>j!==i&&row.includes(section)))continue;
   if(hits.some((other,j)=>j!==i&&other&&other.edge>=h.edge-2&&other.firstFrame<=h.edge&&other.rank>=h.rank-.6))continue;
   fragments.push({i,h,rank:h.rank-(i-1)*.35});
  }
  fragments.sort((a,b)=>b.rank-a.rank);
  const match=fragments[0];
  if(match&&(!fragments[1]||match.rank-fragments[1].rank>=.65))
   return {anchor:cursor+match.i,edge:after+match.h.edge,fragment:true};
 }
 if(!hit)return null;
 const checked=neighborhood[hit.i].slice(0,hit.h.begin).replace(/ /g,'').length+hit.h.letters;
 const fraction=Math.min(1,checked/Math.max(1,cleanRows[hit.i].length));
 const span=neighborhood[hit.i].slice(hit.h.begin,hit.h.end).replace(/ /g,'');
 // A complete, distinctive short *next* line is strong evidence too.
 // Keep stricter thresholds for partial words and longer forward jumps.
 const shortComplete=hit.i===1&&cleanRows[hit.i].length>=6&&cleanRows[hit.i].length<=9&&
  hit.h.begin<=1&&hit.h.end===neighborhood[hit.i].length&&hit.h.letters===cleanRows[hit.i].length&&
  hit.h.pieces>=2&&hit.h.score>=5.4&&hit.h.lag<=9;
 const longDistinct=hit.i<=4&&hit.h.letters>=10&&hit.h.pieces>=3&&hit.h.lag<=12&&hit.h.score>=7.7;
 const strong=!hit.repeatsCurrent&&(shortComplete||longDistinct)&&
  span.length-hit.h.letters<=1&&!cleanRows.some((row,j)=>j!==hit.i&&row.includes(span))&&
  !matches.slice(1).some(rival=>Math.abs(rival.h.edge-hit.h.edge)<=4&&rival.rank>=hit.rank-.8);
 return {anchor:hit.repeatsCurrent&&!repeatPrimed?null:cursor+hit.i,repeatPrimed:true,edge:after+hit.h.edge,fraction,strong};
}
