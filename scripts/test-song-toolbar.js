import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('../song.html',import.meta.url),'utf8');
const toolbar=html.slice(html.indexOf('id="controls-cp"'),html.indexOf('id="sing-controls"'));
const ordered=['down','transposeValue','up','fontDown','fontValue','fontUp','settingsModeBtn','tuner-open'];
assert.deepEqual([...toolbar.matchAll(/id="([^"]+)"/g)].map(m=>m[1]).filter(x=>ordered.includes(x)),ordered);
for(const [id,label] of [['down','T−'],['up','T+'],['fontDown','A−'],['fontUp','A+']]){
 assert.match(toolbar,new RegExp('id="'+id+'"[^>]*>'+label.replace('+','\\+')+'</button>'));
}
assert.equal((html.match(/id="tuner-open"/g)??[]).length,1);
const start=html.indexOf("render(); document.getElementById('transposeValue').textContent = trans;");
const end=html.indexOf("const settingsModeBtn = document.getElementById('settingsModeBtn');",start);
const elem={};
const state=vm.createContext({
 document:{getElementById:id=>elem[id]??={}},
 CURRENT_SCALE:1,trans:0,CP_TRANS:0,render(){},
 setScale(){},saveTranspose(){},saveFont(){}
});
vm.runInContext(html.slice(start,end),state);
assert.equal(elem.transposeValue.textContent,0);
assert.equal(elem.fontValue.textContent,'1.00');
elem.down.onclick();assert.equal(elem.transposeValue.textContent,-1);
elem.up.onclick();elem.up.onclick();assert.equal(elem.transposeValue.textContent,1);
elem.fontUp.onclick();assert.equal(elem.fontValue.textContent,'1.10');
elem.fontDown.onclick();elem.fontDown.onclick();assert.equal(elem.fontValue.textContent,'0.90');
for(let i=0;i<60;i++)elem.fontDown.onclick();assert.equal(elem.fontValue.textContent,'0.50');
for(let i=0;i<60;i++)elem.fontUp.onclick();assert.equal(elem.fontValue.textContent,'3.00');
console.log('Compact T-/T+ and A-/A+ labels, centered live values, arithmetic and final tuner position: OK');
assert.match(html,/\.cp-group \+ \.cp-group\{[^}]*border-inline-start:1px solid/);
assert.match(html,/#controls-cp :is\(\.cp-control,#sing-options>summary\)\{[^}]*border:0;[^}]*color:var\(--chordColor\)/);
assert.match(html,/id="toggleChords"[^>]+aria-pressed="true"[^>]*>\s*<span class="cp-toggle-icon"/);
assert.match(html,/id="sing-toggle"[^>]+aria-labelledby="sing-label"[^>]*>\s*<span class="cp-toggle-icon"/);
assert.match(html,/class="cp-control" id="tuner-open"[\s\S]*?stroke-width="2\.6"/);
const visibility=html.slice(html.indexOf('function applyChordVisibility()'),html.indexOf('/* --- resize/orientation'));
const pressed=[];
const chordControls=vm.createContext({HIDE_CHORDS:false,document:{
 querySelector:()=>({classList:{add(){},remove(){}}}),
 getElementById:()=>({setAttribute:(key,value)=>pressed.push([key,value])})
}});
vm.runInContext(visibility+'applyChordVisibility();HIDE_CHORDS=true;applyChordVisibility();',chordControls);
assert.deepEqual(pressed,[['aria-pressed','true'],['aria-pressed','false']]);
console.log('Flat control groups, divider, shared toggle indicators and chord visibility state: OK');

assert.match(html,/\.cp-toggle-icon::before\{content:'❌'\}/);
assert.match(html,/\[aria-pressed=true\] > \.cp-toggle-icon::before\{content:'✅'\}/);
