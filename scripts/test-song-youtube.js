import assert from 'node:assert/strict';
import fs from 'node:fs';
import {videoId,sharedVideoId,searchURL} from '../assets/song-youtube.js';
const id='rhDU3viyBg8';
for(const input of [id,'https://youtu.be/'+id+'?feature=shared','https://www.youtube.com/watch?v='+id,'https://m.youtube.com/shorts/'+id])assert.equal(videoId(input),id);
for(const input of ['https://youtube.com.example.org/watch?v='+id,'https://www.youtube.com:8443/watch?v='+id,'javascript:alert(1)','https://example.com@youtube.com/watch?v='+id,'https://www.youtube.com/playlist?list='+id,'https://youtu.be/'+id+'/evil'])assert.equal(videoId(input),'');
assert.equal(new URL(searchURL('Jiří Schelinger','Šípková Růženka')).searchParams.get('search_query'),'Jiří Schelinger Šípková Růženka');
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8');
const songs=new Set(JSON.parse(read('data/songs.json')).map(x=>x.id));
for(const [song,vid] of Object.entries(JSON.parse(read('data/song-videos.json')))){
 assert.ok(songs.has(song),song);assert.equal(videoId(vid),vid);
}
const legacy={song:id};
const override='Pvmo4B46ZOE';
assert.equal(sharedVideoId('',legacy,'song'),id);
assert.equal(sharedVideoId(override,legacy,'song'),override);
assert.equal(sharedVideoId('none',legacy,'song'),'');
assert.equal(sharedVideoId('',null,'song'),'');
assert.equal(sharedVideoId('',{},'toString'),'');
const admin=read('admin.html');
assert.match(admin,/id="newYoutube"/);
assert.match(admin,/id="editYoutube"/);
assert.match(admin,/id: prev.id \|\| patch.file/);
assert.match(admin,/youtubeId \|\| 'none'/);
const html=read('song.html');
assert.ok(html.indexOf('id="song-video-dock"')>html.indexOf('id="view"'));
assert.match(html,/song-video-frame iframe\{[^}]*height:200px/);
for(const path of ['assets/song-youtube.js','data/song-videos.json'])assert.ok(read('sw.js').includes(path));
console.log('YouTube IDs, safe URLs, catalog references and dock CSS: OK');

const player=read('assets/song-youtube.js');
assert.doesNotMatch(player,/currentTime|getUserMedia|iframe_api|song-video-cues|scrollTo|highlight|wordPosition|enablejsapi/);
assert.doesNotMatch(html,/song-video-clock-note|song-video-progress|song-video-capture|video-current-row|video-current-chord/);
assert.doesNotMatch(read('sw.js'),/song-video-clock|song-video-words|song-video-cues/);
assert.match(html,/#song-video-dock\.video-has-frame #song-video-side\{display:none\}/);
assert.match(player,/frameBox\.replaceChildren\(\)/);
console.log('Video only: no YouTube clock, mic or lyrics integration; closing removes iframe.');
