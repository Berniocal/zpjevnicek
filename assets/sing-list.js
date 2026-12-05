import {stashSing,takeSing} from './sing-session.js';
let state=takeSing();
document.addEventListener('visibilitychange',()=>{if(document.hidden)state=null;});
window.addEventListener('pagehide',()=>{state=null;});
document.addEventListener('click',e=>{
 if(!state||e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
 const link=e.target.closest('a[href]');
 if(!link||link.target||new URL(link.href).pathname!=='/zpjevnicek/song.html')return;
 stashSing(link.href,state);
});
