const tidy=value=>String(value??'').normalize('NFC').toLocaleLowerCase('cs')
 .replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim();
const fold=value=>value.normalize('NFD').replace(/\p{M}/gu,'');
const compact=value=>value.replace(/ /g,'');
const fields=value=>{const exact=tidy(value);return {exact,folded:fold(exact)};};

export function lyricText(chordPro){
 let skip=false;
 return tidy(chordPro.split(/\r?\n/).flatMap(line=>{
  if(/^\s*\{(?:start_of_(?:tab|grid)|sot|sog)\b/i.test(line)){skip=true;return [];}
  if(/^\s*\{(?:end_of_(?:tab|grid)|eot|eog)\b/i.test(line)){skip=false;return [];}
  if(skip||/^\s*(?:\{|https?:\/\/)/i.test(line))return [];
  // ChordPro uses inline brackets, often inside a sung word.
  return [line.replace(/\[[^\]\n]*\]/g,'').replace(/\{[^}\n]*\}/g,'').replace(/\/:|:\//g,' ')];
 }).join(' '));
}

export function asLyricsIndex(entries){
 const lyrics=new Map();
 if(entries&&typeof entries==='object'&&!Array.isArray(entries)){
  for(const [key,value] of Object.entries(entries)){
   if(typeof value==='string')lyrics.set(key,{exact:value,folded:fold(value)});
  }
 }
 return lyrics;
}

function titleScore(exact,loose,query){
 if(exact===query.exact)return 0;
 if(exact.startsWith(query.exact+' '))return 1;
 if(exact.includes(query.exact))return 2;
 if(loose===query.folded)return 3;
 if(loose.startsWith(query.folded+' '))return 4;
 if(loose.includes(query.folded))return 5;
 if(compact(loose).includes(compact(query.folded)))return 6;
 return Infinity;
}

// A transposition of two adjacent letters is one typo, just like
// insertion, omission or replacement. Do not compare against the lyrics.
function typoDistance(a,b){
 let twoBack,previous=Array.from({length:b.length+1},(_,i)=>i);
 for(let i=1;i<=a.length;i++){
  const row=[i];
  for(let j=1;j<=b.length;j++){
   row[j]=Math.min(previous[j]+1,row[j-1]+1,previous[j-1]+Number(a[i-1]!==b[j-1]));
   if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])row[j]=Math.min(row[j],twoBack[j-2]+1);
  }
  twoBack=previous;previous=row;
 }
 return previous[b.length];
}

function similarTitle(title,needle,maxEdits=null){
 const words=title.split(' ');
 let best=0;
 for(let i=0;i<words.length;i++){
  let candidate='';
  for(let j=i;j<words.length;j++){
   candidate+=compact(words[j]);
   if(maxEdits!==null){
    if(candidate.length>needle.length+maxEdits)break;
    if(candidate.length<needle.length-maxEdits)continue;
   }
   const distance=typoDistance(needle,candidate);
   const length=Math.max(needle.length,candidate.length);
   if(maxEdits===null||distance<=maxEdits&&distance*5<=length)best=Math.max(best,1-distance/length);
  }
 }
 return best;
}

export function searchSongs(songs,term,{lyrics,book='',compare=()=>0}={}){
 const query=fields(term);
 const results=[],suggestions=[],unmatched=[];
 const needle=compact(query.folded);
 // Avoid approximating catalog numbers, short fragments and entire verses.
 const maxEdits=/^\p{L}{5,48}$/u.test(needle)?Math.min(3,Math.floor(needle.length/5)):0;
 for(const song of songs){
  if(book&&!Object.prototype.hasOwnProperty.call(song.books??{},book))continue;
  if(!query.exact){results.push({song,rank:0});continue;}
  const title=fields(song.title);
  let rank=titleScore(title.exact,title.folded,query);
  if(!Number.isFinite(rank)){
   const author=fields(song.author);
   const nums=[song.number,book?song.books?.[book]:null].filter(n=>n!=null).map(String);
   if(author.exact.includes(query.exact)||nums.includes(query.exact))rank=10;
   else if(author.folded.includes(query.folded)||nums.some(x=>x.includes(query.exact)))rank=11;
   else {
    const text=lyrics?.get(song.file);
    if(text?.exact.includes(query.exact))rank=20;
    else if(text?.folded.includes(query.folded))rank=21;
   }
  }
  if(Number.isFinite(rank))results.push({song,rank});
  else if(maxEdits){
   const similarity=similarTitle(title.folded,needle,maxEdits);
   if(similarity)suggestions.push({song,similarity});
   else unmatched.push({song,title:title.folded});
  }
 }
 results.sort((a,b)=>a.rank-b.rank||compare(a.song,b.song));
 suggestions.sort((a,b)=>b.similarity-a.similarity||compare(a.song,b.song));
 if(results.length||suggestions.length)return {songs:[...results,...suggestions.slice(0,5)].map(x=>x.song),fallback:false};
 // Only relax the threshold when the ordinary search is empty; show all
 // equally close titles instead of filling the list with weaker guesses.
 let best=0,ties=[];
 for(const {song,title} of unmatched){
  const similarity=similarTitle(title,needle);
  if(!similarity)continue;
  if(similarity>best+1e-12){best=similarity;ties=[song];}
  else if(Math.abs(similarity-best)<=1e-12)ties.push(song);
 }
 return {songs:ties.sort(compare),fallback:ties.length>0};
}

export function rankSongs(songs,term,options){
 return searchSongs(songs,term,options).songs;
}

export function bindSearchClear(input,button,update){
 const refresh=()=>{
  button.hidden=input.value.length===0;
  update(input.value);
 };
 const clear=()=>{input.value='';input.focus();refresh();};
 input.addEventListener('input',refresh);
 input.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&input.value){e.preventDefault();e.stopPropagation();clear();}
 });
 button.addEventListener('click',clear);
 return refresh;
}
