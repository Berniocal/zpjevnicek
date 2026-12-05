/* Reference spectra from rodriler/isolated-guitar-chords (CC BY 4.0).
   Usage: node scripts/calibrate-guitar-spectra.js /path/to/data --write
   Evaluate on the separate Test split (no --write to keep the current file).
   ffmpeg is needed for calibration only, not for the browser. */
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {ChordDetector,CHORD_SAMPLES,CHORD_HOP,chordId} from '../assets/sing-guitar.js';
import {GUITAR_TEMPLATES} from '../assets/sing-guitar-templates.js';
const directory=process.argv[2];
if(!directory)throw Error('Supply the local Train/Test folders');
const trackId=label=>label==='Noise'?null:chordId(label.replace(/^B(?=m?$)/,'H'));
const ff=filename=>execFileSync('ffmpeg',['-v','error','-i',filename,'-t','12','-ac','1','-ar','16000','-f','f32le','pipe:1'],{maxBuffer:2**21});
const energy=data=>data.reduce((e,x)=>e+x*x,0)/data.length;
function excerpts(filename){
 const buf=ff(filename), samples=new Float32Array(buf.buffer,buf.byteOffset,buf.byteLength/4);
 const windows=[];
 for(let i=0;i+CHORD_SAMPLES<=samples.length;i+=CHORD_HOP){
  const window=samples.subarray(i,i+CHORD_SAMPLES);
  const power=energy(window);if(power>.000003)windows.push({window,power});
 }
 const top=Math.max(0,...windows.map(x=>x.power));
 const active=windows.filter(x=>x.power>=top*.1);
 // Spread observations across the recording rather than only testing the loudest attack.
 const n=Math.min(active.length,10);
 const offsets=Array.from({length:n},(_,i)=>Math.floor(i*(active.length-1)/Math.max(1,n-1)));
 return offsets.map(i=>active[i].window);
}
function get(split){
 const dir=path.join(directory,split);
 return fs.readdirSync(dir).sort().flatMap(label=>fs.readdirSync(path.join(dir,label)).sort().filter(f=>f.endsWith('.wav'))
  .map(f=>({label,id:trackId(label),windows:excerpts(path.join(dir,label,f))})));
}
function prototype(features){
 if(!features.length)return null;
 const vector=features[0].map((_,i)=>features.reduce((sum,f)=>sum+f[i],0)/features.length);
 for(const start of [0,12]){
  const n=Math.hypot(...vector.slice(start,start+12))||1;
  for(let i=start;i<start+12;i++)vector[i]=+(vector[i]/n).toFixed(4);
 }
 return vector;
}
function evaluate(templates,test){
 const d=new ChordDetector(templates);
 const tally={recordings:test.length,good:0,rejected:0,wrong:0,noiseWindows:0,noiseAccepted:0};
 for(const {id,windows} of test)for(const w of windows){
  const predicted=d.classify(w);
  if(id===null){tally.noiseWindows++;if(predicted!==null)tally.noiseAccepted++;}
  else if(predicted===null)tally.rejected++;
  else if(predicted===id)tally.good++;
  else tally.wrong++;
 }
 return tally;
}
let templates=GUITAR_TEMPLATES;
if(process.argv.includes('--write')){
 const base=new ChordDetector([]);
 templates=get('Train').filter(x=>x.id!==null).flatMap(({id,windows})=>{
  const reference=prototype(windows.map(w=>base.features(w)?.profile).filter(Boolean));
  return reference?[[id,reference]]:[];
 });
 assert.equal(new Set(templates.map(t=>t[0])).size,24,'all chord classes must be represented');
}
const test=get('Test');
assert.equal(new Set(test.map(t=>t.id)).size,25,'require all chord classes and noise in the held-out split');
const baseline=evaluate([],test),calibrated=evaluate(templates,test);
console.log(JSON.stringify({templates:templates.length,baseline,calibrated},null,2));
assert.ok(calibrated.good>baseline.good,'spectral templates should recover previously unrecognized chords');
assert.ok(calibrated.wrong-baseline.wrong<calibrated.good-baseline.good,'recovered correct chords must outnumber newly mistaken ones');
assert.ok(calibrated.noiseAccepted<=baseline.noiseAccepted,'reject background noise');
if(process.argv.includes('--write')){
 fs.writeFileSync(new URL('../assets/sing-guitar-templates.js',import.meta.url),
  `/* Compact derived spectra, not audio. Source: rodriler/isolated-guitar-chords, CC BY 4.0.
   https://huggingface.co/datasets/rodriler/isolated-guitar-chords/tree/07371b25b9cdd830638c4ffd5ed8b8a150d7f696
   https://creativecommons.org/licenses/by/4.0/ */\nexport const GUITAR_TEMPLATES=[\n${templates.map(row=>'  '+JSON.stringify(row)).join(',\n')}\n];\n`);
}
