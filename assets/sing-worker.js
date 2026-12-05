/* The only network requests are model/runtime downloads; microphone data is inferred in this worker. */
const RUNTIME_BASE='https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.6/dist/';
const RUNTIME=RUNTIME_BASE+'transformers.min.js';
const MODEL='onnx-community/whisper-tiny';
const REVISION='ff4177021cc41f7db950912b73ea4fdf7d01d8e7';
let pipelinePromise;
async function load(){
 if(!pipelinePromise) pipelinePromise=(async()=>{
  const {env,pipeline}=await import(RUNTIME);
  env.allowLocalModels=false; env.useBrowserCache=true;
  env.backends.onnx.wasm.numThreads=1;
  env.backends.onnx.wasm.wasmPaths=RUNTIME_BASE;
  return pipeline('automatic-speech-recognition',MODEL,{
   revision:REVISION,device:'wasm',dtype:'q8',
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
  if(data.type==='load'){await load();postMessage({type:'ready'});return;}
  if(data.type!=='decode')return;
  if(busy){postMessage({type:'decoded',id:data.id,text:''});return;}
  busy=true;
  try{
   const model=await load();
   const out=await model(data.audio,{language:data.language,task:'transcribe',max_new_tokens:40,return_timestamps:false});
   postMessage({type:'decoded',id:data.id,text:String(out.text??'')});
  }finally{busy=false;}
 }catch(e){postMessage({type:'error',stage:data.type});}
};
