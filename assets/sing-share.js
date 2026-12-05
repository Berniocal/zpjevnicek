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
