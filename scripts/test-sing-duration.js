import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DurationRecovery,VideoProgress,vocalProfile,vocalPosition,timeFromVocalPosition,dockClearance,mappedVideoDuration,positionAt,readVideoDuration,saveVideoDuration,validDuration} from '../assets/sing-duration.js';

assert.equal(positionAt(90,180,30),15);
assert.equal(positionAt(180,180,30),30);
assert.equal(positionAt(210,180,30),30);
assert.equal(positionAt(15,0,40),0);
for(const value of [0,19,1801,null,'142',NaN,Infinity]) assert.equal(validDuration(value),null);
const r=new DurationRecovery();
let confirmed={index:0,time:0},shown={index:0},p=null;
for(let t=0;t<=18;t++)assert.equal(r.step(t*.1,confirmed,shown,30,150,true),null,'No estimate while the line can still be active');
for(let t=19;t<=200;t++) p=r.step(t*.1,confirmed,shown,30,150,true);
assert.ok(p>2&&p<3,'Continued music can advance beyond the old two-row limit');
const held=p;
for(let t=201;t<=350;t++)assert.equal(r.step(t*.1,confirmed,shown,30,150,false),null);
assert.equal(r.step(35.1,confirmed,shown,30,150,true),held,'Silence does not add time');
shown={index:4};confirmed={index:4,time:36};
assert.equal(r.step(36,confirmed,shown,30,150,true),null,'Reliable recognition immediately resets the estimate clock');
for(let t=361;t<=420;t++)assert.equal(r.step(t*.1,confirmed,shown,30,150,true),null);
for(let t=421;t<=2600;t++)p=r.step(t*.1,confirmed,shown,30,150,true);
assert.equal(p,29,'Never moves beyond the last row');
r.reset();assert.equal(r.step(0,null,{index:0},30,150,true),null);
const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
assert.equal(saveVideoDuration('GpV38HpaSmA',271,storage),271);
assert.equal(readVideoDuration('GpV38HpaSmA',storage),271);
assert.equal(readVideoDuration('XrV38HpaSmA',storage),null,'Different recording never reuses saved duration');
const load=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const durations=load('data/song-video-durations.json'),videos=load('data/song-videos.json');
for(const [song,r] of Object.entries(durations)){
 assert.equal(r.video,videos[song]);
 assert.equal(mappedVideoDuration(durations,song,videos[song]),r.duration);
 assert.equal(mappedVideoDuration(durations,song,'XrV38HpaSmA'),null);
 assert.deepEqual(Object.keys(r).sort(),['duration','video']);
}
console.log('Recording-specific duration, smooth score fraction, silence, recognizer reset and final row: OK');

const player=new VideoProgress();
assert.equal(player.sample(0,-1,0),false);
assert.equal(player.sample(.12,-1,160),false);
assert.equal(player.sample(.31,-1,330),true,'Mobile reports progress even before the player state');
assert.equal(player.moving,true);
assert.equal(player.sample(.32,2,350),false,'Explicit pause interrupts inferred playback');
assert.equal(player.sample(75,2,530),false,'One seek does not invent a playing clock');
assert.equal(player.sample(75,2,710),false);
assert.equal(player.sample(75,1,730),true,'Documented playing state remains supported');
assert.equal(player.sample(76.5,0,1800),false,'End stops');
console.log('Player clock fallback: stale state, real movement, pauses, scrubs and end: OK');

const windows=load('data/song-vocal-windows.json');
for(const [song,r] of Object.entries(windows)){
 assert.equal(r.video,videos[song]);
 assert.match(r.source,/^https:\/\/lrclib\.net\/api\/get\/\d+$/);
 assert.equal(vocalProfile(windows,song,r.video,r.duration),r.singing);
 assert.equal(vocalProfile(windows,song,r.video,r.duration+5),null);
 assert.equal(vocalProfile(windows,song,'00000000000',r.duration),null);
 assert.equal(vocalPosition(r.singing[0][0]-.01,r.duration,40,r.singing),0);
 assert.equal(vocalPosition(r.singing.at(-1)[1]+.01,r.duration,40,r.singing),40);
 for(let i=1;i<r.singing.length;i++){
  const [a,b]=[r.singing[i-1][1],r.singing[i][0]];
  assert.equal(vocalPosition(a,r.duration,40,r.singing),vocalPosition((a+b)/2,r.duration,40,r.singing),'instrumental gap holds position');
 }
 for(const i of [1,10,26,39]){
  const t=timeFromVocalPosition(i,r.duration,40,r.singing);
  assert.ok(Math.abs(vocalPosition(t,r.duration,40,r.singing)-i)<.001,'pause/resume preserves position');
 }
}
assert.equal(vocalPosition(90,180,30,null),15,'no made-up intro for an unknown recording');
assert.equal(dockClearance(100,900,520,480),140);
assert.equal(dockClearance(100,103,520,480),103);
assert.equal(dockClearance(100,900,420,480),100);
console.log('Eight recording-specific profiles: intro, breaks, outro, matching video and dock clearance: OK');
