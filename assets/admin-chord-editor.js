/* Ultimate Guitar-style editing view. Canonical songs stay in ChordPro. */
const tokenRE=/^(?:[A-H][#b♯♭]?(?:(?:m(?:aj|min|i|oll)?|min|dim|aug|sus|add|dur|ø|°|\+)?[0-9]*(?:\([#b0-9a-z]+\))?)(?:\/[A-H][#b♯♭]?)?|N\.?C\.?)$/i;
const isToken=value=>tokenRE.test(value)&&/^[A-HN]/.test(value);
const bracket=/\[([^\[\]\n]+)\]/g;
const section=/^\s*(?:\[(verse|chorus|bridge|intro|outro|solo)(?:\s+\d+)?\]|\((verse|chorus|bridge|intro|outro|solo)(?:\s+\d+)?\))\s*$/i;
function columns(s){
 let col=0;return Array.from(s,c=>{
  if(c==='\t'){let k=4-col%4;col+=k;return ' '.repeat(k);}
  col++;return c;
 }).join('');
}
export function chordRow(raw){
 const line=columns(raw??'');
 const marks=[...line.matchAll(/\S+/g)];
 return marks.length&&marks.every(x=>isToken(x[0]))?marks.map(x=>({token:x[0],at:x.index})):null;
}
const isDirective=s=>/^\s*\{[^}]*\}\s*$/.test(s)||section.test(s);
const hasInline=s=>[...s.matchAll(bracket)].some(m=>isToken(m[1]));
const isProtect=s=>s.startsWith('\\');
export function chordProToUG(text){
 const result=[];
 for(const raw of String(text).replace(/\r/g,'').split('\n')){
  if(isDirective(raw)){result.push(section.test(raw)?'\\'+raw:raw);continue;}
  let at=0,lyric='',above='',valid=!raw.includes('\t')&&!isProtect(raw);
  for(const m of raw.matchAll(bracket)){
   lyric+=raw.slice(at,m.index);at=m.index+m[0].length;
   if(!isToken(m[1])||(above&&lyric.length<=above.length)){valid=false;break;}
   above+=' '.repeat(lyric.length-above.length)+m[1];
  }
  lyric+=raw.slice(at);
  if(valid&&above&&lyric.trim()&&!chordRow(lyric)&&!isDirective(lyric)&&!isProtect(lyric)){
   result.push(above,lyric);
  }else if(chordRow(raw)||isProtect(raw)){
   // A bare chord-looking lyric (e.g. a line containing only “A”) is text.
   result.push('\\'+raw);
  }else result.push(raw);
 }
 return result.join('\n');
}
function merge(marks,lyric){
 let out='',start=0;
 for(const {at,token} of marks){
  const pos=Math.min(lyric.length,at);
  out+=lyric.slice(start,pos)+'['+token+']';start=pos;
 }
 return out+lyric.slice(start);
}
export function ugToChordPro(text){
 const lines=String(text).replace(/\r/g,'').replace(/\[ch\]\s*([^\[]+?)\s*\[\/ch\]/gi,(_m,t)=>'['+t.trim()+']').split('\n');
 const result=[];
 for(let i=0;i<lines.length;i++){
  const line=lines[i], label=line.match(section);
  if(isProtect(line)){result.push(line.slice(1));continue;}
  if(label){result.push('{comment: '+(label[1]||label[2]).toLowerCase()+'}');continue;}
  const marks=chordRow(line);
  if(!marks){result.push(line);continue;}
  const next=lines[i+1];
  if(next?.trim()&&!chordRow(next)&&!isDirective(next)&&!hasInline(next)){
   const lyric=isProtect(next)?next.slice(1):next;
   result.push(merge(marks,columns(lyric)));i++;
  }else result.push(merge(marks,' '.repeat(marks.at(-1).at)));
 }
 return result.join('\n');
}
export function lyricLengthForEditor(line,format){
 if(isDirective(line)||(format==='ug'&&!isProtect(line)&&chordRow(line)))return 0;
 return Array.from((format==='ug'&&isProtect(line)?line.slice(1):line).replace(bracket,'')).length;
}
