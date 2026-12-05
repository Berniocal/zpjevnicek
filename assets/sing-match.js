/* Local matching of short recognized snippets to the lyric lines of this song. */
export function words(raw){
 return String(raw??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().match(/[\p{L}\p{N}]+/gu)??[];
}
const editOne=(a,b)=>{
 if(a===b)return true;
 if(a.length<5||b.length<5||Math.abs(a.length-b.length)>1)return false;
 let i=0,j=0,n=0;
 while(i<a.length&&j<b.length){
  if(a[i]===b[j]){i++;j++;continue;}
  if(++n>1)return false;
  if(a.length>=b.length)i++;
  if(b.length>=a.length)j++;
 }
 return n+Math.abs((a.length-i)-(b.length-j))<=1;
};
function bestFragment(a,b){
 let prev=new Array(b.length+1).fill(0), highest={score:0,run:0,span:0};
 for(let i=1;i<=a.length;i++){
  const row=new Array(b.length+1).fill(0);
  for(let j=1;j<=b.length;j++){
   const exact=a[i-1]===b[j-1],similar=exact||editOne(a[i-1],b[j-1]);
   if(!similar)continue;
   row[j]=prev[j-1]+(exact?1:0.62);
   const length=Math.min(i,j);
   const fragmentScore=row[j];
   if(fragmentScore>highest.score)highest={score:fragmentScore,run:Math.ceil(fragmentScore),span:length};
  }
  prev=row;
 }
 return highest.score;
}
export function findLine(lines,transcript,cursor=-1){
 const heard=words(transcript).slice(-24);
 if(heard.length<2)return null;
 const useful=heard.filter(t=>t.length>=4).length;
 if(useful<2&&heard.length<4)return null;
 const score=(line,i)=>{
  const single=bestFragment(line,heard);
  const a=lines[i-1]??[];
  const previous=a.length?bestFragment([...a.slice(-5),...line.slice(0,8)],heard)-Math.min(3,a.length):0;
  let points=Math.max(single,previous);
  // A two-word match must cover the whole short line, not merely two common words.
  if(points<2.6&&!(points>=2&&line.length===2&&line.every(w=>w.length>=4)))return null;
  let edge=Infinity;
  for(let k=heard.length-1;k>=0;k--)if(line.some(w=>editOne(w,heard[k]))){edge=heard.length-1-k;break;}
  if(edge>6)return null;
  return {i,points,total:points+Math.min(points/Math.max(3,line.length),1)*0.45-edge*.24};
 };
 const hits=lines.map((l,i)=>score(l,i)).filter(Boolean);
 if(!hits.length)return null;
 const band=cursor<0?hits.filter(x=>x.i<=8):hits.filter(x=>x.i>=cursor&&x.i<=cursor+7);
 const rank=a=>a.sort((x,y)=>y.total-x.total||x.i-y.i);
 let top=rank(band)[0];
 const far=rank(hits.filter(x=>cursor<0?x.i>8:x.i>cursor+7));
 if(!top||far[0]?.points>=top.points+2){
  if(!far[0]||far[0].points<4||far[1]?.total>=far[0].total-.35)return null;
  top=far[0];
 }
 if(cursor>=0&&top.i<=cursor)return null;
 return top.i;
}
