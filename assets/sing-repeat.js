import {ChordSequence} from './sing-guitar.js';

// A printed ChordPro line can contain several logical lines. Markers stay in
// the rendered song, but are never sent as words or chord names to a recognizer.
export function repeatParts(raw,transposed=[]){
 let plain='',prev=0,n=0;
 const chords=[];
 for(const m of raw.matchAll(/\[([^\]]+)\]/g)){
  plain+=raw.slice(prev,m.index);
  const chord=(transposed[n++]??m[1]).trim();
  if(chord==='/:'||chord===':/')plain+=chord;
  else chords.push({offset:plain.length,chord});
  prev=m.index+m[0].length;
 }
 plain+=raw.slice(prev);
 const markers=[...plain.matchAll(/\/:|:\/(?!\/)/g)];
 if(!markers.length)return null;
 const parts=[];let from=0,c=0;
 for(const mark of markers){
  const closing=mark[0]===':/',end=mark.index+(closing?2:0),labels=[];
  while(c<chords.length&&chords[c].offset<end)labels.push(chords[c++].chord);
  parts.push({raw:plain.slice(from,mark.index),chords:labels},{marker:mark[0]});
  from=mark.index+2;
 }
 const suffix=plain.slice(from);
 parts.push({raw:markers.at(-1)[0]===':/'&&/^\s*(?:[x×]\s*\d+|\d+\s*[x×])\s*$/i.test(suffix)?'':suffix,chords:chords.slice(c).map(x=>x.chord)});
 return parts;
}

// Encode iteration in a forward-only logical timeline. Reusing the printed
// nodes makes the only apparent backwards move the score's explicit repeat.
export function expandRepeats(entries){
 const lines=[];let open=null,fence=false;
 function add(line){
  if(fence){line={...line,repeatFence:true};fence=false;}
  lines.push(line);
 }
 for(const entry of entries){
  if(entry.marker==='/:'){
   open={index:lines.length,node:entry.node,previous:entry.previous};
  }else if(entry.marker===':/'){
   if(!open)continue;
   if(lines.length>open.index){
    const original=lines.slice(open.index);
    const pin={start:open.node??original[0].node,context:open.previous,end:entry.node??original.at(-1).node};
    for(let i=0;i<original.length;i++)lines[open.index+i]={...original[i],pin,repeatPass:1,repeatFence:i===0||original[i].repeatFence};
    for(let i=0;i<original.length;i++)add({...original[i],pin,repeatPass:2,repeatFence:i===0||original[i].repeatFence,sectionStart:i===0||original[i].sectionStart,barrier:i===0?false:original[i].barrier});
    fence=true;
   }
   open=null;
  }else add(entry);
 }
 const visits=new Map();
 return lines.map(line=>{
  const visit=visits.get(line.sourceRow)??0;
  visits.set(line.sourceRow,visit+1);
  return {...line,visit};
 });
}

// Lookahead may see the entrance to a repeat pass when it is actually next,
// never rows beyond it. This separates duplicate words in both passes.
export function repeatLimit(lines,index){
 for(let i=Math.max(0,index+1);i<lines.length;i++){
  if(lines[i].repeatFence)return i===index+1?i:i-1;
 }
 return lines.length-1;
}


// Delegate all matching and timing to the original tracker. Only constrain
// which written chords it can see before a requested repeat transition.
export class RepeatChordSequence extends ChordSequence {
 ahead(lines,row,offset,previous,limit){
  let fence=row+1;
  while(fence<lines.length&&fence<=row+4&&!lines[fence].repeatFence)fence++;
  if(fence>=lines.length||fence>row+4)return super.ahead(lines,row,offset,previous,limit);
  const ordinary=super.ahead(lines.slice(0,fence),row,offset,previous,limit);
  if(fence!==row+1||ordinary.length)return ordinary;
  return super.ahead(lines.slice(0,fence+1),row,offset,previous,1);
 }
}

export function repeatWindow(lines,index){
 const end=repeatLimit(lines,index)+1;
 return end===lines.length?lines:lines.slice(0,end);
}
