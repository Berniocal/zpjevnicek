import assert from 'node:assert/strict';
import {findLine,words} from '../assets/sing-match.js';
const lyrics=[
 'Ranní světlo září nad zelenou loukou',
 'Drobné kapky padají mezi stromy',
 'Pojď a zkus se chvíli zastavit',
 'Písnička čeká na tebe',
 'Pod tmavou skálou potok tiše zpívá',
 'Písnička čeká na tebe',
 'Vyjdeme spolu znovu až do hor'
].map(words);
assert.deepEqual(words(' Příliš žluťoučký KŮŇ! '),['prilis','zlutoucky','kun']);
assert.equal(findLine(lyrics,'ranni svetlo zari nad',-1),0);
assert.equal(findLine(lyrics,'svetlo zari nad zelenou loukou drobne kapky padaji',0),1);
assert.equal(findLine(lyrics,'pisnicka ceka na tebe',2),3);
assert.equal(findLine(lyrics,'pisnicka ceka na tebe',4),5);
assert.equal(findLine(lyrics,'drobne kapky padaji mezi stromy',4),null);
assert.equal(findLine(lyrics,'kapky',0),null);
assert.equal(findLine(lyrics,'nesouvisi to s pisnickou',0),null);
console.log('Local matching, accents, later lines, double refrain and silence/false matches: OK');
assert.equal(findLine(lyrics,'drobna kapky dnes padaji mezi stromy',0),1);
assert.equal(findLine(lyrics,'ranni svetlo zari nad zelenou loukou ... drobne kapky padaji',0),1);
assert.equal(findLine(lyrics,'neznámé zvuky',2),null);
