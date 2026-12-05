import {whisperModels as models} from './sing-cache.js';
/* The only network requests are model/runtime downloads; microphone data is inferred in this worker. */
const RUNTIME_BASE='https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.6/dist/';
const RUNTIME=RUNTIME_BASE+'transformers.min.js';
// Keep model weights in the named app-managed Cache Storage, not a second HTTP cache.
const nativeFetch=self.fetch.bind(self);
self.fetch=(resource,options)=>{
 const url=new URL(resource instanceof Request?resource.url:resource,self.location.href);
 const modelDownload=url.origin==='https://huggingface.co'&&Object.values(models).some(([id])=>url.pathname.startsWith('/'+id+'/resolve/'));
 return nativeFetch(resource,modelDownload?{...options,cache:'no-store'}:options);
};
let pipelinePromise;
async function load(key='base'){
 if(!pipelinePromise) pipelinePromise=(async()=>{
  if(key==='ctc')return (await import('./sing-ctc.js')).makeCzechAligner();
  const {env,pipeline}=await import(RUNTIME);
  env.allowLocalModels=false; env.useBrowserCache=true;
  env.backends.onnx.wasm.numThreads=1;
  env.backends.onnx.wasm.wasmPaths=RUNTIME_BASE;
  const [model,revision]=models[key]??models.base;
  return pipeline('automatic-speech-recognition',model,{
   revision,device:'wasm',dtype:'q8',
   progress_callback:p=>{
    if(p.status==='progress'&&Number.isFinite(p.progress)){
     const file=String(p.file??'').split('/').pop();
     if(file.endsWith('.onnx'))postMessage({type:'progress',part:file.startsWith('encoder')?'1/2':'2/2',progress:Math.round(p.progress)});
    }
   }
  });
 })().catch(e=>{pipelinePromise=null;throw e;});
 return pipelinePromise;
}
let busy=false;
self.onmessage=async({data})=>{
 try{
  if(data.type==='load'){await load(data.model);postMessage({type:'ready'});return;}
  if(data.type!=='decode')return;
  if(busy){postMessage({type:'decoded',id:data.id,text:''});return;}
  busy=true;
  try{
   const model=await load();
   if(model.locate){
    const step=await model.locate(data.audio,data.lines??[],data.cursor??-1,data.timing);
    postMessage({type:'decoded',id:data.id,step,lookahead:data.timing?.lookahead});
   }else{
    const out=await model(data.audio,{language:data.language,task:'transcribe',max_new_tokens:32,return_timestamps:false});
    postMessage({type:'decoded',id:data.id,text:String(out.text??''),windowEnd:data.timing?.end,lookahead:data.timing?.lookahead});
   }
  }finally{busy=false;}
 }catch(e){postMessage({type:'error',stage:data.type});}
};
