import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const js=readFileSync('assets/book-print.js','utf8');
const range=(start,end)=>js.slice(js.indexOf(start),js.indexOf(end));
const source=readFileSync('song.html','utf8');
const context={};
vm.createContext(context);
vm.runInContext(range('const NOTE_TO_PC','const sectioner')+
 range('const trimRows','function chartSections')+
 range('function musicRows','function lyric')+
 'globalThis.rules={transposeChord,musicRows};',context);
const original={};vm.createContext(original);
vm.runInContext(source.slice(source.indexOf('const NOTE_TO_PC'),source.indexOf('/* --- Parser + render --- */'))+';globalThis.shift=transposeChord;',original);
test('tisk používá české akordy a stejnou transpozici jako otevřená píseň',()=>{
 for(const chord of ['B','H','N.C.','C/E','G#mi','Bb7/Db','Em7','D#dim'])for(let semi=-24;semi<=24;semi++)
   assert.equal(context.rules.transposeChord(chord,semi),original.shift(chord,semi));
 assert.equal(context.rules.transposeChord('C',-121),'H');
});
test('zkrátí pouze shodný refrén včetně shodných akordů',()=>{
 const chorus={chorus:true,lines:['[C]Ahoj','[G]Znovu']};
 const different={chorus:true,lines:['[D]Ahoj','[G]Znovu']};
 const sections=[chorus,{lines:['[Am]Sloka']},chorus,different];
 const plain=context.rules.musicRows(sections,false), compact=context.rules.musicRows(sections,true);
 assert.equal(plain.filter(x=>x.text==='[C]Ahoj').length,2);
 assert.equal(compact.filter(x=>x.text==='[C]Ahoj').length,1);
 assert.equal(compact.filter(x=>x.text==='[D]Ahoj').length,1);
 assert(compact.some(x=>x.text==='Refrén  /:'));
 assert(compact.some(x=>x.text===':/'));
 assert(compact.some(x=>x.text==='Refrén'));
});
test('offline balík obsahuje tisk a PDF knihovny, nepoužívá cizí CDN',()=>{
 const sw=readFileSync('sw.js','utf8');
 for(const key of ['export.html','assets/book-access.js','assets/book-print.js','assets/book-print.css','assets/book-pdf/render.js','assets/book-pdf/pdf-lib-1.17.1.min.js','assets/book-pdf/fontkit-1.1.1.min.js','assets/book-pdf/OpenSans-Regular.ttf','assets/book-pdf/OpenSans-Bold.ttf'])
   assert(sw.includes(key)&&readFileSync(key).length>0);
 assert.match(readFileSync('assets/book-print.css','utf8'),/@page\{size:A5 portrait/);
});
