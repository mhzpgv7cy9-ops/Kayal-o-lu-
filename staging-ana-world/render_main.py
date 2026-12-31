"""19:00 original Turkish bulletin, existing V4 anchor and exact separate narration segments.
A preceding Python source verifier fetches only approved open-license source media.
No source sound, no stock music, no simulated current-event imagery."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont,ImageOps
from concurrent.futures import ThreadPoolExecutor
import subprocess,json,math,wave,os,sys,hashlib,re
P=Path(__file__).resolve().parent; A=P.parent/'night-presenter'
R=A/'rhubarb/Rhubarb-Lip-Sync-1.14.0-Linux/rhubarb'
FONT='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'; BOLD='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
D=json.loads((P/'feed-verified.json').read_text());photos=D['photos']; STORIES=D['stories']
for f in ('wav','adjusted','cues','clips','frames','media','out'):(P/f).mkdir(exist_ok=True)
def run(cmd):subprocess.run(cmd,check=True)
def ff(args):run(['ffmpeg','-hide_banner','-loglevel','error','-y','-filter_threads','1','-filter_complex_threads','1',*map(str,args)])
def probe(f):return json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(f)]))
def nframes(f):return int(probe(f)['streams'][0]['nb_frames'])
def ft(d,t,maxwidth,initial=32,bold=True):
 size=initial
 while size>13 and d.textlength(t,font=ImageFont.truetype(BOLD if bold else FONT,size))>maxwidth:size-=1
 return ImageFont.truetype(BOLD if bold else FONT,size)
def textfit(d,x,y,t,w,size,bold=True,color='white'):
 d.text((x,y),t,font=ft(d,t,w,size,bold),fill=color)
def segments():
 q=[{'name':'00-acilis','kind':'anchor','display_title':'19.00 ANA HABER','narration':D['opening']}]
 for s in STORIES:
  if s.get('intro','').strip():q.append({**s,'name':s['id']+'-anons','kind':'anchor','narration':s['intro']})
  if s.get('body','').strip():q.append({**s,'name':s['id']+'-haber','kind':'body','narration':s['body']})
 q.append({'name':'99-kapanis','kind':'anchor','display_title':'MÜNEVVER ŞİMŞEK | ANA HABER','narration':D['closing']})
 return q
def prepare_tts():
 rows=segments();(P/'feed.json').write_text(json.dumps({'headlines':rows},ensure_ascii=False,indent=2))
 (P/'metin.md').write_text('\n\n'.join(f"### {r['display_title']} · {'Sunucu' if r['kind']=='anchor' else 'Haber anlatımı'}\n\n{r['narration']}" for r in rows))
 print('tts',len(rows),'segments',sum(len(r['narration'].split()) for r in rows),'words',flush=True)
def header(row):
 im=Image.new('RGB',(1280,720),'#141b25');d=ImageDraw.Draw(im)
 d.rectangle((0,0,1280,88),fill='#620f22');d.rectangle((0,88,1280,93),fill='#f0c658')
 textfit(d,28,10,'19.00 ANA HABER',650,30)
 textfit(d,30,51,row.get('category','GÜNDEM'),800,21,False,color='#ffdc7e')
 textfit(d,894,25,'31 ARALIK 2026',360,27,color='#f2cc61')
 textfit(d,36,112,row['display_title'],1208,36,color='#ffd569')
 textfit(d,36,165,row['subtitle'],1208,24,False,color='#e9e9e8')
 d.rectangle((0,662,1280,720),fill='#620f23')
 textfit(d,36,675,row['source'],1200,20,False)
 return im,d
def card(row):
 im,d=header(row);rr=row['rows'];rh=min(95,414//len(rr))
 for i,line in enumerate(rr):
  y=216+i*rh;d.rounded_rectangle((35,y,1245,y+rh-10),radius=8,fill='#283545' if i%2==0 else '#1e2937')
  d.rectangle((35,y,42,y+rh-10),fill='#d9ad42')
  textfit(d,62,y+max(9,(rh-10-ft(d,line,1150,28).size)//2-2),line,1150,28)
 out=P/'frames'/f"{row['name']}-facts.png";im.save(out);return out
def asset_overlay(row,asset,alpha=True):
 im=Image.new('RGBA',(1280,720),(0,0,0,0) if alpha else (16,23,32,255));d=ImageDraw.Draw(im)
 d.rectangle((0,0,1280,54),fill='#620f23');d.rectangle((0,50,1280,54),fill='#efc653')
 textfit(d,22,10,row['display_title'],950,24,color='white')
 textfit(d,1004,10,'31 ARALIK 2026',251,19,color='#f4d260')
 d.rectangle((0,590,1280,720),fill='#111924');d.rectangle((0,590,1280,595),fill='#dcb84f')
 textfit(d,24,603,asset['label'],1232,24,color='#ffda73')
 # The license and author are kept on-screen for every source asset;
 # complete source URI and exact copyright statements are also in rights.json.
 cred=asset['credit'].replace('Unknown authorUnknown author','Bilinmeyen')
 textfit(d,24,635,cred+' | '+asset['license']+' | '+asset['licenseUrl'],1232,18,False)
 textfit(d,24,670,asset['note'],1232,18,False)
 return im
def photo_card(row,key):
 a=photos[key];im=Image.new('RGB',(1280,720),'#101720')
 photo=ImageOps.exif_transpose(Image.open(P/'media'/a['file'])).convert('RGB')
 photo.thumbnail((1280,536),Image.Resampling.LANCZOS)
 im.paste(photo,((1280-photo.width)//2,54+(536-photo.height)//2))
 ov=asset_overlay(row,a)
 im.paste(ov,(0,0),ov)
 out=P/'frames'/f"{row['name']}-{key}.png";im.save(out);return out
def enc(out,N):
 return ['-an','-frames:v',N,'-c:v','libx264','-preset','veryfast','-crf','26','-bf','0','-pix_fmt','yuv420p','-r','30','-g','300','-keyint_min','30','-sc_threshold','0','-threads','1','-movflags','+faststart',out]
def enc_card(im,N,out):
 ff(['-loop','1','-framerate','30','-i',im,*enc(out,N)])
def enc_clip(row,key,N,out):
 a=photos[key];p=P/'media'/a['file'];overlay=P/'frames'/f"{row['name']}-{key}-overlay.png"
 asset_overlay(row,a).save(overlay)
 # Keep actual movement at original rate, no audio and no looping.
 f='[0:v]fps=30,scale=1280:536:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:54+(536-ih)/2:color=0x101720,setsar=1,tpad=stop_mode=clone:stop_duration=0.15[x];[x][1:v]overlay=0:0[v]'
 ff(['-i',p,'-i',overlay,'-filter_complex',f,'-map','[v]',*enc(out,N)])
def prepare(row):
 n=row['name'];raw=P/'wav'/f'{n}.wav';tmp=P/'adjusted'/f'{n}-raw.wav';pad=P/'adjusted'/f'{n}.wav'
 ff(['-i',raw,'-af','highpass=f=70,loudnorm=I=-16:TP=-3:LRA=7','-ar','48000','-ac','1','-c:a','pcm_s16le',tmp])
 with wave.open(str(tmp)) as w:
  samples=w.getnframes();buf=w.readframes(samples)
 N=math.ceil(samples/1600)
 with wave.open(str(pad),'wb') as w:
  w.setnchannels(1);w.setsampwidth(2);w.setframerate(48000);w.writeframes(buf+b'\0\0'*(N*1600-samples))
 assert N>0
 return row,N,pad
def anchor(row,N,pad):
 n=row['name'];cue16=P/'cues'/f'{n}.wav';cue=P/'cues'/f'{n}.json'
 ff(['-i',pad,'-ar','16000','-ac','1','-c:a','pcm_s16le',cue16])
 run([str(R),'--threads','1','-r','phonetic','-f','json','-o',str(cue),str(cue16)])
 result=P/'clips'/f'{n}.mp4'
 env={**os.environ,'OPENBLAS_NUM_THREADS':'1','OMP_NUM_THREADS':'1','MKL_NUM_THREADS':'1'}
 subprocess.run([sys.executable,str(A/'render_anchor.py'),'--audio',str(pad),'--cues',str(cue),'--frames',str(N),'--start-frame','0','--title',row['display_title'],'--out',str(result)],check=True,env=env)
 assert nframes(result)==N
 return [result]
def body(row,N):
 order=row['assets'][:]
 if 'facts' not in order:order.append('facts')
 actual=[i for i in order if i!='facts'];assert actual
 # Balanced shot timing. A video is limited to its natural length, so the
 # remaining frames go to stills or the original verified-data card.
 min_frames=150
 shotN={};remaining=N
 videos=[x for x in order if x!='facts' and photos[x]['sourceType']=='video']
 for key in videos:
  cap=math.floor((photos[key]['duration']-.3)*30)
  shotN[key]=min(cap,max(min_frames,N//len(order)),600)
  remaining-=shotN[key]
 rest=[k for k in order if k not in videos]
 assert rest and remaining>=len(rest)*60,(row['name'],remaining)
 for i,key in enumerate(rest):
  z=remaining//(len(rest)-i);shotN[key]=z;remaining-=z
 out=[]
 for i,key in enumerate(order):
  n=shotN[key];result=P/'clips'/f"{row['name']}-{i:02d}.mp4"
  if key=='facts':enc_card(card(row),n,result)
  elif photos[key]['sourceType']=='photo':enc_card(photo_card(row,key),n,result)
  else:enc_clip(row,key,n,result)
  assert nframes(result)==n,(row['name'],key,n,nframes(result))
  out.append(result)
 return out
def render(item):
 row,N,pad=item
 paths=anchor(row,N,pad) if row['kind']=='anchor' else body(row,N)
 print(row['name'],N,row['kind'],len(paths),'shots',flush=True)
 return row,N,pad,paths
def main():
 if '--prepare' in sys.argv:prepare_tts();return
 rows=segments()
 assert all((P/'media'/a['file']).exists() for a in photos.values())
 with ThreadPoolExecutor(max_workers=2) as ex:items=list(ex.map(prepare,rows))
 with ThreadPoolExecutor(max_workers=2) as ex:out=list(ex.map(render,items))
 frames=sum(v[1] for v in out)
 paths=[path for _,_,_,pp in out for path in pp]
 (P/'concat.txt').write_text(''.join(f"file '{x}'\n" for x in paths))
 with wave.open(str(P/'master.wav'),'wb') as w:
  w.setnchannels(1);w.setsampwidth(2);w.setframerate(48000)
  for _,_,f,_ in out:
   with wave.open(str(f)) as r:w.writeframesraw(r.readframes(r.getnframes()))
 final=P/'out'/'ana-haber-dunya-turkiye-20261231-1900.mp4'
 ff(['-f','concat','-safe','0','-i',P/'concat.txt','-i',P/'master.wav','-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-ar','48000','-ac','2','-b:a','128k','-t',f'{frames/30:.9f}','-movflags','+faststart',final])
 d=probe(final);v,a=d['streams'];duration=float(d['format']['duration'])
 assert v['codec_name']=='h264' and int(v['nb_frames'])==frames and v['width']==1280 and v['height']==720 and v['r_frame_rate']=='30/1' and a['codec_name']=='aac' and a['sample_rate']=='48000' and a['channels']==2
 assert abs(float(v['duration'])-float(a['duration']))<.1
 assert final.stat().st_size<100_000_000
 run(['ffmpeg','-v','error','-xerror','-threads','2','-i',str(final),'-map','0:v','-map','0:a','-f','null','-'])
 audio=subprocess.run(['ffmpeg','-hide_banner','-nostats','-i',str(final),'-af','silencedetect=n=-45dB:d=1.7,volumedetect','-vn','-f','null','-'],capture_output=True,text=True,check=True)
 mean=float(re.search(r'mean_volume: (-?[0-9.]+) dB',audio.stderr).group(1));peak=float(re.search(r'max_volume: (-?[0-9.]+) dB',audio.stderr).group(1));silent=[float(x) for x in re.findall(r'silence_duration: ([0-9.]+)',audio.stderr)]
 assert -32<mean<-8 and peak<=0
 (P/'out'/'audio-levels.txt').write_text(audio.stderr[-6500:])
 meta={'id':'ana-haber-world-turkiye-20261231-1900','title':'Münevver Şimşek ile Ana Haber | Türkiye, Dünya, Ekonomi, Kültür Sanat','actualDuration':duration,'bytes':final.stat().st_size,'sha256':hashlib.sha256(final.read_bytes()).hexdigest(),'frames':frames,'fullDecodePassed':True,'format':'1280x720 H264 30 fps AAC 48 kHz stereo 128 kb/s','meanAudioDb':mean,'maxAudioDb':peak,'silencesOver1_7s':silent,'preparedAt':D['preparedAt'],'stories':len(STORIES),'assetCount':len(photos),'anchorSegments':sum(1 for row,*_ in out if row['kind']=='anchor'),'bodySegments':sum(1 for row,*_ in out if row['kind']=='body')}
 (P/'out'/'qa.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2))
 (P/'out'/'manifest.sha256').write_text(meta['sha256']+'  programme.mp4\n')
 (P/'out'/'probe.json').write_text(json.dumps(d,indent=2))
 ledger={'preparedAt':D['preparedAt'],'stories':[{k:s[k] for k in ('id','display_title','source','sourceUrls','assets')} for s in STORIES],'rightsMedia':list(photos.values()),'voice':'EMA offline single female neural voice; exact V4 fictional presenter with speech lip motion','musicUsed':False,'sourceAudioUsed':False}
 (P/'out'/'rights.json').write_text(json.dumps(ledger,ensure_ascii=False,indent=2))
 # Sample each actual anchor and B-roll midpoint; preserve representative
 # frames in durable contact sheets for visual review.
 thumbs=[];pos=0.0
 for row,N,pad,pp in out:
  mid=pos+N/60;dest=P/'frames'/f"{row['name']}-qa.jpg"
  ff(['-ss',f'{mid:.3f}','-i',final,'-frames:v','1',dest]);thumbs.append((row,dest));pos+=N/30
 for j in range(0,len(thumbs),12):
  grid=Image.new('RGB',(1280,720),'#101820');draw=ImageDraw.Draw(grid)
  for k,(row,f) in enumerate(thumbs[j:j+12]):
   im=ImageOps.contain(Image.open(f).convert('RGB'),(312,175))
   x=k%4*320;y=k//4*240;grid.paste(im,(x+(320-im.width)//2,y))
   textfit(draw,x+8,y+183,row['name'],304,14,False)
  grid.save(P/'out'/f'qa-contact-{j//12+1}.jpg',quality=90)
 print('ANA_HABER_QA_PASS',json.dumps(meta,ensure_ascii=False),flush=True)
if __name__=='__main__':main()
