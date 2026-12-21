'use strict';
(() => {
 const keyFor=book=>'zpj_export_edition_v1:'+encodeURIComponent(book);
 const same=(a,b)=>a.length===b.length&&a.every((id,i)=>id===b[i]);
 const cleanTitle=s=>typeof s==='string'?s.replace(/\s+/gu,' ').trim().slice(0,100):'';
 const cleanPhoto=s=>typeof s==='string'&&s.length<2100000&&/^data:image\/jpeg;base64,[a-z0-9+/]+={0,2}$/i.test(s)?s:'';
 function sanitize(raw,known,defaults){
   if(!raw||typeof raw!=='object')return {ids:[...defaults],title:'',photo:''};
   const ids=Array.isArray(raw.ids)?[...new Set(raw.ids.filter(id=>typeof id==='string'&&known.has(id)))]:[...defaults];
   return {ids,title:cleanTitle(raw.title),photo:cleanPhoto(raw.photo)};
 }
 function move(ids,from,to){
   if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=ids.length||to>=ids.length||from===to)return [...ids];
   const out=[...ids];
   const [id]=out.splice(from,1);out.splice(to,0,id);
   return out;
 }
 function dropPosition(from,index,after,length){
   const insertion=index+(after?1:0);
   return Math.min(length-1,Math.max(0,insertion>from?insertion-1:insertion));
 }
 const fold=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('cs');
 async function coverPhoto(file){
   if(!file||!/^image\/(?:jpeg|png|webp|gif)$/i.test(file.type)||file.size>20*1024*1024)
     throw Error('Vyber obrázek JPG, PNG, WebP nebo GIF do 20 MB.');
   const url=URL.createObjectURL(file),img=new Image();
   try{
     img.src=url;await img.decode();
     const w=img.naturalWidth,h=img.naturalHeight;
     if(!w||!h||w*h>80000000)throw Error('Obrázek je příliš velký.');
     const f=Math.min(1,1400/Math.max(w,h)),canvas=document.createElement('canvas');
     canvas.width=Math.max(1,Math.round(w*f));canvas.height=Math.max(1,Math.round(h*f));
     const ctx=canvas.getContext('2d');
     ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
     ctx.drawImage(img,0,0,canvas.width,canvas.height);
     return canvas.toDataURL('image/jpeg',.84);
   }finally{URL.revokeObjectURL(url);}
 }
 function create(getCatalog,{titleFor,collator,onSave}){
   const byId=()=>new Map(getCatalog().map(x=>[x.id,x]));
   const defaults=book=>getCatalog().filter(x=>Object.hasOwn(x.books||{},book)).sort((a,b)=>a.books[book]-b.books[book]||collator.compare(a.title,b.title)).map(x=>x.id);
   const get=id=>document.getElementById(id);
   const dialog=get('book-editor'),list=get('edit-order'),temporary=new Map();
   const node=(tag,text='',cls='')=>{const el=document.createElement(tag);el.className=cls;el.textContent=text;return el;};
   const button=(text,label,handler,cls='')=>{const b=node('button',text,cls);b.type='button';b.setAttribute('aria-label',label);b.onclick=handler;return b;};
   let book='',draft=null,moving=null,drag=null,skipClick=0,loadId=0,pickerLimit=50;
   function load(b){
     let raw=temporary.get(b);
     if(raw===undefined){try{raw=JSON.parse(localStorage.getItem(keyFor(b))||'null');}catch{/* browser storage unavailable */}}
     return sanitize(raw,byId(),defaults(b));
   }
   function forExport(b){
     const data=load(b),original=defaults(b),map=byId();
     const modified=!same(original,data.ids)||Boolean(data.title||data.photo);
     return {title:data.title||titleFor(b)+(modified?' (upraveno)':''),photo:data.photo,songs:data.ids.map(id=>map.get(id)).filter(Boolean),modified};
   }
   function autoTitle(){return titleFor(book)+((!same(defaults(book),draft.ids)||draft.photo)?' (upraveno)':'');}
   function announce(text){get('edit-message').textContent=text;}
   function focusHandle(id,scroll=false){
     const h=[...list.querySelectorAll('.edit-handle')].find(e=>e.closest('li').dataset.id===id);
     if(h){
       if(scroll)h.scrollIntoView({block:'nearest'});
       h.focus({preventScroll:true});
     }
   }
   function moveItem(id,to){
     const from=draft.ids.indexOf(id);
     if(from<0||!Number.isInteger(to)||to<0||to>=draft.ids.length)return;
     draft.ids=move(draft.ids,from,to);
     moving=null;get('edit-move-panel').hidden=true;
     render();focusHandle(id,true);announce('Přesunuto na pozici '+(to+1)+'.');
   }
   function pickPosition(id){
     const from=draft.ids.indexOf(id),song=byId().get(id);
     if(!song)return;
     moving=id;
     const el=get('edit-position');el.value=String(from+1);el.max=String(draft.ids.length);
     get('edit-move-label').textContent='Přesunout „'+song.title+'“ na pozici';
     get('edit-move-panel').hidden=false;el.focus();el.select();
   }
   function stopDrag(commit){
     if(!drag)return;
     const d=drag;drag=null;cancelAnimationFrame(d.frame);
     d.row.classList.remove('grabbed');d.over?.classList.remove('before','after');
     if(d.moved){
       skipClick=performance.now()+400;
       if(commit&&d.over){
         const from=draft.ids.indexOf(d.row.dataset.id),at=draft.ids.indexOf(d.over.dataset.id);
         if(from>=0&&at>=0)moveItem(d.row.dataset.id,dropPosition(from,at,d.after,draft.ids.length));
       }
     }
   }
   function dragFrame(){
     if(!drag)return;
     const d=drag,rect=list.getBoundingClientRect();
     const edge=Math.min(45,rect.height/4);
     if(d.y<rect.top+edge)list.scrollTop-=Math.min(14,(rect.top+edge-d.y)*.45);
     else if(d.y>rect.bottom-edge)list.scrollTop+=Math.min(14,(d.y-rect.bottom+edge)*.45);
     const x=Math.min(rect.right-2,rect.left+rect.width/2);
     const y=Math.max(rect.top+1,Math.min(rect.bottom-2,d.y));
     const target=document.elementFromPoint(x,y)?.closest('li[data-id]');
     d.over?.classList.remove('before','after');d.over=null;
     if(target&&list.contains(target)){
       const r=target.getBoundingClientRect();
       d.over=target;d.after=y>r.top+r.height/2;
       target.classList.add(d.after?'after':'before');
     }
     d.frame=requestAnimationFrame(dragFrame);
   }
   function bindHandle(handle,row,id){
     handle.onclick=()=>{if(performance.now()>skipClick)pickPosition(id);};
     handle.addEventListener('keydown',e=>{
       if(e.key!=='ArrowUp'&&e.key!=='ArrowDown')return;
       e.preventDefault();
       const from=draft.ids.indexOf(id),to=from+(e.key==='ArrowDown'?1:-1);
       moveItem(id,to);
     });
     handle.addEventListener('pointerdown',e=>{
       if(!e.isPrimary||e.button!==0||drag)return;
       drag={pointer:e.pointerId,row,y:e.clientY,start:e.clientY,moved:false,over:null,frame:0};
       handle.setPointerCapture(e.pointerId);
     });
     handle.addEventListener('pointermove',e=>{
       if(drag?.pointer!==e.pointerId)return;
       drag.y=e.clientY;
       if(!drag.moved&&Math.abs(drag.start-e.clientY)>5){
         drag.moved=true;row.classList.add('grabbed');drag.frame=requestAnimationFrame(dragFrame);
       }
     });
     handle.addEventListener('pointerup',e=>{if(drag?.pointer===e.pointerId)stopDrag(true);});
     handle.addEventListener('pointercancel',e=>{if(drag?.pointer===e.pointerId)stopDrag(false);});
     handle.addEventListener('lostpointercapture',e=>{if(drag?.pointer===e.pointerId)stopDrag(false);});
   }
   const labelFor=s=>{const e=node('span',s.title,'edit-song-title');if(s.author)e.append(node('small',s.author));return e;};
   function renderPicker(){
     const q=fold(get('edit-search').value).trim().split(/\s+/).filter(Boolean);
     const used=new Set(draft.ids),picked=getCatalog().filter(s=>!used.has(s.id)&&q.every(t=>fold(s.title+' '+(s.author||'')).includes(t))).sort((a,b)=>collator.compare(a.title,b.title)||collator.compare(a.author||'',b.author||''));
     const picker=get('edit-available');
     picker.replaceChildren(...picked.slice(0,pickerLimit).map(s=>{
       const li=node('li');
       li.append(labelFor(s),button('＋','Přidat '+s.title,()=>{
         draft.ids.push(s.id);render();announce('Přidáno: '+s.title+'.');
         get('edit-search').focus({preventScroll:true});
       }));
       return li;
     }));
     if(!picked.length)picker.append(node('li','Žádná další odpovídající píseň.'));
     if(picked.length>pickerLimit){
       const li=node('li');li.append(button('Zobrazit další','Zobrazit další písně',()=>{pickerLimit+=50;renderPicker();}));picker.append(li);
     }
   }
   function render(){
     if(!draft)return;
     const map=byId(),offset=list.scrollTop,selected=draft.ids.map(id=>map.get(id)).filter(Boolean);
     list.replaceChildren(...selected.map((song,i)=>{
       const li=node('li');li.dataset.id=song.id;
       const h=button('⋮','Přesunout '+song.title,()=>{},'edit-handle');bindHandle(h,li,song.id);
       const remove=button('×','Vyřadit '+song.title,()=>{
         draft.ids.splice(i,1);moving=null;get('edit-move-panel').hidden=true;render();
         if(draft.ids.length)focusHandle(draft.ids[Math.min(i,draft.ids.length-1)]);
         else get('edit-open-add').focus();
         announce('Vyřazeno: '+song.title+'.');
       });
       li.append(h,node('span',String(i+1)+'.','edit-index'),labelFor(song),remove);return li;
     }));
     if(!selected.length)list.append(node('li','V seznamu zatím nic není. Přidej píseň tlačítkem ＋.'));
     list.scrollTop=offset;
     get('edit-count').textContent='Písně v PDF: '+selected.length;
     get('edit-save').disabled=!selected.length||get('edit-file').disabled;
     get('edit-name').placeholder=autoTitle();
     get('edit-name').value=draft.title||autoTitle();
     const p=get('edit-photo-preview');p.hidden=!draft.photo;
     if(draft.photo)p.src=draft.photo;else p.removeAttribute('src');
     get('edit-remove-image').hidden=!draft.photo;
     if(!get('edit-add-panel').hidden)renderPicker();
   }
   function open(b){
     book=b;draft=load(b);moving=null;
     get('edit-file').disabled=false;get('edit-file').value='';
     get('edit-add-panel').hidden=get('edit-move-panel').hidden=true;
     get('edit-open-add').setAttribute('aria-expanded','false');
     get('edit-search').value='';pickerLimit=50;announce('');
     dialog.showModal();list.scrollTop=0;render();
   }
   get('edit-name').addEventListener('input',e=>{draft.title=e.target.value===autoTitle()?'':e.target.value;});
   get('edit-name').addEventListener('blur',()=>{if(draft&&!cleanTitle(draft.title))get('edit-name').value=autoTitle();});
   get('edit-close').onclick=get('edit-cancel').onclick=()=>dialog.close();
   dialog.addEventListener('close',()=>{stopDrag(false);draft=null;moving=null;loadId++;});
   get('edit-open-add').onclick=()=>{
     const panel=get('edit-add-panel');panel.hidden=!panel.hidden;
     get('edit-open-add').setAttribute('aria-expanded',String(!panel.hidden));
     if(!panel.hidden){pickerLimit=50;renderPicker();get('edit-search').focus();}
   };
   get('edit-search').addEventListener('input',()=>{pickerLimit=50;renderPicker();});
   get('edit-move-ok').onclick=()=>{if(moving&&get('edit-position').reportValidity())moveItem(moving,Number(get('edit-position').value)-1);};
   get('edit-position').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();get('edit-move-ok').click();}});
   get('edit-move-cancel').onclick=()=>{get('edit-move-panel').hidden=true;if(moving)focusHandle(moving);moving=null;};
   get('edit-file').addEventListener('change',async e=>{
     const src=e.target.files[0];if(!src)return;
     const token=++loadId;
     e.target.disabled=get('edit-save').disabled=true;
     try{
       const photo=await coverPhoto(src);
       if(token!==loadId||!draft)return;
       if(!cleanPhoto(photo))throw Error('Obrázek se nevejde. Zkus menší soubor.');
       draft.photo=photo;announce('Obrázek přidán na obálku.');
     }catch(err){if(token===loadId&&draft)announce(err.message||'Obrázek se nepodařilo načíst.');}
     finally{
       if(token===loadId&&draft){e.target.disabled=false;e.target.value='';render();}
     }
   });
   get('edit-remove-image').onclick=()=>{draft.photo='';render();announce('Obrázek odebrán.');};
   get('edit-reset').onclick=()=>{++loadId;get('edit-file').disabled=false;draft=sanitize(null,byId(),defaults(book));moving=null;get('edit-move-panel').hidden=true;render();announce('Původní seznam a obálka jsou připravené.');};
   get('edit-save').onclick=()=>{
     const saved=sanitize(draft,byId(),defaults(book));
     if(!saved.ids.length)return;
     temporary.set(book,saved);
     let persistent=true;
     try{localStorage.setItem(keyFor(book),JSON.stringify(saved));}catch{persistent=false;}
     dialog.close();onSave(persistent);
   };
   return {open,forExport};
 }
 globalThis.ZpjBookEditor={create,move,dropPosition,sanitize};
})();
