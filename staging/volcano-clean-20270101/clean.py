"""Clean editorial USGS montage: original archive video and separately verified stills; original voice packets untouched."""
import pathlib,os,sys,json,subprocess,hashlib,re,concurrent.futures
from PIL import Image,ImageOps,ImageFilter,ImageDraw,ImageFont
P=pathlib.Path(__file__).resolve().parent;os.chdir(P)
D=json.loads((P/'clean.json').read_text())
def sha(f):
 with open(f,'rb') as a:return hashlib.file_digest(a,'sha256').hexdigest()
def run(c,**kw):subprocess.run(list(map(str,c)),check=True,**kw)
def probe(f):return json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(f)]))
def dl(x):
 f=P/(x['id']+'.img')
 if not f.exists():run(['curl','-fsSL','--retry','2','--max-time','180',x['url'],'-o',str(f)+'.tmp']);pathlib.Path(str(f)+'.tmp').rename(f)
 assert f.stat().st_size==x['bytes'] and sha(f)==x['sha256'],('still hash mismatch',x['id'])
 im=Image.open(f);im.load();assert list(im.size)==x['dimensions']
 return x
def picture(x):
 f=P/(x['id']+'.img');im=ImageOps.exif_transpose(Image.open(f)).convert('RGB')
 bg=ImageOps.fit(im,(1280,720),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(24));bg=Image.blend(bg,Image.new('RGB',bg.size,'black'),.12)
 fg=ImageOps.contain(im,(1280,720),Image.Resampling.LANCZOS);bg.paste(fg,((1280-fg.width)//2,(720-fg.height)//2))
 overlay=Image.new('RGBA',bg.size,(0,0,0,0));d=ImageDraw.Draw(overlay);d.rectangle((0,680,1279,719),fill=(0,0,0,155))
 font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',15);bold=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',16)
 d.text((18,681),'USGS Hawaiian Volcano Observatory  |  '+x['credit']+'  |  Kamu malı  |  usgs.gov',font=font,fill='white')
 d.text((18,700),x['date']+'  |  Kīlauea  |  GERÇEK ARŞİV FOTOĞRAFI',font=bold,fill='white')
 out=P/(x['id']+'.jpg');Image.alpha_composite(bg.convert('RGBA'),overlay).convert('RGB').save(out,quality=96,subsampling=0)
 return out
def audio_hash(f):
 return subprocess.check_output(['ffmpeg','-nostdin','-v','error','-i',str(f),'-map','0:a:0','-c','copy','-f','hash','-hash','sha256','-'],text=True).strip()
def levels(f):
 r=subprocess.run(['ffmpeg','-nostdin','-hide_banner','-nostats','-i',str(f),'-map','0:a:0','-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True,check=True).stderr;t=r[r.rfind('Summary:'):]
 return {'integratedLUFS':float(re.search(r'^\s*I:\s*(-?\d+\.\d+) LUFS',t,re.M).group(1)),'truePeakDBTP':float(re.search(r'^\s*Peak:\s*(-?\d+\.\d+) dBFS',t,re.M).group(1))}
def episode(ep,photos):
 n=ep['part'];dur=ep['qa']['durationSeconds'];assert dur in (360,540)
 src=P/f'original{n}.mp4';base=ep['base']
 run(['curl','-fsSL','--max-time','180',base+'/'+ep['qa']['file'],'-o',src]);assert sha(src)==ep['qa']['sha256'] and src.stat().st_size==ep['qa']['sizeBytes']
 rights=json.loads(subprocess.check_output(['curl','-fsSL','--max-time','60',base+'/rights.json']))
 origA=audio_hash(src);files=[];prev=0
 intervals=[]
 for a,b,key in ep['replacements']:
  assert 0<=prev<=a<b<=dur
  if a>prev:intervals.append((prev,a,None))
  intervals.append((a,b,key));prev=b
 if prev<dur:intervals.append((prev,dur,None))
 for i,(a,b,key) in enumerate(intervals):
  out=P/f'p{n}-segment{i}.mp4';frames=(b-a)*30
  assert isinstance(frames,int) and frames>0
  opts=['-loop','1','-framerate','30','-i',picture(photos[key])] if key else ['-ss',str(a),'-i',src]
  run(['ffmpeg','-nostdin','-v','error','-y','-threads','2',*opts,'-map','0:v:0','-an','-frames:v',str(frames),'-t',str(b-a),'-vf','setsar=1,format=yuv420p','-c:v','libx264','-preset','veryfast','-crf','25','-maxrate','650k','-bufsize','1300k','-g','60','-keyint_min','30','-sc_threshold','0','-profile:v','main','-level','3.1','-threads','3','-movflags','+faststart',out])
  v=probe(out)['streams'][0];assert int(v['nb_frames'])==frames and abs(float(v['duration'])-(b-a))<.02 and v['avg_frame_rate']=='30/1'
  files.append(out);print('SEGMENT',n,a,b,key,flush=True)
 concat=P/f'concat{n}.txt';concat.write_text(''.join(f"file '{f.name}'\n" for f in files));folder=P/'out'/f'p{n}';folder.mkdir(parents=True,exist_ok=True);target=folder/ep['qa']['file'].replace('.mp4','-clean.mp4')
 run(['ffmpeg','-nostdin','-v','error','-y','-f','concat','-safe','0','-i',concat,'-i',src,'-map','0:v:0','-map','1:a:0','-c','copy','-movflags','+faststart',target])
 run(['ffmpeg','-nostdin','-v','error','-xerror','-threads','2','-i',target,'-map','0:v:0','-map','0:a:0','-f','null','-'])
 pr=probe(target);v,a=pr['streams'];assert v['codec_name']=='h264' and v['width']==1280 and v['height']==720 and v['avg_frame_rate']=='30/1' and int(v['nb_frames'])==dur*30
 assert a['codec_name']=='aac' and a['sample_rate']=='48000' and a['channels']==2 and abs(float(a['duration'])-dur)<.05 and abs(float(v['duration'])-dur)<.05
 assert target.stat().st_size<75000000 and audio_hash(target)==origA
 l=levels(target);assert -19.5<=l['integratedLUFS']<=-14.5 and l['truePeakDBTP']<=-1
 q=dict(ep['qa']);q.update(file=target.name,sha256=sha(target),sizeBytes=target.stat().st_size,loudness=l,fullDecodePassed=True,originalAudioPacketHash=origA,audioUnchanged=True,originalEditSha256=sha(src),removedSourceCardsSeconds=sum(b-a for a,b,_ in ep['replacements']),stillCount=len(ep['replacements']))
 rights.update(originalEdit=base,originalEditSha256=sha(src),replacementStills=[dict(photos[k],startSeconds=a,endSeconds=b) for a,b,k in ep['replacements']],visualTreatment='Original real archival video retained except original title/intro/outro black cards replaced by independently verified public-domain event-related USGS photographs. Archive image fitted proportionately, same-image blurred side fill, date/creator/source strip. No artificially generated imagery or added music. Original Turkish narration unchanged.')
 (folder/'rights.json').write_text(json.dumps(rights,ensure_ascii=False,indent=2)+'\n');(folder/'qa.json').write_text(json.dumps(q,ensure_ascii=False,indent=2)+'\n');(folder/'manifest.sha256').write_text(q['sha256']+'  '+target.name+'\n')
 for i,(a,b,k) in enumerate(ep['replacements']):
  run(['ffmpeg','-nostdin','-v','error','-ss',str((a+b)/2),'-i',target,'-frames:v','1','-vf','scale=640:360','-q:v','3','-y',folder/f'clean-preview{i}.jpg'])
 print('CLEAN QA',json.dumps(q,ensure_ascii=False),flush=True)
def main():
 photos={x['id']:x for x in D['photos']}
 with concurrent.futures.ThreadPoolExecutor(max_workers=3) as e:list(e.map(dl,photos.values()))
 for ep in D['episodes']:episode(ep,photos)
if __name__=='__main__':main()
