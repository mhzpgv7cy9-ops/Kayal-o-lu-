from PIL import Image, ImageOps, ImageDraw, ImageFont
import json, os, subprocess, sys, math
from pathlib import Path
p=Path(__file__).resolve().parent
d=json.loads((p/'feed.json').read_text())
W,H=1280,720
F='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
FB='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
def font(n,b=False): return ImageFont.truetype(FB if b else F,n)
def wrap(draw,t,f,maxw):
 lines=[]; s=''
 for w in t.split():
  n=(s+' '+w).strip()
  if s and draw.textlength(n,font=f)>maxw: lines.append(s); s=w
  else:s=n
 if s:lines.append(s)
 return lines
def line(draw,xy,t,f,fill):
 draw.text(xy,t,font=f,fill=fill,stroke_width=0)
def card(h,i):
 im=Image.new('RGB',(W,H),(15,19,27));dr=ImageDraw.Draw(im)
 dr.rectangle((0,0,W,63),fill=(125,21,45));dr.rectangle((0,63,W,66),fill=(246,198,36))
 line(dr,(32,15),h['block'],font(27,True),(255,255,255))
 date='30 ARALIK 2026 · 16.00'
 line(dr,(W-32-dr.textlength(date,font=font(22,True)),19),date,font(22,True),(255,232,162))
 photo=ImageOps.exif_transpose(Image.open(p/h['photo']['file'])).convert('RGB')
 photo.thumbnail((800,516),Image.Resampling.LANCZOS)
 # upscale small image only proportionally to fit, never crop
 if photo.width<795 and photo.height<510:
  factor=min(800/photo.width,516/photo.height)
  photo=photo.resize((round(photo.width*factor),round(photo.height*factor)),Image.Resampling.LANCZOS)
 dr.rectangle((23,81,831,605),fill=(8,11,17))
 im.paste(photo,(27+(800-photo.width)//2,85+(516-photo.height)//2))
 dr.rectangle((27,605,827,640),fill=(38,43,52))
 cap='ARŞİV · '+h['photo']['caption']
 for size in (20,18,16):
  ff=font(size,True)
  if dr.textlength(cap,font=ff)<=780: break
 line(dr,(37,612),cap,ff,(255,239,185))
 dr.rectangle((849,81,1253,640),fill=(26,32,43))
 dr.rectangle((849,81,855,640),fill=(246,198,36))
 f=font(37,True); y=108
 for l in wrap(dr,h['displayTitle'],f,366):
  line(dr,(870,y),l,f,(251,252,255)); y+=47
 y+=23
 for b in h['facts']:
  dr.ellipse((872,y+11,881,y+20),fill=(246,198,36))
  for l in wrap(dr,b,font(23,True),340):
   line(dr,(891,y),l,font(23,True),(223,228,238));y+=31
  y+=20
 if y>625: raise ValueError(f'overflow {i} {y}')
 dr.rectangle((0,653,W,H),fill=(25,28,36))
 credit=h['photo']['credit']+' · '+h['photo']['license']+' · '+h['photo']['license_url']
 ff=font(16)
 if dr.textlength(credit,font=ff)>1200: ff=font(14)
 line(dr,(28,659),credit,ff,(214,222,236))
 line(dr,(28,686),'Arşiv görseli; güncel olayın çekimi değildir. Görsel orantılı boyutlandırılmıştır. · Yapay zekâ seslendirmesi',font(15),(180,188,205))
 im.save(p/f'card-{i}.png')
for i,h in enumerate(d['headlines']): card(h,i)
if '--cards-only' in sys.argv: sys.exit(0)
# Expected four WAVs provided after validation. 
for i in range(len(d['headlines'])):
 audio=p/f'news-{i}.wav'
 if not audio.exists():raise FileNotFoundError(audio)
 subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-loop','1','-i',str(p/f'card-{i}.png'),'-i',str(audio),'-vf','format=yuv420p','-tune','stillimage','-c:v','libx264','-preset','fast','-crf','24','-r','30','-c:a','aac','-b:a','128k','-ar','48000','-ac','2','-shortest','-threads','2',str(p/f'part-{i}.mp4')],check=True)
(p/'concat.txt').write_text(''.join(f"file 'part-{i}.mp4'\n" for i in range(len(d['headlines']))))
subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-f','concat','-safe','0','-i',str(p/'concat.txt'),'-c','copy','-movflags','+faststart',str(p/'tv-programme.mp4')],check=True)
