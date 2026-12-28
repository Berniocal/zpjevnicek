import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const storage=new Map([['zpj_chordColor','#ab1234'],['zpj_chordScale','1.2'],['transpose','3']]);
function start(){
  const root={dataset:{},style:{setProperty(k,v){this[k]=v}}};
  const meta={setAttribute(k,v){this[k]=v}};
  const listeners={};
  const window={addEventListener(k,f){listeners[k]=f},dispatchEvent(){}};
  runInNewContext(read('assets/theme-v1.js'),{
    document:{documentElement:root,querySelector:()=>meta},window,Event,
    localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)}
  });
  return {theme:window.ZPJTheme,root,meta,listeners};
}
let {theme,root,meta,listeners}=start();
assert.equal(theme.mode,'dark'); // no saved setting => original theme
assert.equal(theme.chordColor,'#ab1234');
theme.setMode('light');
assert.equal(root.dataset.zpjTheme,'light');
assert.equal(meta.content,'#f5f7fb');
assert.equal(theme.chordColor,'#166534');
theme.setChordColor('#123456');
theme.setMode('dark');
assert.equal(theme.chordColor,'#ab1234');
theme.setMode('light');
assert.equal(theme.chordColor,'#123456');
({theme,root,meta,listeners}=start());
assert.equal(theme.mode,'light');
assert.equal(root.style['--chordColor'],'#123456');
storage.set('zpj_theme','dark');listeners.storage({key:'zpj_theme'});
assert.equal(theme.mode,'dark');
assert.equal(theme.chordColor,'#ab1234');
theme.reset();
assert.equal(theme.mode,'dark');
assert.equal(theme.chordColor,'#22c55e');
assert.equal(storage.get('zpj_chordColor_light'),'#166534');
assert.equal(storage.get('zpj_chordScale'),'1.2');
assert.equal(storage.get('transpose'),'3');
theme.setMode('unknown');assert.equal(theme.mode,'dark');
for(const f of ['index.html','song.html','sw.js'])for(const asset of ['theme-v1.js','theme-v1.css'])assert.ok(read(f).includes(asset),f+' missing '+asset);
assert.ok(read('sw.js').includes("CACHE_DYNAMIC = `zpj-dyn-v1`"));
console.log('Day/night preferences, existing chord color, separate palettes, cross-tab updates and cached assets: OK');
