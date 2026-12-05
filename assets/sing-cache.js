export const ctcCache='zpj-audio-fastconformer-1';
export const ctcBase='https://huggingface.co/comodoro/stt_cs_fastconformer_ctc_small/resolve/48972df9209ab874a6d885cf4845f6c2c8c07dae/stt_cs_fastconformer_ctc_small_176_bf16';
async function entries(){
 if(!await caches.has(ctcCache))return [null,[]];
 const cache=await caches.open(ctcCache);
 return [cache,(await cache.keys()).filter(req=>req.url.startsWith(ctcBase+'.'))];
}
export async function savedModel(){
 const [,requests]=await entries();
 const urls=requests.map(r=>r.url);
 return {stored:[ctcBase+'.labels',ctcBase+'.int8.onnx'].every(path=>urls.includes(path)),any:urls.length>0};
}
export async function eraseModel(){
 const [cache,requests]=await entries();
 if(cache)await Promise.all(requests.map(request=>cache.delete(request)));
 return !(await savedModel()).any;
}
