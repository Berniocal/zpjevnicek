// One-use handoff for deliberately chosen links within this tab. Never a saved mic preference.
const KEY='zpj-sing-handoff-v1';
function target(url){
 const u=new URL(url,location.href);
 return u.origin===location.origin&&['/zpjevnicek/','/zpjevnicek/index.html','/zpjevnicek/song.html'].includes(u.pathname)?u:null;
}
export function stashSing(destination,state){
 const u=target(destination);
 if(!u||!state)return;
 try{sessionStorage.setItem(KEY,JSON.stringify({to:u.href,until:Date.now()+20000,state}));}catch{}
}
export function takeSing(){
 try{
  const raw=sessionStorage.getItem(KEY);
  sessionStorage.removeItem(KEY);
  if(!raw||performance.getEntriesByType('navigation')[0]?.type==='reload')return null;
  const item=JSON.parse(raw);
  if(item.to===location.href&&item.until>Date.now())return item.state;
 }catch{}
 return null;
}
