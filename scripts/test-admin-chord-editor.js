import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chordProToUG,ugToChordPro,chordRow,lyricLengthForEditor} from '../assets/admin-chord-editor.js';

const root=new URL('../songs/',import.meta.url);
const songs=fs.readdirSync(root).filter(f=>/\.(?:pro|cho)$/i.test(f));
for(const file of songs){
 const source=fs.readFileSync(new URL(file,root),'utf8').replace(/\r/g,'');
 assert.equal(ugToChordPro(chordProToUG(source)),source,file);
}
assert.equal(chordProToUG('[A]Slovo [D]další'),'A     D\nSlovo další');
assert.equal(ugToChordPro('A       D\nSlovo další'),'[A]Slovo da[D]lší');
assert.equal(ugToChordPro('C\tG\nabc def'),'[C]abc [G]def');
assert.equal(ugToChordPro('Am  N.C.\nTeď ticho'),'[Am]Teď [N.C.]ticho');
assert.equal(ugToChordPro('Am   G\n\nText'),'[Am]     [G]\n\nText');
assert.equal(ugToChordPro('[ch]Am[/ch]Slovo'),'[Am]Slovo');
assert.equal(chordProToUG('[Em][D]začátek'),'[Em][D]začátek','overlap is intentionally kept verbatim');
assert.equal(ugToChordPro(chordProToUG('A\n[chorus]\n[A]A\n{start_of_chorus: Dvakrát}\n[/:]B[:/]')),'A\n[chorus]\n[A]A\n{start_of_chorus: Dvakrát}\n[/:]B[:/]');
assert.equal(lyricLengthForEditor(' '.repeat(60)+'G#','ug'),0);
assert.equal(lyricLengthForEditor('bez akordu','ug'),10);
assert.equal(lyricLengthForEditor('[A]zpěv','chordpro'),4);
assert.ok(chordRow('Am7/G       B    H7    N.C.'));
console.log(songs.length+' songs: both formats round-trip exactly; manually moved chord, metadata, repeats and line limit: OK');
