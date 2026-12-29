import {sharePath} from './sing-share-v3.js';

const validId=id=>typeof id==='string'&&/^[A-Za-z0-9._/-]{1,350}$/.test(id);
const validToken=t=>typeof t==='string'&&/^[a-z0-9-]{8,100}$/.test(t);
const clean=value=>String(value??'').trim().slice(0,160);
export function proposalPath(id,code){
 if(!validId(id)||!/^\d{5}$/.test(code??''))return null;
 return '/zpjevnicek/song.html?'+new URLSearchParams({id,share:code});
}
export function activeProposals(members,host){
 return Object.entries(members??{}).flatMap(([cid,member])=>{
  const p=member?.proposal;
  if(cid===host||member?.status!=='active'||member?.role==='host'||!p||!validId(p.id)||!validToken(p.token)||member.proposalHandled===p.token)return [];
  return [{cid,id:p.id,token:p.token,title:clean(p.title)||p.id,nick:clean(member.nick)||'Účastník',at:Number.isFinite(p.at)?p.at:0}];
 }).sort((a,b)=>a.at-b.at||a.cid.localeCompare(b.cid));
}
export function hostSongPath(packet,base,code){
 const path=sharePath(packet?.path,base,code);
 if(!path)return null;
 const id=new URL(path,base).searchParams.get('id');
 return validId(id)?path:null;
}
// All writes are made by an explicit click in an already joined room. A
// proposal belongs to an approved member, never to the shared current song.
export function roomProposals({db,ref,get,update,serverTimestamp,code,cid}){
 const room='rooms/'+code,member=id=>ref(db,room+'/members/'+id),hostRef=ref(db,room+'/hostId');
 async function suggest(id,title){
  if(!proposalPath(id,code))throw Error('Neplatná píseň.');
  const [host,me]=await Promise.all([get(hostRef),get(member(cid))]);
  const owner=host.val(),m=me.val();
  if(!owner||owner===cid||m?.status!=='active'||m.role==='host')throw Error('Nejsi připojený účastník.');
  const token=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,14);
  await update(member(cid),{proposal:{id,title:clean(title)||id,token,at:serverTimestamp()}});
  return token;
 }
 async function handle(p){
  if(!p||!validId(p.id)||!validToken(p.token)||typeof p.cid!=='string'||!p.cid||/[.#$\[\]/]/.test(p.cid))throw Error('Neplatný návrh.');
  const [host,me,guest]=await Promise.all([get(hostRef),get(member(cid)),get(member(p.cid))]);
  if(host.val()!==cid||me.val()?.status!=='active')throw Error('Návrh může vyřídit jen hlavní.');
  const valid=activeProposals({[p.cid]:guest.val()},cid).find(x=>x.token===p.token&&x.id===p.id);
  if(!valid)throw Error('Tento návrh už není k dispozici.');
  // Mark the exact token handled, not the whole field: a newer suggestion
  // that arrives at the same time is retained and will appear independently.
  await update(member(p.cid),{proposalHandled:p.token});
  return proposalPath(valid.id,code);
 }
 return {suggest,handle};
}

// The same compact floating menu on a song and on the browsing list.
export function createShareActions(document,{onSuggest,onReturn,onFollow,onHostAction,onClose,onOutside}={}){
 const root=document.getElementById('shareActions'),button=document.getElementById('shareActionsToggle'),panel=document.getElementById('shareActionsPanel');
 const client=document.getElementById('shareActionsClient'),host=document.getElementById('shareActionsHost');
 const badge=document.getElementById('shareActionsBadge'),suggest=document.getElementById('shareSuggest'),back=document.getElementById('shareReturn');
 const follow=document.getElementById('clientFollowLyrics'),list=document.getElementById('shareProposalList'),status=document.getElementById('shareActionsStatus');
 let role=null,itemsKey='',busy=false,proposalCount=0;
 function setStatus(message){status.textContent=message||'';}
 function close(){panel.hidden=true;button.setAttribute('aria-expanded','false');setStatus('');onClose?.();if(role==='host'&&!proposalCount){root.hidden=true;document.body.classList.remove('has-share-actions');}}
 function setRole(value,{following=false,canReturn=false,canSuggest=true,proposals=[]}={}){
  if(role!==value){close();role=value;itemsKey='';}
  proposalCount=proposals.length;
  root.hidden=!role||(role==='host'&&!proposals.length&&panel.hidden);
  document.body.classList.toggle('has-share-actions',!root.hidden);
  client.hidden=role!=='client';host.hidden=role!=='host';
  button.setAttribute('aria-label',role==='host'?'Návrhy písní':'Ovládání sdílení');
  button.title=role==='host'?'Návrhy písní':'Ovládání sdílení';
  badge.hidden=role!=='host'||!proposals.length;badge.textContent=proposals.length>99?'99+':String(proposals.length);
  if(role==='client'){follow.checked=following;back.disabled=!canReturn;suggest.disabled=busy||!canSuggest;}
  if(role==='host'){
   const key=JSON.stringify(proposals);
   if(key!==itemsKey){itemsKey=key;list.replaceChildren();
    if(!proposals.length){const li=document.createElement('li');li.textContent='Žádné nové návrhy.';list.append(li);}
    for(const p of proposals){
     const li=document.createElement('li'),title=document.createElement('strong'),who=document.createElement('small'),buttons=document.createElement('div');
     title.textContent=p.title;who.textContent='Od: '+p.nick;buttons.className='share-proposal-buttons';
     for(const [label,accept] of [['Otevřít',true],['Zamítnout',false]]){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=async()=>{if(busy)return;busy=true;b.disabled=true;setStatus('');try{await onHostAction?.(p,accept);if(accept)close();}catch(e){setStatus(e.message||'Návrh se nepodařilo vyřídit.');}finally{busy=false;b.disabled=false;}};buttons.append(b);}
     li.append(title,who,buttons);list.append(li);
    }
   }
  }
  if(!role){close();}
 }
 button.addEventListener('click',()=>{if(panel.hidden){panel.hidden=false;button.setAttribute('aria-expanded','true');setStatus('');}else close();});
 suggest.addEventListener('click',async()=>{if(role!=='client'||busy)return;busy=true;suggest.disabled=true;setStatus('');try{const message=await onSuggest?.();if(message)setStatus(message);}catch(e){setStatus(e.message||'Návrh nebyl odeslán.');}finally{busy=false;suggest.disabled=false;}});
 back.addEventListener('click',()=>{if(role==='client'){close();onReturn?.();}});
 follow.addEventListener('change',()=>{if(role==='client')onFollow?.(follow.checked);});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){close();button.focus();}});
 document.addEventListener('pointerdown',e=>{if(!panel.hidden&&!root.contains(e.target)&&onOutside?.()!==false)close();});
 return {setRole,setStatus,close,isOpen:()=>!panel.hidden};
}
