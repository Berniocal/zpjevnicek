import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const js=readFileSync('assets/book-print-a5-v6.js','utf8');
const range=(start,end)=>js.slice(js.indexOf(start),js.indexOf(end));
const source=readFileSync('song.html','utf8');
const context={};
vm.createContext(context);
vm.runInContext(range('const NOTE_TO_PC','const sectioner')+
 range('const trimRows','function chartSections')+
 range('function musicRows','function lyric')+
 range('const endRepeat','function rowElement')+
 'globalThis.rules={transposeChord,musicRows,splitChoices};',context);
const original={};vm.createContext(original);
vm.runInContext(source.slice(source.indexOf('const NOTE_TO_PC'),source.indexOf('/* --- Parser + render --- */'))+';globalThis.shift=transposeChord;',original);
test('tisk používá české akordy a stejnou transpozici jako otevřená píseň',()=>{
 for(const chord of ['B','H','N.C.','C/E','G#mi','Bb7/Db','Em7','D#dim'])for(let semi=-24;semi<=24;semi++)
   assert.equal(context.rules.transposeChord(chord,semi),original.shift(chord,semi));
 assert.equal(context.rules.transposeChord('C',-121),'H');
});
test('nenahrazuje refrén odkazem a zkrátí jen sousední identické refrény',()=>{
 const chorus={chorus:true,lines:['[C]Ahoj','[G]Znovu']};
 const different={chorus:true,lines:['[D]Ahoj','[G]Znovu']};
 const sections=[{lines:['[Am]Sloka']},chorus,{lines:['[F]Druhá sloka']},chorus,chorus,different];
 const plain=context.rules.musicRows(sections,false), compact=context.rules.musicRows(sections,true);
 assert.equal(plain.filter(x=>x.text==='[C]Ahoj').length,3);
 assert.equal(compact.filter(x=>x.text==='[C]Ahoj').length,2);
 assert.equal(compact.filter(x=>x.text==='[D]Ahoj').length,1);
 assert.equal(compact.filter(x=>x.text==='/:').length,1);
 assert.equal(compact.filter(x=>x.text===':/').length,1);
 const idx=compact.findIndex(x=>x.text==='/:');
 assert.equal(compact[idx+1].text,'[C]Ahoj');
 assert.equal(compact[idx+2].text,'[G]Znovu');
 assert.equal(compact[idx+3].text,':/');
 const thrice=context.rules.musicRows([chorus,chorus,chorus],true);
 assert.equal(thrice.filter(x=>x.text==='[C]Ahoj').length,1);
 assert.equal(thrice.at(-1).text,':/  3×');
});
test('offline balík obsahuje tisk a PDF knihovny, nepoužívá cizí CDN',()=>{
 const sw=readFileSync('sw.js','utf8');
 for(const key of ['export.html','assets/book-access.js','assets/book-print-a5-v6.js','assets/book-print-a5-v4.css','assets/book-editor-a5-v5.js','assets/book-editor-a5-v5.css','assets/book-section-style-a5-v6.css','assets/book-pdf/render-a5-v6.js','assets/book-pdf/pdf-lib-1.17.1.min.js','assets/book-pdf/fontkit-1.1.1.min.js','assets/book-pdf/OpenSans-Regular.ttf','assets/book-pdf/OpenSans-Bold.ttf'])
   assert(sw.includes(key)&&readFileSync(key).length>0);
 const html=readFileSync('export.html','utf8');
 for(const path of ['book-print-a5-v6.js','book-print-a5-v4.css','book-pdf/render-a5-v6.js'])assert(html.includes(path));
 assert(!html.includes('assets/book-print.js'));
 assert.match(readFileSync('assets/book-print-a5-v4.css','utf8'),/@page\{size:A5 portrait/);
});
test('zlom netrhá označení refrénu a nenechá osamocený zbytek',()=>{
 const rows=Array.from({length:25},(_,i)=>({kind:'lyric',text:String(i)}));
 rows.splice(10,0,{kind:'gap'},{kind:'marker',text:'/:'});
 rows.splice(20,0,{kind:'marker',text:':/'});
 const cuts=Array.from(context.rules.splitChoices(rows,rows.length-1,true));
 assert(cuts.length);
 assert(!cuts.includes(12),'do not separate the heading from the lyric');
 assert(!cuts.includes(20),'do not leave the closing repeat marker on the next page');
 for(const cut of cuts){
   assert(rows.slice(0,cut).filter(x=>x.kind==='lyric').length>=6);
   assert(rows.slice(cut).filter(x=>x.kind==='lyric').length>=6);
 }
 assert(Math.abs(rows.slice(0,cuts[0]).filter(x=>x.kind==='lyric').length-12.5)<=1);
});
test('už označený refrén nedostane dvojité /: a :/',()=>{
 const chorus={chorus:true,lines:['/:[C]Ahoj','[G]Znovu:/']};
 const rows=context.rules.musicRows([chorus,chorus],true);
 assert.equal(rows.filter(x=>x.text?.includes('/:')).length,2);
 assert.equal(rows.filter(x=>x.text?.includes(':/')).length,2);
 assert.equal(rows.filter(x=>x.kind==='marker').length,0);
 assert(plainNoHeading());
 function plainNoHeading(){return context.rules.musicRows([{chorus:true,lines:['[C]Ahoj']}],true).every(x=>x.kind!=='marker');}
});

test('části drží podbarvení i přes rozdělení do sloupců a shodný opakovaný oddíl má jeden odstín',()=>{
 const verse={part:'verse',lines:['[C]Verse']};
 const chorus={part:'chorus',chorus:true,lines:['[G]Repeated']};
 const bridge={part:'bridge',lines:['[D]Transition']};
 const rows=context.rules.musicRows([verse,chorus,chorus,bridge],true);
 assert.deepEqual(Array.from(rows.filter(x=>x.kind!=='gap'),x=>[x.kind,x.part,x.section]),[
  ['lyric','verse',0],['marker','chorus',1],['lyric','chorus',1],['marker','chorus',1],['lyric','bridge',2]
 ]);
});
