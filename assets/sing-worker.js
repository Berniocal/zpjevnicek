/* Model/runtime downloads only; microphone data is inferred locally in this worker. */
let alignerPromise,busy=false;
function load(){
 return alignerPromise??=(import('./sing-ctc.js').then(module=>module.makeCzechAligner())
  .catch(error=>{alignerPromise=null;throw error;}));
}
self.onmessage=async({data})=>{
 try{
  if(data.type==='load'){await load();postMessage({type:'ready'});return;}
  if(data.type!=='decode')return;
  const reply=step=>postMessage({type:'decoded',id:data.id,step,cursor:data.cursor,lookahead:data.timing?.lookahead});
  if(busy){reply(null);return;}
  busy=true;
  try{
   const aligner=await load();
   reply(await aligner.locate(data.audio,data.lines??[],data.cursor??-1,data.timing));
  }finally{busy=false;}
 }catch{postMessage({type:'error',stage:data.type});}
};
