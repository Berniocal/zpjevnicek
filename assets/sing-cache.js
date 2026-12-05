export const ctcCache='zpj-audio-fastconformer-1';
export const ctcBase='https://huggingface.co/comodoro/stt_cs_fastconformer_ctc_small/resolve/48972df9209ab874a6d885cf4845f6c2c8c07dae/stt_cs_fastconformer_ctc_small_176_bf16';
export const whisperModels={
 tiny:['onnx-community/whisper-tiny','ff4177021cc41f7db950912b73ea4fdf7d01d8e7'],
 base:['onnx-community/whisper-base','27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c']
};
async function entries(key){
 if(key!=='ctc'&&!Object.hasOwn(whisperModels,key))return [null,[]];
 const name=key==='ctc'?ctcCache:'transformers-cache';
 if(!await caches.has(name))return [null,[]];
 const cache=await caches.open(name);
 const [repo]=whisperModels[key]??[];
 const requests=(await cache.keys()).filter(req=>{
  const url=new URL(req.url);
  return url.origin==='https://huggingface.co'&&(key==='ctc'
   ? req.url.startsWith(ctcBase+'.')
   : url.pathname.startsWith('/'+repo+'/resolve/'));
 });
 return [cache,requests];
}
export async function savedModel(key){
 const [,requests]=await entries(key);
 const urls=requests.map(r=>r.url);
 const required=key==='ctc'?[ctcBase+'.labels',ctcBase+'.int8.onnx']
  :['config.json','preprocessor_config.json','tokenizer.json','tokenizer_config.json','onnx/encoder_model_quantized.onnx','onnx/decoder_model_merged_quantized.onnx']
     .map(path=>{const [repo,rev]=whisperModels[key];return 'https://huggingface.co/'+repo+'/resolve/'+rev+'/'+path;});
 return {stored:required.every(path=>urls.includes(path)),any:urls.length>0};
}
export async function eraseModel(key){
 const [cache,requests]=await entries(key);
 if(cache)await Promise.all(requests.map(request=>cache.delete(request)));
 return !(await savedModel(key)).any;
}
