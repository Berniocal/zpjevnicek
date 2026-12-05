#!/usr/bin/env python3
# Only BPM, track identity, and a source link. Never download media or lyrics.
import argparse,json,re,subprocess,time,unicodedata,threading
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime,timezone
from pathlib import Path
from urllib.parse import urlencode

base='https://api.reccobeats.com'
request_lock=threading.Lock()
next_allowed=0.0
def key(file):return file.removeprefix('songs/').removesuffix('.pro')
def plain(s):
 return ''.join(c for c in unicodedata.normalize('NFKD',s or '') if not unicodedata.combining(c))
def norm(s):
 return ' '.join(re.findall(r'[a-z0-9]+',plain(s).lower()))
def get(path,params=None):
 url=base+path+('?' + urlencode(params) if params else '')
 for attempt in range(2):
  global next_allowed
  with request_lock:
   remaining=next_allowed-time.monotonic()
   if remaining>0:time.sleep(remaining)
   next_allowed=time.monotonic()+.80
  cmd=subprocess.run(['curl','-sS','--max-time','10','-A','Mozilla/5.0','-w','\n%{http_code}',url],capture_output=True,text=True)
  code=cmd.stdout.rsplit('\n',1)[-1]
  if code=='429':
   with request_lock:next_allowed=max(next_allowed,time.monotonic()+60)
   continue
  if code=='200':
   try:return json.loads(cmd.stdout.rsplit('\n',1)[0])
   except ValueError: pass
  if code=='404':return {}
  if attempt==0 and code in ('000','502','503','504'):continue
  raise RuntimeError(f'{path} HTTP {code}')
 raise RuntimeError('rate limited')
def relevant(item, title,artist):
 return norm(item.get('trackTitle'))==norm(title) and any(norm(a.get('name'))==norm(artist) for a in item.get('artists',[]))

def lookup(song,existing):
 slug=key(song['file'])
 descriptor={'slug':slug,'title':song.get('title',''),'artist':song.get('author','')}
 title,artist=descriptor['title'],descriptor['artist']
 if slug in existing:return {**descriptor,'status':'existing'},None
 if not artist or norm(artist) in ('lidova','pohadkova','neznamy','traditional'):
  return {**descriptor,'status':'ambiguous artist'},None
 suggestions={}
 simplified=norm(title)
 for term in dict.fromkeys((simplified,title.strip())):
  if not term: continue
  query=get('/v1/track/search',{'searchText':term,'size':40})
  for item in query.get('content',[]):
   if relevant(item,title,artist):
    suggestions.setdefault(item.get('isrc') or item['id'],item)
  if suggestions:break
 if not suggestions:return {**descriptor,'status':'no exact recording'},None
 if len(suggestions)>3:return {**descriptor,'status':'multiple distinct recordings'},None
 tempi=[]
 for item in suggestions.values():
  identity=item['id']
  feature=get('/v1/track/'+identity+'/audio-features')
  bpm=feature.get('tempo')
  if feature.get('id')!=identity or not isinstance(bpm,(int,float)) or not 40<=bpm<=250:continue
  if feature.get('isrc') and item.get('isrc') and feature['isrc']!=item['isrc']:continue
  tempi.append((bpm,item))
 if len(tempi)!=len(suggestions) or not tempi or max(x[0] for x in tempi)-min(x[0] for x in tempi)>4:
  return {**descriptor,'status':'versions differ or lack tempo','candidates':len(suggestions)},None
 bpm,item=tempi[0]
 reference={'bpm':round(bpm),'recording':item['trackTitle']+' · '+', '.join(a['name'] for a in item['artists']),
            'source':'ReccoBeats','url':base+'/v1/track/'+item['id']+'/audio-features'}
 if item.get('href','').startswith('https://open.spotify.com/track/'):reference['track']=item['href']
 if item.get('isrc'):reference['isrc']=item['isrc']
 return {**descriptor,'status':'verified'},reference

def main():
 parser=argparse.ArgumentParser()
 parser.add_argument('--catalog',default='data/songs.json')
 parser.add_argument('--existing',default='data/song-tempos.json')
 parser.add_argument('--out',default='tempo-results')
 args=parser.parse_args()
 out=Path(args.out);out.mkdir(parents=True,exist_ok=True)
 catalog=json.loads(Path(args.catalog).read_text())
 existing=json.loads(Path(args.existing).read_text())['songs'] if Path(args.existing).is_file() else {}
 accepted={}; audit=[]
 def process(song):
  try:return lookup(song,existing)
  except Exception as e:return {'slug':key(song['file']),'status':'error','reason':str(e)},None
 def save():
  data={'version':1,'updatedAt':datetime.now(timezone.utc).isoformat(timespec='seconds'),'songs':dict(sorted(accepted.items()))}
  (out/'song-tempos-proposed.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
  (out/'lookup-audit.json').write_text(json.dumps({'totalSongs':len(catalog),'alreadyKnown':len(existing),'checked':len(audit),'result':audit},ensure_ascii=False,indent=2)+'\n')
 save()
 with ThreadPoolExecutor(max_workers=5) as pool:
  for i,(item,ref) in enumerate(pool.map(process,catalog),1):
   audit.append(item)
   if ref:accepted[item['slug']]=ref
   if i%10==0 or i==len(catalog):save();print(i,len(catalog),'accepted',len(accepted),flush=True)
if __name__=='__main__':main()
