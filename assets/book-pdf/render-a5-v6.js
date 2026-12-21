/* Export the browser's measured songbook layout as selectable Unicode text. */
'use strict';
(() => {
 let libs;
 const base=new URL('./',document.currentScript.src);
 const path=name=>new URL(name,base);
 const get=name=>fetch(path(name)).then(r=>{if(!r.ok)throw new Error('Součást exportu se nepodařilo načíst.');return r.arrayBuffer();});
 const load=name=>new Promise((resolve,reject)=>{
  const s=document.createElement('script');s.src=path(name);s.onload=resolve;s.onerror=()=>reject(Error('Součást exportu se nepodařilo načíst.'));document.head.append(s);
 });
 function setup(){
   if(!libs)libs=Promise.all([load('pdf-lib-1.17.1.min.js'),load('fontkit-1.1.1.min.js'),get('OpenSans-Regular.ttf'),get('OpenSans-Bold.ttf')]).catch(err=>{libs=null;throw err;});
   return libs;
 }
 const pt=72/96;
 const a5=[148*72/25.4,210*72/25.4];
 function color(s){
   const parts=(s.match(/[\d.]+/g)||[]).slice(0,3).map(x=>Number(x)/255);
   return PDFLib.rgb(...(parts.length===3?parts:[0,0,0]));
 }
 function wordsOnPage(sheet,emit){
   const w=document.createTreeWalker(sheet,NodeFilter.SHOW_TEXT);
   const range=document.createRange(),styles=new Map();
   let node;
   while((node=w.nextNode())){
     if(!node.data.trim())continue;
     const el=node.parentElement;
     let style=styles.get(el);
     if(!style){const c=getComputedStyle(el);style={size:parseFloat(c.fontSize),bold:Number(c.fontWeight)>=600,color:c.color};styles.set(el,style);}
     for(const m of node.data.matchAll(/\S+/gu)){
       const start=m.index,end=start+m[0].length;
       range.setStart(node,start);range.setEnd(node,end);
       const rects=[...range.getClientRects()].filter(r=>r.width>0&&r.height>0);
       if(rects.length===1){emit(m[0],rects[0],style);continue;}
       // Preserve very long words that were split by line wrapping.
       let row,chunk='';
       for(let i=start;i<end;){
         const letter=String.fromCodePoint(node.data.codePointAt(i));
         range.setStart(node,i);i+=letter.length;range.setEnd(node,i);
         const r=range.getBoundingClientRect();
         if(row&&Math.abs(r.top-row.top)>1){emit(chunk,row,style);chunk='';}
         if(!chunk)row=r;
         chunk+=letter;
       }
       if(row)emit(chunk,row,style);
     }
   }
 }
 async function make(sheets,title){
   const [, , regularBytes,boldBytes]=await setup();
   const pdf=await PDFLib.PDFDocument.create();
   pdf.registerFontkit(fontkit);
   const [reg,bold]=await Promise.all([pdf.embedFont(regularBytes,{subset:true}),pdf.embedFont(boldBytes,{subset:true})]);
   pdf.setTitle(title);
   pdf.setSubject("Zpěvníček · A5 · sazba 6");
   for(const sheet of sheets){
     const pg=pdf.addPage(a5);
     const origin=sheet.getBoundingClientRect();
     const pageRight=sheet.querySelector('.page-content').getBoundingClientRect().right;
     const y=t=>a5[1]-(t-origin.top)*pt;
     const cover=sheet.querySelector('.cover-picture');
     if(cover){
       await cover.decode();
       const photo=await pdf.embedJpg(cover.src);
       const r=cover.getBoundingClientRect();
       pg.drawImage(photo,{x:(r.left-origin.left)*pt,y:y(r.bottom),width:r.width*pt,height:r.height*pt});
     }
     // These paints follow the same measured rows and colors as the live preview.
     for(const row of sheet.querySelectorAll('.music [data-part]')){
       const fill=getComputedStyle(row).backgroundColor;
       if(fill==='rgba(0, 0, 0, 0)'||fill==='transparent')continue;
       const r=row.getBoundingClientRect();
       pg.drawRectangle({x:(r.left-origin.left)*pt,y:y(r.bottom),width:r.width*pt,height:r.height*pt,color:color(fill),borderWidth:0});
     }
     for(const line of sheet.querySelectorAll('.music .gap')){
       const style=getComputedStyle(line,'::after');
       if(style.borderTopStyle==='none'||style.display==='none')continue;
       const r=line.getBoundingClientRect();
       const lineY=y((r.top+r.bottom)/2);
       pg.drawLine({start:{x:(r.left-origin.left)*pt,y:lineY},end:{x:(r.right-origin.left)*pt,y:lineY},thickness:.45,color:color(style.borderTopColor)});
     }
     for(const box of sheet.querySelectorAll('.song+.song,.contents td,.contents th')){
       const style=getComputedStyle(box),song=box.classList.contains('song'),r=box.getBoundingClientRect();
       pg.drawLine({start:{x:(r.left-origin.left)*pt,y:y(song?r.top:r.bottom)},end:{x:(r.right-origin.left)*pt,y:y(song?r.top:r.bottom)},thickness:.45,color:color(song?style.borderTopColor:style.borderBottomColor)});
     }
     wordsOnPage(sheet,(text,r,s)=>{
       const font=s.bold?bold:reg, size=s.size*pt;
       const x=(r.left-origin.left)*pt;
       const baseline=y(r.top)-font.heightAtSize(size,{descender:false});
       const boxWidth=(pageRight+1-r.left)*pt;
       if(boxWidth<=0||baseline<0)throw new Error('Některý řádek přesahuje stránku A5.');
       pg.drawText(text,{x,y:baseline,size,font,color:color(s.color)});
     });
   }
   return pdf.save();
 }
 globalThis.ZpjBookPDF={make};
})();
