'use strict';
(() => {
const NOTE_TO_PC = {
  'C':0, 'B#':0, 'H#':0,
  'C#':1, 'DB':1,
  'D':2,
  'D#':3, 'EB':3,
  'E':4, 'FB':4,
  'F':5, 'E#':5,
  'F#':6, 'GB':6,
  'G':7,
  'G#':8, 'AB':8,
  'A':9,
  'A#':10, 'B':10, 'BB':10, 'HB':10, // Bb se často píše jako B (CZ/DE)
  'H':11, 'CB':11
};

const PC_TO_SHARP_CZ = ['C','C#','D','D#','E','F','F#','G','G#','A','B','H'];
const PC_TO_FLAT_CZ  = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','B','H']; // 11 držíme jako H

function _noteStyle(s){
  // zachovej styl: kdo zadal béčko, dostane béčko (Db/Ab/Bb…)
  return (/[b]/i.test(s)) ? 'flat' : 'sharp';
}

function _normNoteToken(token){
  // token typu "Ab" => "AB", "Db" => "DB", "C#" => "C#"
  const m = String(token || '').trim().match(/^([A-Ha-h])([#b]?)$/);
  if(!m) return null;
  return (m[1].toUpperCase() + (m[2] || '')).toUpperCase();
}

function transposeNote(n, semi){
  const norm = _normNoteToken(n);
  if(!norm) return n;

  const pc = NOTE_TO_PC[norm];
  if(pc === undefined) return n;

  const outPc = ((pc + semi) % 12 + 12) % 12;
  const style = _noteStyle(n);
  return (style === 'flat') ? PC_TO_FLAT_CZ[outPc] : PC_TO_SHARP_CZ[outPc];
}

function transposeChord(token, semi){
  // root + zbytek (+ volitelný bas)
  // např: "Abm7/Gb", "Db/F", "C#sus4", "Hmi", "B"
  const m = String(token).match(/^([A-Ha-h])([#b]?)(.*?)(?:\/([A-Ha-h])([#b]?)(.*))?$/);
  if (!m) return token;

  const rootIn = (m[1] || '') + (m[2] || '');
  const rest1  = (m[3] || '');
  const bassIn = m[4] ? ((m[4] || '') + (m[5] || '')) : null;
  const rest2  = m[6] || '';

  const rootT = transposeNote(rootIn, semi);
  const bassT = bassIn ? transposeNote(bassIn, semi) : null;

  return rootT + rest1 + (bassT ? ('/' + bassT) : '') + rest2;
}

const sectioner=globalThis.ZpjSongSections;
const doc=document;
const $=id=>doc.getElementById(id);
if(!$("options"))return;
const mk=(tag,cls='',text='')=>{const e=doc.createElement(tag);e.className=cls;e.textContent=text;return e};
const collator=new Intl.Collator('cs',{numeric:true});
const titleFor=label=>label.replace(/^Zpjěvníček/i,'Zpěvníček');
const stored=(song,mode)=>{try{return mode==='saved'?(parseInt(localStorage.getItem('zpj_song_'+song.id+'_transpose')||'0',10)||0):0;}catch{return 0;}};
const limit=()=>{
 const page=probe('music-page'),style=getComputedStyle(page);
 return page.getBoundingClientRect().height-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom);
};
const trimRows=rows=>{let start=0,end=rows.length;while(rows[start]?.kind==='gap')start++;while(end>start&&rows[end-1]?.kind==='gap')end--;return rows.slice(start,end);};
const key=rows=>rows.join('\n').replace(/[ \t]+/g,' ').replace(/ *\n */g,'\n').trim().normalize('NFC');
function chartSections(text){
  const decoded=sectioner.splitChart(text);
  const types=sectioner.chart(text).appearance.filter(x=>x?.start).map(x=>x.kind);
  return {meta:decoded.meta,sections:decoded.sections.map((s,i)=>{
    const part=({v:'verse',c:'chorus',b:'bridge',i:'instrumental'})[s.tag]||types[i]||'other';
    return {...s,part,chorus:s.tag==='c'||types[i]==='chorus'};
  })};
}
function musicRows(sections,compress){
  const rows=[];
  for(let i=0,section=0;i<sections.length;section++){
    const s=sections[i];
    const raw=key(s.lines);
    const marked=s.lines.some(l=>l.includes('/:')||l.includes(':/'));
    // Keep every sung occurrence in place. Only collapse a contiguous run
    // with an identical chord-and-word chart and no existing repeat signs.
    let count=1;
    if(compress&&s.chorus&&!marked){
      while(sections[i+count]?.chorus&&key(sections[i+count].lines)===raw)count++;
    }
    const style={part:s.part||(s.chorus?'chorus':'other'),section};
    if(i)rows.push({kind:'gap'});
    if(count>1)rows.push({kind:'marker',text:'/:',...style});
    rows.push(...s.lines.map(text=>({kind:'lyric',text,...style})));
    if(count>1)rows.push({kind:'marker',text:count===2?':/':':/  '+count+'×',...style});
    i+=count;
  }
  return trimRows(rows);
}
function lyric(row,shift){
 const line=mk('div','lyric');
 const pieces=row.text.match(/\[[^\]]+\]|[^\[]+|\[/g)||[];
 if(!pieces.some(x=>/^\[[^\]]+\]$/.test(x))){line.textContent=row.text;return line;}
 line.classList.add('has-chords');
 let chord='';
 const part=text=>{
   const seg=mk('span','seg');
   if(chord){const label=mk('b','',transposeChord(chord,shift));seg.append(label);
     // Reserve a little space for very short syllables so neighboring chord names never overlap.
     seg.style.minWidth=(Math.min(16,Math.max(1,label.textContent.length))*0.66+.20)+'em';
   }
   seg.append(doc.createTextNode(text||'\u00a0')); line.append(seg);chord='';
 };
 for(const p of pieces){
   if(/^\[[^\]]+\]$/.test(p)){if(chord)part('');chord=p.slice(1,-1);}
   else part(p);
 }
 if(chord)part('');
 return line;
}
const endRepeat=r=>r?.kind==='marker'&&r.text.startsWith(':/');
const lineCount=rows=>rows.reduce((n,r)=>n+(r.kind==='lyric'),0);
function splitChoices(rows,maximum,balance){
 const lines=lineCount(rows),minimum=Math.min(6,Math.floor(lines/2));
 let first=0;const cuts=[];
 for(let i=1;i<=maximum&&i<rows.length;i++){
   first+=rows[i-1].kind==='lyric';
   if(first<minimum||lines-first<minimum)continue;
   // A heading stays with its following line; a closing repeat mark with its prior line.
   const before=rows.slice(0,i).findLast(r=>r.kind!=='gap');
   const after=rows.slice(i).find(r=>r.kind!=='gap');
   if((before?.kind==='marker'&&!endRepeat(before))||endRepeat(after))continue;
   const stanza=rows[i-1].kind==='gap'||rows[i].kind==='gap';
   const penalty=balance?Math.abs(lines/2-first)-(stanza?2:0):(maximum-i)-(stanza?2:0);
   cuts.push({i,penalty});
 }
 return cuts.sort((a,b)=>a.penalty-b.penalty||b.i-a.i).map(x=>x.i);
}
function rowElement(row,shift){
 const node=row.kind==='lyric'?lyric(row,shift):mk('div',row.kind,row.text);
 if(row.kind!=='gap'){
   node.dataset.part=row.part;
   if(row.section%2===1)node.dataset.alternate='';
 }
 return node;
}
function songBlock(song,rows,opts={}){
 const b=mk('article','song');
 b.dataset.song=song.id;
 if(!opts.cont)b.id='song-'+song.uid;
 b.append(mk('h2','',song.bookNumber+'. '+song.title+(opts.cont?' · pokračování':'')));
 const label=song.author||'Neznámý interpret';
 b.append(mk('div','detail',label));
 if(!rows.length){
   b.append(mk('p','missing',song.reason||'V aplikaci je pouze odkaz na externí zápis.'));
   return b;
 }
 const music=mk('div','music'+(opts.density?' '+opts.density:''));
 const two=rows.filter(r=>r.kind==='lyric').length>=4;
 if(two){
   const weights=rows.map(r=>r.kind==='gap'?.45:r.kind==='marker'?.9:/\[/.test(r.text)?1.8:1);
   const midpoint=weights.reduce((a,x)=>a+x,0)/2;let first=0;let pick=1;let best=Infinity;
   for(let i=1;i<rows.length;i++){
     first+=weights[i-1];
     if(rows[i-1].kind==='marker'||endRepeat(rows[i]))continue;
     const cost=Math.abs(first-midpoint)-(rows[i-1].kind==='gap'?.9:0);
     if(cost<best){best=cost;pick=i;}
   }
   for(const chunk of [trimRows(rows.slice(0,pick)),trimRows(rows.slice(pick))]){
     const col=mk('div','column');
     for(const r of chunk)col.append(rowElement(r,song.shift));
     music.append(col);
   }
 }else{
   const col=mk('div','column');
   for(const r of rows)col.append(rowElement(r,song.shift));
   music.append(col);
 }
 b.append(music);
 return b;
}
function page(kind,n){
 const p=mk('section','page '+kind+(n%2===0?' left':' right'));
 p.dataset.page=String(n);
 const content=mk('div','page-content');
 p.append(content);
 if(kind!=='blank'&&kind!=='cover')p.append(mk('div','page-footer',String(n)));
 return p;
}
function probe(kind){const shell=page(kind,1);$('measure').replaceChildren(shell);return shell;}
function measure(block){
 const p=probe('music-page'); const c=p.firstChild;c.append(block);
 return block.getBoundingClientRect().height;
}
function tocPage(rows,n){
 const p=page('toc',n); const c=p.firstChild;
 c.append(mk('h2','',n===3?'Obsah':'Obsah · pokračování'));
 const table=mk('table','contents');
 const top=mk('thead'),header=mk('tr');
 for(const label of ['Píseň','Interpret','Číslo','Strana'])header.append(mk('th','',label));
 top.append(header);table.append(top);
 const body=mk('tbody');
 for(const song of rows){
   const tr=mk('tr'),first=mk('td'),a=mk('a','',song.title);
   tr.dataset.song=song.id;
   a.href='#song-'+song.uid;
   first.append(a);tr.append(first,mk('td','',song.author||'–'),mk('td','',String(song.bookNumber)),mk('td','',String(song.page??'888')));
   body.append(tr);
 }
 table.append(body);c.append(table);return p;
}
function makeContents(songs,height){
 const groups=[];let current=[];
 for(const s of songs){
   const test=tocPage([...current,s],groups.length+3);
   $('measure').replaceChildren(test);
   const p=test.firstChild;
   const last=p.querySelector('table');
   const used=last.getBoundingClientRect().bottom-p.getBoundingClientRect().top;
   if(used>height&&current.length){groups.push(current);current=[];}
   current.push(s);
 }
 if(current.length)groups.push(current);
 const last=groups.at(-1),prev=groups.at(-2);
 if(prev&&last.length<5&&prev.length>=10)last.unshift(...prev.splice(-(5-last.length)));
 return groups;
}
async function mapParallel(list,fn){
 let at=0;const out=[];
 await Promise.all(Array.from({length:Math.min(6,list.length)},async()=>{while(at<list.length){const i=at++;out[i]=await fn(list[i],i);}}));
 return out;
}
const sources=new Map();
async function loadEntry(song){
 if(!/^(?:songs\/)[^/]+\.(?:pro|cho)$/i.test(song.file))return {...song,sections:[],reason:'Tento notový formát není součástí tiskového výpisu.'};
 if(!sources.has(song.file)){
   const r=await fetch(song.file);
   if(!r.ok)throw new Error('Zápis „'+song.title+'“ se nepodařilo načíst.');
   sources.set(song.file,chartSections(await r.text()));
 }
 return {...song,...sources.get(song.file)};
}
function fitWholeSong(song,rows,height){
 for(const density of ['','snug','compact','dense']){
   const block=songBlock(song,rows,{density}),h=measure(block);
   if(h<=height)return {block,h,density};
 }
 return null;
}
function paginate(songs,start,height){
 const sheets=[], singles=new Map();
 const next=()=>{const p=page('music-page',start+sheets.length);sheets.push(p);return p;};
 const room={current:null,used:0};
 const gap=20;
 function get(){if(!room.current){room.current=next();room.used=0;}return room.current;}
 function add(b,h){
   const p=get();p.firstChild.append(b);room.used+=h+(room.used?gap:0);return Number(p.dataset.page);
 }
 const leave=()=>{room.current=null;room.used=0;};
 const remaining=()=>room.current?height-room.used-gap:height;
 const currentNumber=()=>Number(room.current?.dataset.page??(start+sheets.length));
 const sizeOf=b=>measure(b.cloneNode(true));
 const make=(s,rows,density,cont=false)=>songBlock(s,trimRows(rows),{density,cont});
 function maxRows(s,rows,space,density,cont){
   let lo=1,hi=rows.length,maximum=0;
   while(lo<=hi){
     const n=(lo+hi)>>1;
     if(measure(make(s,rows.slice(0,n),density,cont))<=space){maximum=n;lo=n+1;}
     else hi=n-1;
   }
   return maximum;
 }
 function spread(s,rows,space,densities,minSide=6){
   for(const density of densities){
     const maximum=maxRows(s,rows,space,density,false);
     for(const i of splitChoices(rows,maximum,true)){
       const l=trimRows(rows.slice(0,i)),r=trimRows(rows.slice(i));
       if(lineCount(l)<minSide||lineCount(r)<minSide)continue;
       const first=make(s,l,density),second=make(s,r,density,true);
       const h1=measure(first);
       if(h1>space)continue;
       const h2=measure(second);
       if(h2<=height)return {first,second,h1,h2};
     }
   }
   return null;
 }
 function alignEven(){
   leave();
   if(currentNumber()%2===0)return;
   const previous=sheets.at(-1),content=previous?.firstChild,last=content?.lastElementChild;
   const saved=last?.id?singles.get(last.dataset.song):null;
   if(saved&&content.childElementCount>1){
     // Move the final whole song to the facing page, keeping the catalogue order.
     const h=sizeOf(last);
     add(last,h);
     saved.song.page=Number(room.current.dataset.page);
     leave();
     return;
   }
   if(saved&&content.childElementCount===1&&lineCount(saved.rows)>=24){
     // Fill the otherwise empty facing page with meaningful lines, without
     // adding paper or making this preceding song require a page turn.
     const plan=spread(saved.song,saved.rows,height,[saved.density],10);
     if(plan){
       content.replaceChildren(plan.first);
       add(plan.second,plan.h2);
       singles.delete(last.dataset.song);
       leave();
       return;
     }
   }
   const blank=page('blank',currentNumber());
   blank.dataset.reason='facing-spread';
   sheets.push(blank);
 }
 for(const s of songs){
   const rows=musicRows(s.sections,true);
   const whole=fitWholeSong(s,rows,height);
   if(whole){
     if(whole.h>remaining())leave();
     s.page=add(whole.block,whole.h);
     singles.set(s.id,{song:s,rows,density:whole.density});
     continue;
   }
   const densities=['snug','compact','dense'];
   // A two-page song starts left even if that means ending an earlier page.
   let plan=null;
   if(room.current&&currentNumber()%2===0&&remaining()>=height*.32)
     plan=spread(s,rows,remaining(),densities);
   if(!plan){
     alignEven();
     plan=spread(s,rows,height,densities);
   }
   if(plan){
     s.page=add(plan.first,plan.h1);
     leave();
     add(plan.second,plan.h2);
     continue;
   }
   // Exceptional charts genuinely longer than a spread also begin on the left.
   const density='snug';
   let left=rows,cont=false;
   while(left.length){
     const space=remaining();
     if(cont){
       const tail=make(s,left,density,true),h=measure(tail);
       if(h<=space){add(tail,h);break;}
     }
     const maximum=maxRows(s,left,space,density,cont);
     const size=splitChoices(left,maximum,false).find(i=>measure(make(s,left.slice(0,i),density,cont))<=space)??maximum;
     if(!size)throw new Error('Zápis „'+s.title+'“ se nevejde na A5.');
     const segment=make(s,left.slice(0,size),density,cont);
     const n=add(segment,measure(segment));
     if(!cont)s.page=n;
     left=trimRows(left.slice(size));cont=true;
     if(left.length)leave();
   }
 }
 return sheets;
}
let catalog=[];
let editor;
function showEdition(){
 const b=$('book-choice').value,s=$('edition');
 if(!b||!editor){s.hidden=true;return;}
 const data=editor.forExport(b);
 s.hidden=!data.modified;
 s.textContent=data.modified?'Výběr pro export: '+data.title+' · '+data.songs.length+' písní':'';
}
function coverPage(title,photo){
 const cover=page('cover',1),art=mk('div','cover-art');
 art.append(mk('h2','',title));
 if(photo){const img=mk('img','cover-picture');img.alt='Obrázek na obálce';img.src=photo;art.append(img);}
 cover.firstChild.append(art);
 return cover;
}
function status(text,error=false){const s=$('status');s.setAttribute('role',error?'alert':'status');s.textContent=text;}
function setDirty(){$('pages').replaceChildren();$('print').disabled=$('download').disabled=true;}
async function prepare(e){
 e.preventDefault();setDirty();
 const book=$('book-choice').value,mode=$('pitch-choice').value;
 doc.body.classList.toggle('no-binding',!$('binding').checked);
 const ctrls=[...$('options').querySelectorAll('select,button,input')];ctrls.forEach(c=>c.disabled=true);
 status('Připravuji náhled…');
 try{
   const edition=editor.forExport(book);
   const chosen=edition.songs;
   if(!chosen.length)throw new Error('Tento zpěvník neobsahuje žádné písně.');
   const songs=await mapParallel(chosen,(row,i)=>loadEntry({...row,uid:i+1,bookNumber:i+1,shift:stored(row,mode)}));
   await Promise.all([doc.fonts.load('400 10pt SongPrint'),doc.fonts.load('700 10pt SongPrint')]);
   const height=limit()-2;
   const ordered=[...songs].sort((a,b)=>collator.compare(a.title,b.title)||collator.compare(a.author||'',b.author||'')||a.bookNumber-b.bookNumber);
   const parts=makeContents(ordered,height);
   const firstNeedsSpread=!fitWholeSong(songs[0],musicRows(songs[0].sections,true),height);
   const afterContents=3+parts.length;
   const start=afterContents+(firstNeedsSpread?afterContents%2:(afterContents%2===0?1:0));
   const cover=coverPage(edition.title,edition.photo);
   if(edition.photo)await cover.querySelector('img').decode();
   const sheetList=paginate(songs,start,height);
   const front=[cover,page('blank',2),...parts.map((p,i)=>tocPage(p,i+3))];
   if(front.length+1<start)front.push(page('blank',start-1));
   $('pages').replaceChildren(...front,...sheetList);
   const missing=songs.filter(s=>!s.sections.length).length;
   status(`${songs.length} písní · ${front.length+sheetList.length} stran A5.`+(missing?` U ${missing} písní nemá aplikace samotný zápis. V náhledu jsou označené.`:''));
 }catch(err){status(err.message||'Náhled se nepodařilo připravit.',true);}
 finally{ctrls.forEach(c=>c.disabled=false);$('print').disabled=$('download').disabled=!$('pages').childElementCount;$('measure').replaceChildren();}
}
$('options').addEventListener('submit',prepare);
$('book-choice').addEventListener('change',()=>{setDirty();showEdition();status('');});
$('edit-songs').addEventListener('click',()=>editor?.open($('book-choice').value));
$('pitch-choice').addEventListener('change',setDirty);
$('binding').addEventListener('change',setDirty);
const lineOption=$('section-lines'),shadeOption=$('section-shading');
const styleKey='zpj-book-print-style';
function applySectionStyle(save=false){
 doc.body.classList.toggle('no-section-lines',!lineOption.checked);
 doc.body.dataset.sectionShade=shadeOption.value;
 if(save){try{localStorage.setItem(styleKey,JSON.stringify({lines:lineOption.checked,shade:shadeOption.value}));}catch{}}
}
try{
 const previous=JSON.parse(localStorage.getItem(styleKey));
 if(typeof previous?.lines==='boolean')lineOption.checked=previous.lines;
 if([...shadeOption.options].some(o=>o.value===previous?.shade))shadeOption.value=previous.shade;
}catch{}
applySectionStyle();
for(const el of [lineOption,shadeOption])el.addEventListener('change',()=>applySectionStyle(true));
function fitPreview(){
 doc.documentElement.style.setProperty('--preview-zoom',Math.min(1,(window.innerWidth-24)/(148*96/25.4)));
}
window.addEventListener('resize',fitPreview);
fitPreview();
$('download').addEventListener('click',async()=>{
 if($('download').disabled)return;
 const title=editor.forExport($('book-choice').value).title;
 const buttons=[...$('options').querySelectorAll('button,select,input')];
 buttons.forEach(x=>x.disabled=true);
 const text=$('status').textContent;
 status('Vytvářím PDF…');
 try{
   // Freeze scale for reading the exact A5 page coordinates; the preview remains on screen.
   $('pages').classList.add('pdf-measure');
   await Promise.all([doc.fonts.load('400 10pt SongPrint'),doc.fonts.load('700 10pt SongPrint')]);
   const data=await ZpjBookPDF.make([...$('pages').children],title);
   const url=URL.createObjectURL(new Blob([data],{type:'application/pdf'}));
   const a=mk('a');
   a.href=url;
   a.download=title.replace(/[^\p{L}\p{N} _.-]/gu,'')+'-A5.pdf';
   doc.body.append(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(url),120000);
   status(text);
 }catch(e){status(e.message||'PDF se nepodařilo vytvořit. Zkus tlačítko Tisknout.',true);}
 finally{$('pages').classList.remove('pdf-measure');buttons.forEach(x=>x.disabled=false);}
});
$('print').addEventListener('click',()=>{if(!$('print').disabled)window.print();});
fetch('data/songs.json').then(r=>{if(!r.ok)throw Error('Zpěvníky se nepodařilo načíst.');return r.json();}).then(rows=>{
 catalog=rows;
 editor=ZpjBookEditor.create(()=>catalog,{titleFor,collator,onSave:persistent=>{
   setDirty();showEdition();
   status(persistent?'Úpravy uloženy. Připrav nový náhled.':'Úpravy platí v tomto okně. Prohlížeč je nemohl uložit pro příště.');
 }});
 const unique=[...new Set(rows.flatMap(r=>Object.keys(r.books||{})))].sort(collator.compare);
 for(const label of unique){const o=mk('option','',titleFor(label));o.value=label;$('book-choice').append(o);}
 const selected=new URLSearchParams(location.search).get('book');
 if(unique.includes(selected))$('book-choice').value=selected;
 $('preview').disabled=$('edit-songs').disabled=$('book-choice').disabled=!unique.length;
 showEdition();
 if(!unique.length)status('V katalogu nejsou žádné zpěvníky.',true);
}).catch(err=>status(err.message,true));
})();
