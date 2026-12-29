// Device-independent lyric position: no audio, lyrics or pixel coordinates.
export function lyricMessage(song,row,estimated,from,at,visit=0){
 if(typeof song!=='string'||!/^[A-Za-z0-9._/-]{1,350}$/.test(song)||!Number.isInteger(row)||row<0||row>=10000||!from)return null;
 return {song,row,estimated:estimated===true,from,at,...(Number.isInteger(visit)&&visit>0&&visit<64?{visit}:{})};
}
export function receivedLyric(current,{following,approved,host,song,now=Date.now()}){
 const mark=current?.lyric;
 if(!following||!approved||!mark||mark.song!==song||mark.from!==host)return null;
 if(!Number.isFinite(mark.at)||now-mark.at>120_000||mark.at-now>120_000)return null;
 const safe=lyricMessage(mark.song,mark.row,mark.estimated,mark.from,mark.at,mark.visit);
 return safe?{song:safe.song,row:safe.row,estimated:safe.estimated,...(safe.visit?{visit:safe.visit}:{})}:null;
}
export function sharePath(value,base,code){
 try{
  const local=new URL(base),url=new URL(value,local);
  if(url.origin!==local.origin||url.searchParams.get('share')!==code||
    !['/zpjevnicek/','/zpjevnicek/index.html','/zpjevnicek/song.html'].includes(url.pathname))return null;
  url.searchParams.delete('kytara');
  return url.pathname+url.search;
 }catch{return null;}
}

// Share a printed lyric row and its relative offset, never device pixels or
// transposition. A smaller display can wrap the same row differently.
export function viewMessage(song,position,from,at){
 const {row,offset,scale,hideChords,cols,chordScale,top,end}=position??{};
 if(!lyricMessage(song,row,false,from,at)||!Number.isFinite(offset)||offset< -10||offset>10||
    !Number.isFinite(scale)||scale<.5||scale>3||typeof hideChords!=='boolean'||
    ![1,2].includes(cols)||!Number.isFinite(chordScale)||chordScale<.5||chordScale>2.5||
    typeof top!=='boolean'||(end!==undefined&&typeof end!=='boolean'))return null;
 return {song,row,offset:Math.round(offset*1000)/1000,scale,hideChords,cols,chordScale,top,...(end===true&&!top?{end:true}:{}),from,at};
}
export function receivedView(current,{following,approved,host,song,now=Date.now()}){
 const mark=current?.view;
 if(!following||!approved||!mark||mark.song!==song||mark.from!==host||
    !Number.isFinite(mark.at)||Math.abs(now-mark.at)>120_000)return null;
 const safe=viewMessage(mark.song,mark,mark.from,mark.at);
 if(!safe)return null;
 const {from,at,...view}=safe;
 return view;
}
export function captureViewAnchor(view,top){
 const rows=Array.from(view.querySelectorAll('.cp .line[data-sing-row]'))
  .map(node=>({row:Number(node.dataset.singRow),rect:node.getBoundingClientRect()}))
  .filter(({rect})=>rect.height>0);
 if(!rows.length)return null;
 const firstLeft=Math.min(...rows.map(r=>r.rect.left));
 const column=rows.filter(r=>r.rect.left<firstLeft+4);
 const current=column.filter(r=>r.rect.top<=top+.5).at(-1)??column[0];
 const atTop=view.scrollTop<=.5;
 // Physical bottom of the leader is a semantic end of the song, regardless
 // of how many rows the smaller follower will fit. Never interpret a song
 // that already fits entirely at scrollTop zero as an end-of-song action.
 const atEnd=!atTop&&view.scrollHeight-view.clientHeight-view.scrollTop<=2;
 return {row:current.row,offset:Math.max(-10,Math.min(10,(top-current.rect.top)/current.rect.height)),top:atTop,...(atEnd?{end:true}:{})};
}
export function applyViewAnchor(view,top,mark,bottom){
 if(mark.top){view.scrollTop=0;return;}
 if(mark.end){
  // The follower intentionally has a viewport of trailing scroll space. Do
  // not scroll to its physical bottom: position the real lyrics instead.
  const rows=Array.from(view.querySelectorAll('.cp .line[data-sing-row]'))
   .map(node=>node.getBoundingClientRect()).filter(rect=>rect.height>0);
  if(!rows.length)return;
  const lastBottom=Math.max(...rows.map(rect=>rect.top+rect.height));
  const usableBottom=Number.isFinite(bottom)?bottom:view.getBoundingClientRect().top+view.clientHeight;
  view.scrollTop+=lastBottom-Math.max(top+1,usableBottom-8);
  return;
 }
 const node=view.querySelector('.cp .line[data-sing-row="'+mark.row+'"]');
 if(!node)return;
 const rect=node.getBoundingClientRect();
 if(rect.height>0)view.scrollTop+=rect.top+rect.height*mark.offset-top;
}
