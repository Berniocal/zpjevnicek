import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const ctx={};
vm.createContext(ctx);
vm.runInContext(readFileSync('assets/book-editor-a5-v5.js','utf8'),ctx);
const e=ctx.ZpjBookEditor;
const list=x=>Array.from(x);
test('řazení zachová identity a má konzistentní pozici při přetažení nahoru i dolů',()=>{
 const ids=['a','b','c','d'];
 assert.deepEqual(list(e.move(ids,0,e.dropPosition(0,2,true,ids.length))),['b','c','a','d']);
 assert.deepEqual(list(e.move(ids,3,e.dropPosition(3,0,false,ids.length))),['d','a','b','c']);
 assert.deepEqual(list(e.move(ids,1,e.dropPosition(1,2,false,ids.length))),ids);
 assert.deepEqual(list(e.move(ids,1,1.3)),ids);
 assert.deepEqual(ids,['a','b','c','d']);
});
test('uložený výběr může mít další písně, ale nikdy duplicity nebo chybějící položku',()=>{
 const known=new Map([['a',{}],['b',{}],['c',{}]]);
 const chosen=e.sanitize({ids:['c','a','c','smazaná'],title:'  Můj   zpěvník ',photo:'https://example.com/externi.jpg'},known,['a','b']);
 assert.deepEqual(list(chosen.ids),['c','a']);
 assert.equal(chosen.title,'Můj zpěvník');
 assert.equal(chosen.photo,'');
 assert.deepEqual(list(e.sanitize(null,known,['a','b']).ids),['a','b']);
 assert.equal(e.sanitize({ids:['a'],photo:'data:image/jpeg;base64,AAAA'},known,['a']).photo,'data:image/jpeg;base64,AAAA');
});
