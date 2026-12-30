#!/usr/bin/env python3
"""Offline edit of authorized existing club programme bytes, preserving every AAC packet."""
import hashlib,json,pathlib,subprocess,sys,tempfile,os,math
from fractions import Fraction
ROOT=pathlib.Path(__file__).resolve().parent
CONFIG=json.load(open(ROOT/'configuration.json'))
def run(cmd,**kw):return subprocess.run(cmd,check=True,**kw)
def digest(path):
 h=hashlib.sha256()
 with open(path,'rb') as f:
  for b in iter(lambda:f.read(1024*1024),b''):h.update(b)
 return h.hexdigest()
def probe(p):return json.loads(run(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(p)],stdout=subprocess.PIPE).stdout)
def audiohash(p):return run(['ffmpeg','-hide_banner','-v','error','-i',str(p),'-map','0:a:0','-c:a','copy','-f','streamhash','-hash','sha256','-'],stdout=subprocess.PIPE).stdout.decode().strip()
def fetch(url,p,sha=None):
 if not p.exists() or (sha and digest(p)!=sha):
  run(['curl','-fsSL','--retry','3','--max-time','600',url,'-o',str(p)])
 if sha:assert digest(p)==sha,(p,'source SHA mismatch')
def frame(v):return round(v*30)
FILTER="[0:v]crop=912:684:184:10,setsar=1,split[a][b];[a]scale=1280:960:flags=bicubic,crop=1280:720,boxblur=30:2,eq=contrast=.82:brightness=-.025[bg];[b]scale=960:720:flags=lanczos[fg];[bg][fg]overlay=160:0:shortest=1,format=yuv420p"
# Only CC BY mandatory source credit, separate closing card; no other title/logo/panel.
CREDIT="drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf:text='Hans Berge - Landsrendet 1927 paa Kongsberg':fontsize=31:fontcolor=white:x=(w-tw)/2:y=270,drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf:text='Norveç Millî Kütüphanesi | CC BY 4.0':fontsize=28:fontcolor=white:x=(w-tw)/2:y=320,drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf:text='creativecommons.org/licenses/by/4.0/':fontsize=23:fontcolor=white:x=(w-tw)/2:y=369,drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf:text='Görüntü düzenlendi; Türkçe anlatım eklendi.':fontsize=24:fontcolor=white:x=(w-tw)/2:y=418"
ENC=['-an','-c:v','libx264','-preset','veryfast','-crf','24','-maxrate','1400k','-bufsize','2800k','-pix_fmt','yuv420p','-r','30','-g','60','-keyint_min','30','-sc_threshold','0','-bf','0','-threads','2','-movflags','+faststart','-video_track_timescale','15360']
def render(i,spec,config,stage=None):
 local=ROOT/f'part-{i:02}'; local.mkdir(exist_ok=True,parents=True)
 source=local/'original.mp4'; fetch(spec['url'],source,spec['sha256'])
 rp=local/'original-rights.json'; fetch(spec['source'],rp)
 original=probe(source)
 v=next(x for x in original['streams'] if x['codec_type']=='video')
 a=next(x for x in original['streams'] if x['codec_type']=='audio')
 n=int(v['nb_frames']); assert v['r_frame_rate']=='30/1' and v['width']==1280 and v['height']==720
 # replace exact timeline ranges with nearby safe motion excerpts, each same length.
 pieces=[]; cursor=0
 for b in config.get('replace',[]):
  x,y,ref=frame(b[0]),min(n,frame(b[1])),frame(b[2])
  if x>cursor: pieces.append((cursor,x-cursor,'original'))
  assert x>=cursor and y>x and ref+(y-x)<=n,(i,b,n)
  pieces.append((ref,y-x,'same-film nearby footage'));cursor=y
 if config.get('credit'):
  end=n-5*30
  assert cursor<=end
  if cursor<end:pieces.append((cursor,end-cursor,'original'));cursor=end
  pieces.append((0,n-cursor,'credit'));cursor=n
 if cursor<n:pieces.append((cursor,n-cursor,'original'))
 assert sum(x[1] for x in pieces)==n
 target=(stage or ROOT)/f'part-{i:02}';target.mkdir(parents=True,exist_ok=True)
 with tempfile.TemporaryDirectory(prefix='render-',dir=local) as td:
  tmp=pathlib.Path(td); l=[]
  for j,(start,count,typ) in enumerate(pieces):
   p=tmp/f'{j:03}.mp4'
   if typ=='credit':
    cmd=['ffmpeg','-v','error','-y','-f','lavfi','-i','color=c=0x161616:s=1280x720:r=30','-vf',CREDIT]
   else:
    cmd=['ffmpeg','-v','error','-y','-threads','2','-ss',f'{start/30:.9f}','-i',str(source),'-filter_complex_threads','2','-filter_complex',FILTER+'[v]','-map','[v]']
   run(cmd+['-frames:v',str(count)]+ENC+[str(p)])
   assert int(next(s for s in probe(p)['streams'] if s['codec_type']=='video')['nb_frames'])==count,(i,j,count)
   l.append("file '"+str(p)+"'\n")
  (tmp/'list.txt').write_text(''.join(l))
  out=target/'programme.mp4'
  run(['ffmpeg','-v','error','-y','-f','concat','-safe','0','-i',str(tmp/'list.txt'),'-i',str(source),'-map','0:v:0','-map','1:a:0','-c','copy','-movflags','+faststart','-metadata',f'comment=Archive edited from {spec["source"]}',str(out)])
 assert out.stat().st_size<95_000_000,(i,'Git staging file too large'); outp=probe(out);ov=next(s for s in outp['streams'] if s['codec_type']=='video');oa=next(s for s in outp['streams'] if s['codec_type']=='audio')
 assert int(ov['nb_frames'])==n and ov['r_frame_rate']=='30/1' and ov['width']==1280 and ov['height']==720,(i,ov['nb_frames'],n)
 assert audiohash(source)==audiohash(out),(i,'audio packet SHA mismatch')
 assert a['sample_rate']==oa['sample_rate'] and a['channels']==oa['channels']
 assert abs(float(v['duration'])-float(ov['duration']))<=.034,(i,'duration error')
 # Full decode both streams (fail on corruption).
 run(['ffmpeg','-v','error','-xerror','-threads','2','-i',str(out),'-map','0:v:0','-map','0:a:0','-f','null','-'])
 rights=json.load(open(rp))
 rr={'originalCatalogue':spec,'originalRights':rights,'newEdits':'Removed inserted club frame/logo/title/credit strip; retained entire original central image with same-scene blurred sides. Manually reviewed original historical title-card ranges replaced with nearby genuine footage from same film; never represented as newly filmed. Original AAC packets copied unchanged; no new music. Source identification and archival disclaimers retained here. CC BY attribution in separate 5s closing card only, if required.','changes':config,'replacementTimeline':pieces,'attribution':rights.get('source',rights.get('chapter'))}
 if i in (3,5):rr['historicalArchiveDisclaimer']='Original introductory note: it is uncertain whether surviving footage is complete. Earlier factual narrative retained.'
 (target/'rights.json').write_text(json.dumps(rr,ensure_ascii=False,indent=2))
 qa={'id':spec['id'],'title':spec['title'],'newSha256':digest(out),'bytes':out.stat().st_size,'frames':n,'durationSeconds':float(ov['duration']),'dimensions':[1280,720],'videoCodec':ov['codec_name'],'pixelFormat':ov['pix_fmt'],'audioCodec':oa['codec_name'],'audioRate':int(oa['sample_rate']),'audioChannels':oa['channels'],'audioPacketHash':audiohash(out),'sameAudioPackets':True,'sourceSha256':digest(source),'fullDecode':'PASS','visualReplacement':config,'credit5s':bool(config.get('credit'))}
 (target/'qa.json').write_text(json.dumps(qa,ensure_ascii=False,indent=2))
 print(json.dumps(qa,ensure_ascii=False),flush=True);return qa
if __name__=='__main__':
 stage=pathlib.Path(sys.argv[1]).resolve(); stage.mkdir(exist_ok=True,parents=True)
 indices=[int(x) for x in sys.argv[2:]] or list(range(1,8))
 allqa=[]
 for i in indices: allqa.append(render(i,CONFIG['originals'][i-1],CONFIG['parts'][str(i)],stage))
 (stage/'qa.json').write_text(json.dumps(allqa,ensure_ascii=False,indent=2))
