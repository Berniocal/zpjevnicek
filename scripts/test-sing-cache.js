import assert from 'node:assert/strict';
import {ctcBase,ctcCache,whisperModels,savedModel,eraseModel} from '../assets/sing-cache.js';

class LocalCache {
 constructor(urls){this.urls=new Set(urls);}
 async keys(){return [...this.urls].map(url=>new Request(url));}
 async delete(request){return this.urls.delete(request.url);}
}
const weights=key=>{
 const [repo,rev]=whisperModels[key];
 return ['config.json','preprocessor_config.json','tokenizer.json','tokenizer_config.json','onnx/encoder_model_quantized.onnx','onnx/decoder_model_merged_quantized.onnx']
  .map(path=>`https://huggingface.co/${repo}/resolve/${rev}/${path}`);
};
const tiny=weights('tiny'),base=weights('base');
const sd=new Map([
 [ctcCache,new LocalCache([ctcBase+'.labels',ctcBase+'.int8.onnx'])],
 ['transformers-cache',new LocalCache([...tiny,...base,'https://huggingface.co/other/model/resolve/main/config.json','https://other.invalid/onnx-community/whisper-tiny/resolve/config.json'])],
 ['zpj-dyn-v1',new LocalCache(['https://bernio.cz/zpjevnicek/songs/a.pro'])]
]);
globalThis.caches={has:async name=>sd.has(name),open:async name=>sd.get(name)};

for(const model of ['ctc','tiny','base'])assert.deepEqual(await savedModel(model),{stored:true,any:true});
sd.get('transformers-cache').urls.delete(tiny[0]);
assert.deepEqual(await savedModel('tiny'),{stored:false,any:true});
assert.equal(await eraseModel('tiny'),true);
assert.equal(await eraseModel('ctc'),true);
assert.deepEqual(await savedModel('tiny'),{stored:false,any:false});
assert.deepEqual(await savedModel('ctc'),{stored:false,any:false});
assert.deepEqual(await savedModel('base'),{stored:true,any:true});
assert.equal(sd.get('transformers-cache').urls.size,base.length+2);
assert.equal(sd.get('zpj-dyn-v1').urls.size,1);
console.log('Complete and partial downloads; model removal scoped to model, preserving other models and songs: OK');
