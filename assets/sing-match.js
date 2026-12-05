import {SING_LOOKAHEAD,normalizeLookahead} from './sing-window.js';
/* Match approximate Czech words in order; the freshest credible phrase wins. */
export function words(raw){
 return String(raw??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().match(/[\p{L}\p{N}]+/gu)??[];
}
const editOne=(a,b)=>{
 if(a===b)return true;
 if(a.length<5||b.length<5)return false;
 const [short,long]=a.length<=b.length?[a,b]:[b,a];
 if(long.length-short.length<=2&&(long.startsWith(short)||long.endsWith(short)))return true;
 if(long.length-short.length>1)return false;
 let i=0,j=0,n=0;
 while(i<a.length&&j<b.length){
  if(a[i]===b[j]){i++;j++;continue;}
  if(++n>1)return false;
  if(a.length>=b.length)i++;
  if(b.length>=a.length)j++;
 }
 return n+Math.abs((a.length-i)-(b.length-j))<=1;
};
const empty={score:0,matched:0,strong:0,edge:-1};
const omit=(cell,cost)=>cell.score>cost?{...cell,score:cell.score-cost}:empty;
const pick=(a,b)=>a.score>b.score? a : b;
function bestLine(line,heard,isNear,shortWord=false){
 const prev=new Array(heard.length+1).fill(empty);
 let best=null, old=prev;
 for(const word of line){
  const row=new Array(heard.length+1).fill(empty);
  for(let j=1;j<=heard.length;j++){
   const h=heard[j-1],exact=h===word,close=exact||editOne(word,h);
   const from=old[j-1];
   const aligned=close?{score:from.score+(exact?(word.length>3?1.12:.9):.7),matched:from.matched+1,strong:from.strong+(word.length>=4),edge:j-1}:omit(from,.8);
   const cell=pick(aligned,pick(omit(old[j],.64),omit(row[j-1],.72)));
   row[j]=cell;
   if(!close||cell!==aligned)continue;
   const lag=heard.length-1-cell.edge;
   const goodShort=line.length<=3&&cell.matched===line.length&&(cell.strong>=2||(shortWord&&line.length===1&&word.length>=3&&exact));
   const goodNear=isNear && ((cell.matched>=3 && cell.strong>=1 && cell.score>=1.8)||(cell.matched>=2 && cell.strong>=2 && cell.score>=1.75 && lag<=2));
   const goodAnywhere=cell.matched>=4 && cell.strong>=2 && cell.score>=3.0;
   if(lag>6||!(goodShort||goodNear||goodAnywhere))continue;
   const rank=Math.min(cell.score,5.5)+.46*Math.min(1,cell.matched/line.length)-lag*.90;
   if(!best||rank>best.rank)best={...cell,rank,lag};
  }
  old=row;
 }
 return best;
}
export function findLine(lines,transcript,cursor=-1){
 const heard=words(transcript).slice(-24);
 if(heard.length<2)return null;
 const hits=[];
 for(let i=Math.max(0,cursor);i<lines.length;i++){
  const near=cursor<0?i<8:i<=cursor+6;
  const best=bestLine(lines[i],heard,near);
  if(!best)continue;
  if(!near&&(best.matched<4||best.strong<2||best.lag>3))continue;
  const distance=cursor<0?i:i-cursor;
  hits.push({...best,i,rank:best.rank-(near?distance*.062:.70)});
 }
 hits.sort((a,b)=>b.rank-a.rank||a.i-b.i);
 const hit=hits[0];if(!hit||hit.i===cursor)return null;
 // For repeated refrains preserve position unless a newer part of the snippet resolves the tie.
 if(cursor>=0&&hits.some(x=>x.i===cursor&&x.edge===hit.edge&&x.rank>=hit.rank-.20))return null;
 return hit.i;
}


// Whisper windows may include a recent fragment rather than a whole sentence.
// Near ambiguous repetitions stay put; a skipped row needs several clear words.
export function stepFromTranscript(lines,transcript,cursor,repeatPrimed=false,lookahead=SING_LOOKAHEAD){
 if(cursor<0||cursor>=lines.length-1)return null;
 const heard=words(transcript).slice(-24);
 if(!heard.length)return null;
 const rows=lines.slice(cursor,cursor+1+normalizeLookahead(lookahead));
 const text=rows.map(tokens=>tokens.join(' '));
 const hits=rows.map(row=>bestLine(row,heard,true,true));
 const matches=[];
 for(let i=1;i<hits.length;i++){
  const hit=hits[i];if(!hit)continue;
  if(i>1&&(hit.matched<2||hit.strong<2||hit.score<2||hit.lag>3||text.slice(0,i).includes(text[i])))continue;
  const far=i>SING_LOOKAHEAD;
  if(far&&(hit.matched<3||hit.strong<2||hit.score<3||hit.lag>2))continue;
  if(far&&text.slice(0,i).some(old=>{
   const tail=heard.slice(Math.max(0,hit.edge-hit.matched+1),hit.edge+1);
   return tail.length>=3&&old.includes(tail.join(' '));
  }))continue;
  const repeated=i===1&&text[0]===text[1];
  const rival=hits.slice(0,i).some(prior=>prior&&prior.edge>=hit.edge-1&&prior.rank>=hit.rank-(i===1?.24:.42));
  const laterRival=far&&hits.slice(i+1).some(later=>later&&Math.abs(later.edge-hit.edge)<=1&&later.rank>=hit.rank-.42);
  if(!repeated&&(rival||laterRival))continue;
  matches.push({i,repeated,far,rank:hit.rank-(far?i*.065:(i-1)*.52)});
 }
 matches.sort((a,b)=>Number(a.far)-Number(b.far)||b.rank-a.rank||a.i-b.i);
 const hit=matches[0];
 return hit?{anchor:hit.repeated&&!repeatPrimed?null:cursor+hit.i,repeatPrimed:true}:null;
}
