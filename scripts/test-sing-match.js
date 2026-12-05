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

const {stepFromTranscript}=await import('../assets/sing-match.js');
const near=['Ráno vyšlo slunce','Ó!','Hej!','Modrý potok tiše běží','Zahrada voněla po dešti'].map(words);
const probe=(heard,lines=near)=>stepFromTranscript(lines,heard,0)?.anchor??null;
assert.equal(probe('modrý potok tiše běží'),3);
assert.equal(probe('Zahrada voněla po dešti'),null);
assert.equal(probe('hej'),null,'single short word is not enough for a skip');
assert.equal(probe('hej',[near[0],near[2]]),1,'single short word may match the next line');
assert.equal(probe('ráno vyšlo slunce',[near[0],near[1],near[0]]),null);
const shared=['Ráno vyšlo slunce','modrý potok','modrý potok tiše běží'].map(words);
assert.equal(probe('modrý potok',shared),1);
assert.equal(probe('modrý potok tiše běží',shared),2);
console.log('Whisper three-line recovery and short-line ambiguity: OK');
const farLines=['Ráno vyšlo slunce','Ó!','Hej!','Aj!','Bez shody','Tak všichni','To dáme','Další pokus','Modrý potok tiše běží'].map(words);
assert.equal(stepFromTranscript(farLines,'Modrý potok tiše běží',0,false,6),null);
assert.equal(stepFromTranscript(farLines,'Modrý potok tiše běží',0,false,9)?.anchor,8);
assert.equal(stepFromTranscript(farLines,'Modrý potok',0,false,9),null);
const extended=['Úvod',...Array.from({length:15},(_,i)=>'Nerozpoznaný řádek '+i),'Modrý potok tiše běží'].map(words);
assert.equal(stepFromTranscript(extended,'modrý potok tiše běží',0,false,12),null);
assert.equal(stepFromTranscript(extended,'modry potok tise bezi',0,false,18)?.anchor,16);
assert.equal(stepFromTranscript([...extended,extended.at(-1)],'modrý potok tiše běží',0,false,18),null);
assert.equal(stepFromTranscript([extended[0],extended.at(-1),...extended.slice(1)],'modrý potok tiše běží',0,false,18)?.anchor,1);
