import {logMel} from './sing-mel.js';
import {lineFromCtc} from './sing-align.js';

// FastConformer Czech CTC small by Vojtěch Drábek (comodoro), CC BY 4.0.
// https://huggingface.co/comodoro/stt_cs_fastconformer_ctc_small
// The original model is loaded, without modification, directly from its author.
const ortBase='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';
const base='https://huggingface.co/comodoro/stt_cs_fastconformer_ctc_small/resolve/48972df9209ab874a6d885cf4845f6c2c8c07dae/stt_cs_fastconformer_ctc_small_176_bf16';
async function asset(url){
 let cache;
 try{cache=await caches.open('zpj-audio-fastconformer-1');}catch{}
 const cached=cache?await cache.match(url):null;
 if(cached)return cached;
 const fresh=await fetch(url);
 if(!fresh.ok)throw Error('Model download failed: '+fresh.status);
 if(cache)cache.put(url,fresh.clone()).catch(()=>{});
 return fresh;
}
export async function makeCzechAligner(){
 const [ort,a,b]=await Promise.all([import(ortBase+'ort.wasm.min.mjs'),asset(base+'.int8.onnx'),asset(base+'.labels')]);
 ort.env.wasm.numThreads=1;ort.env.wasm.wasmPaths=ortBase;
 const [weights,text]=await Promise.all([a.arrayBuffer(),b.text()]);
 const labels=text.trim().split(/\r?\n/);
 const session=await ort.InferenceSession.create(weights,{executionProviders:['wasm']});
 return {async locate(audio,lines,cursor){
  const {values,length}=logMel(audio);
  const x=new ort.Tensor('float32',values,[1,80,length]);
  const l=new ort.Tensor('int64',BigInt64Array.of(BigInt(length)),[1]);
  const out=await session.run({audio_signal:x,length:l});
  try {return lineFromCtc(out.logprobs.data,out.logprobs.dims[1],labels,lines,cursor);}
  finally {out.logprobs.dispose?.();x.dispose?.();l.dispose?.();}
 }};
}
