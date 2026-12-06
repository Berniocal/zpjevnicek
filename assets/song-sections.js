/* Presentation only. Never reorder or insert playable lyrics or chords. */
(function(root){
  const kinds={v:'verse',c:'chorus',b:'bridge',i:'instrumental'};
  const heading=/^\s*(?:(\d{1,2}[.)])(?=\s|$)|(r(?:efr[ée]n)?\s*:)|(b(?:ridge)?\s*:|rec(?:itativ|itace)?\s*[:.])|(sloka(?:\s+\d+)?\s*:)|(intro|outro|mezihra|s[oó]lo)(?:\s*:|\s*$))\s*/i;
  const directive=/^\s*\{\s*(?:(?:start_of_)(chorus|verse|bridge|intro|outro|tab)|(soc|sov|sob|sot)|(?:end_of_)(?:chorus|verse|bridge|intro|outro|tab)|eo[cvbt])(?:\s*:\s*[^}]*)?\}\s*$/i;
  const stripChords=s=>s.replace(/\[[^\]]*\]/g,'');
  const words=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
  function splitChart(text){
    const meta={},sections=[];
    let part=null,activeTag=null,pendingTag=null;
    for(const raw of text.replace(/\r/g,'').split('\n')){
      const event=raw.match(directive);
      if(event){
        part=null;
        pendingTag=null;
        activeTag=({chorus:'c',verse:'v',bridge:'b',intro:'i',outro:'i',tab:'i',soc:'c',sov:'v',sob:'b',sot:'i'})[(event[1]||event[2]||'').toLowerCase()]||null;
        continue;
      }
      const m=raw.match(/^\{(\w+)\s*:\s*(.*?)\s*\}$/);
      if(m){
        const key=m[1].toLowerCase();
        if(['c','comment','comment_italic','comment_box'].includes(key)){
          const h=(m[2]+':').match(heading);
          if(h){part=null;pendingTag=h[2]?'c':h[3]?'b':h[5]?'i':'v';}
        }else meta[key]=m[2];
        continue;
      }
      if(!raw.trim()){part=null;continue;}
      // Preserve every chord and repeat syntax, including chords before a printed label.
      const content=stripChords(raw);
      const h=content.match(heading);
      let line=raw;
      if(h){
        let n=h[0].length;
        line=raw.replace(/\[[^\]]*\]|./gu,t=>{if(t.startsWith('[')&&t.endsWith(']'))return t;if(n<=0)return t;n-=t.length;return '';});
        part=null;pendingTag=h[2]?'c':h[3]?'b':h[5]?'i':'v';
      }
      if(!line.trim())continue;
      if(!part){part={tag:pendingTag||activeTag,lines:[]};sections.push(part);pendingTag=null;}
      part.lines.push(line);
    }
    return {meta,sections};
  }
  function fingerprint(sections){
    let h=2166136261;
    for(const c of sections.map(s=>(s.tag||'-')+':'+s.lines.join('\n')).join('\n\n')){
      h=Math.imul(h^c.codePointAt(0),16777619);
    }
    return (h>>>0).toString(36);
  }
  function infer(sections){
    const features=sections.map(({lines,tag})=>{
      const lyric=lines.map(stripChords).join(' ');
      const w=words(lyric);
      const grams=new Set(w.slice(2).map((_,i)=>w.slice(i,i+3).join(' ')));
      return {w,grams,tag,kind:(!/\p{L}/u.test(lyric)&&lines.some(l=>/\[[A-H][^\]]*\]/.test(l)))?'i':'v'};
    });
    function related(a,b){
      const size=Math.min(a.w.length,b.w.length);
      if(size<3)return size>=1&&a.w.length===b.w.length&&a.w.join(' ')===b.w.join(' ');
      if(a.w.join()===b.w.join())return true;
      if(size>=5&&size<=11&&a.w.slice(0,5).join()===b.w.slice(0,5).join()&&Math.max(a.w.length,b.w.length)<=3*size)return true;
      if(size<6)return false;
      const intersection=[...a.grams].filter(g=>b.grams.has(g)).length;
      return intersection>=3&&intersection>=Math.min(a.grams.size,b.grams.size)*.53&&intersection>=Math.max(a.grams.size,b.grams.size)*.20;
    }
    return features.map((s,i)=>{
      if(s.tag)return s.tag;
      if(s.kind==='i')return 'i';
      const hits=features.map((t,j)=>j!==i&&t.kind!=='i'&&t.tag!=='v'&&related(s,t)?j:-1).filter(j=>j>=0);
      if(!hits.length)return 'v';
      if(hits.some(j=>features[j].tag==='c'))return 'c';
      const distinctBetween=hits.some(j=>features.slice(Math.min(i,j)+1,Math.max(i,j)).some(t=>t.kind==='v'&&!related(s,t)));
      // Two identical adjacent stanzas alone can simply be a repeated verse.
      return distinctBetween?'c':'v';
    }).join('');
  }
  function chart(text,reviewed=root.ZpjReviewedSections){
    const {meta,sections}=splitChart(text);
    const saved=reviewed?.[fingerprint(sections)];
    const hints=(typeof saved==='string'&&saved.length===sections.length&&/^[vcbi]+$/.test(saved))?saved:infer(sections);
    const types=hints.split('').map(x=>kinds[x]);
    const lines=[],appearance=[];
    sections.forEach((s,i)=>{
      if(i){lines.push('');appearance.push(null);}
      for(const [j,l] of s.lines.entries()){
        lines.push(l);appearance.push({kind:types[i],start:j===0,end:j===s.lines.length-1});
      }
    });
    return {meta,lines,appearance};
  }
  function decorate(line,info){
    if(!info)return;
    line.dataset.section=info.kind;
    if(info.start)line.dataset.sectionStart="";
    if(info.end)line.dataset.sectionEnd="";
  }
  root.ZpjSongSections={splitChart,fingerprint,infer,chart,decorate};
})(globalThis);
