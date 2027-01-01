import json, pathlib, subprocess, math, wave, sys, concurrent.futures, re, hashlib
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageOps
import render_solo as rig
P=pathlib.Path(__file__).resolve().parent
R=pathlib.Path(sys.argv[1]); F=json.loads((P/'feed.json').read_text()); ROWS=F['headlines']; PH=F['photos']
O=P/'output'; O.mkdir(exist_ok=True); WAV=P/'wav'; WAV.mkdir(exist_ok=True)
FONT='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'; BOLD='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
def run(a): subprocess.run(a,check=True)
def font(n,b=False): return ImageFont.truetype(BOLD if b else FONT,n)
def textwrap(d,t,f,maxw):
 a=[];s=''
 for w in t.split():
  v=s+' '+w if s else w
  if d.textlength(v,font=f)>maxw and s:a.append(s);s=w
  else:s=v
 if s:a.append(s)
 return a
def card(row,photo=None):
 dark=row.get('category') == 'TÜRKİYE • TAZİYE'; im=Image.new('RGB',(1280,720),(14,20,31) if not dark else (25,25,25))
 d=ImageDraw.Draw(im); d.rectangle((0,0,1280,12),fill=(183,29,43) if not dark else (115,115,115));d.rectangle((0,620,1280,720),fill=(14,16,20))
 d.text((42,28),'KAYALIOĞLUSPOR TV  |  1 OCAK 2027  •  GECE BÜLTENİ',font=font(21,True),fill=(231,234,240))
 title=row['lowerThird']; ff=font(31,True)
 while d.textlength(title,font=ff)>1190:ff=font(ff.size-1,True)
 d.text((42,70),title,font=ff,fill=(248,248,248))
 if photo and (P/photo['file']).exists():
  src=Image.open(P/photo['file']).convert('RGB');src.thumbnail((1190,460),Image.Resampling.LANCZOS)
  im.paste(src,((1280-src.width)//2,137+(460-src.height)//2));d=ImageDraw.Draw(im)
  label={'archive':'ARŞİV','representative':'TEMSİLİ GÖRSEL','actual':''}[photo['visualKind']]
  if label:
   bf=font(26,True); w=int(d.textlength(label,font=bf));d.rounded_rectangle((1280-w-62,16,1248,60),radius=4,fill=(5,8,12));d.text((1280-w-51,23),label,font=bf,fill='white')
  d.text((42,634),photo['label'],font=font(19,True),fill='white')
  line=photo['credit']+' | '+photo['license'];d.text((42,662),line,font=font(15),fill=(205,211,222))
  d.text((42,685),photo['note'][:135],font=font(13),fill=(205,211,222))
 else:
  y=160
  for v in row['rows']:
   ls=textwrap(d,v,font(33,True),1125)
   for z in ls:
    d.text((64,y),z,font=font(33,True),fill=(230,233,237));y+=43
   y+=17
  d.text((42,642),'HABER BİLGİLERİ  |  01.01.2027',font=font(23,True),fill='white')
  d.text((42,681),'Güncel doğrulanmış veriler',font=font(16),fill=(205,211,222))
 return im
# Only genuine user-supplied memorial crop and rights-cleared actual archival images; download before rendering.
for name,p in PH.items():
 if p.get('download'):
  try:
   run(['curl','-fLsS','--retry','2','--max-time','45',p['download'],'-o',str(P/p['file'])])
   with Image.open(P/p['file']) as q:q.verify()
  except Exception:
   (P/p['file']).unlink(missing_ok=True)
# EQ/pronunciation maintained. Pad all speech to exact video frames.
assets=[]; audioaudit=[]
with wave.open(str(P/'master.wav'),'wb') as master:
 master.setnchannels(1);master.setsampwidth(2);master.setframerate(48000)
 for i,row in enumerate(ROWS):
  n=row['name'];raw=pathlib.Path('night-news/wav')/(n+'.wav');out=WAV/(n+'.wav');tmp=WAV/(n+'.raw.wav')
  af='highpass=f=70,equalizer=f=220:t=q:w=0.8:g=1.1,equalizer=f=3000:t=q:w=1:g=0.8,equalizer=f=6800:t=q:w=1:g=-1.5,acompressor=threshold=-18dB:ratio=1.7:attack=12:release=110:makeup=1'
  run(['ffmpeg','-v','error','-y','-i',str(raw),'-af',af,'-ar','48000','-ac','1','-c:a','pcm_s16le',str(tmp)])
  with wave.open(str(tmp)) as s:a=np.frombuffer(s.readframes(s.getnframes()),dtype='<i2')
  a=np.concatenate((np.zeros(1920,dtype='<i2'),a,np.zeros(round(row['pauseAfterMs']/1000*48000),dtype='<i2')))
  N=math.ceil(len(a)/1600);a=np.pad(a,(0,N*1600-len(a)));master.writeframesraw(a.astype('<i2').tobytes())
  audioaudit.append({'name':n,'frames':N,'seconds':N/30})
  # Present the headline, then story imagery under narration, then camera anchor returns.
  first=min(120,N//3); last=min(90,N//4); mid=N-first-last
  for j,(ss,nn,kind) in enumerate([(0,first,'studio'),(first,mid,'card'),(first+mid,last,'studio')]):
   if nn<1:continue
   if kind=='studio':assets.append((i,j,row,ss,nn,a[ss*1600:(ss+nn)*1600],None))
   else:
    pv=[PH[p] for p in row['photo'] if p in PH and (P/PH[p]['file']).exists()]
    slides=([None]+pv) if pv else [None]
    if row['name']=='03-akhisar' and pv:slides=pv
    # Real video footage is never repeated or stretched to fill a slide.
    counts=[nn*(k+1)//len(slides)-nn*k//len(slides) for k in range(len(slides))]
    saved=0
    for k,ph in enumerate(slides):
     if ph and ph.get('videoFile'):
      cap=int(ph['videoSeconds']*30+1e-5)
      before=counts[k];counts[k]=min(counts[k],cap);saved+=before-counts[k]
    counts[0]+=saved
    assert sum(counts)==nn
    cursor=0
    for k,(ph,nframes) in enumerate(zip(slides,counts)):
     if nframes:assets.append((i,j*10+k,row,ss+cursor,nframes,None,ph))
     cursor+=nframes
def render(arg):
 i,j,row,ss,nn,a,ph=arg;n=f'{i:02d}-{j:02d}';out=O/(n+'.mp4')
 if a is not None:
  src=WAV/(n+'.wav'); low=WAV/(n+'.16.wav'); cues=WAV/(n+'.json');tmp=O/(n+'.tmp.mp4')
  with wave.open(str(src),'wb') as w:w.setnchannels(1);w.setsampwidth(2);w.setframerate(48000);w.writeframes(a.astype('<i2').tobytes())
  run(['ffmpeg','-v','error','-y','-i',str(src),'-ar','16000','-ac','1',str(low)])
  run(['rhubarb/Rhubarb-Lip-Sync-1.14.0-Linux/rhubarb','--threads','1','-r','phonetic','-f','json','-o',str(cues),str(low)])
  audit=rig.render_seg(row,i,src,cues,tmp)
  run(['ffmpeg','-v','error','-y','-i',str(tmp),'-map','0:v','-c:v','copy','-an',str(out)]);tmp.unlink()
 else:
  png=O/(n+'.png');card(row,ph).save(png)
  if ph and ph.get('videoFile'):
   clip=P/ph['videoFile']
   assert hashlib.sha256(clip.read_bytes()).hexdigest()==ph['videoSHA256']
   assert nn<=int(ph['videoSeconds']*30+1e-5)
   # Only silent source picture; informational label/credits stay visible on every frame.
   run(['ffmpeg','-v','error','-y','-loop','1','-framerate','30','-i',str(png),'-i',str(clip),'-filter_complex_threads','1','-filter_complex','[1:v]fps=30,scale=800:450,tpad=stop_mode=clone:stop_duration=0.2[v];[0:v][v]overlay=240:142:shortest=1[out]','-map','[out]','-an','-frames:v',str(nn),'-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-r','30','-g','60','-bf','0','-threads','2',str(out)])
   audit={'visual':'video','photo':ph['label'],'videoSourceSHA256':ph['videoSHA256'],'visualKind':ph['visualKind'],'sourceAudioUsed':False}
  else:
   run(['ffmpeg','-v','error','-y','-loop','1','-framerate','30','-i',str(png),'-an','-t',f'{nn/30:.9f}','-frames:v',str(nn),'-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-r','30','-g','60','-bf','0','-threads','2',str(out)])
   audit={'visual':'photo' if ph else 'fact card','photo':ph['label'] if ph else None}
 return (str(out),nn,audit)
# Preserve source sequence (not sorting by temporary names).
with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:res=list(pool.map(render,assets))
(P/'concat.txt').write_text(''.join("file '"+p+"'\nduration "+str(n/30)+"\n" for p,n,a in res))
(R/'motion-audit.json').write_text(json.dumps([{'file':p.split('/')[-1],'frames':n,'audit':a} for p,n,a in res],indent=2))
(R/'prosody-audit.json').write_text(json.dumps(audioaudit,indent=2))
print('Rendered exact frames',sum(n for p,n,a in res))
