import assert from 'node:assert/strict';
import {ctcBase,ctcCache,savedModel,eraseModel} from '../assets/sing-cache.js';

class LocalCache {
 constructor(urls){this.urls=new Set(urls);}
 async keys(){return [...this.urls].map(url=>new Request(url));}
 async delete(request){return this.urls.delete(request.url);}
}
const sd=new Map([
 [ctcCache,new LocalCache([ctcBase+'.labels',ctcBase+'.int8.onnx'])],
 ['transformers-cache',new LocalCache(['https://huggingface.co/onnx-community/whisper-tiny/resolve/main/config.json'])],
 ['zpj-dyn-v1',new LocalCache(['https://bernio.cz/zpjevnicek/songs/a.pro'])]
]);
globalThis.caches={has:async name=>sd.has(name),open:async name=>sd.get(name)};
assert.deepEqual(await savedModel(),{stored:true,any:true});
sd.get(ctcCache).urls.delete(ctcBase+'.labels');
assert.deepEqual(await savedModel(),{stored:false,any:true});
assert.equal(await eraseModel(),true);
assert.deepEqual(await savedModel(),{stored:false,any:false});
assert.equal(sd.get('transformers-cache').urls.size,1,'legacy unrelated caches are not touched automatically');
assert.equal(sd.get('zpj-dyn-v1').urls.size,1,'offline song remains');
console.log('Complete and partial Czech model; removal preserves other caches and songs: OK');
