from PIL import Image,ImageOps,ImageDraw,ImageFilter,ImageFont,ImageEnhance
import pathlib,subprocess,json,math,hashlib,os,sys,wave,time
P=pathlib.Path(__file__).resolve().parent
A=P/'assets';M=P/'prepared';S=P/'scenes';O=P/'output'; V=P/'voice'
for x in (M,S,O):x.mkdir(exist_ok=True)
feed=json.loads((P/'feed-final.json').read_text())['headlines']
rights=json.loads((P/'rights.json').read_text())
rows={r['id']:r for r in rights['sourceMedia']}
FPS=30;W,H=1280,720
font='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';fontb='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
def cmd(args):subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-filter_threads','1','-filter_complex_threads','1',*map(str,args)],check=True)
def probe(f):return json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(f)]))
def asset(i):
 p=A/rows[i]['localFile'];assert p.exists(),p;return p
def dur(p):return float(probe(p)['format']['duration'])
def source_image(i,v):
 p=asset(i)
 if p.suffix=='.webm':
  pic=M/f'{i:02}-still{v}.jpg'
  if not pic.exists():cmd(['-ss',round(dur(p)*(.27 if v%2==0 else .73),3),'-i',p,'-frames:v','1','-q:v','2',pic])
  p=pic
 return ImageOps.exif_transpose(Image.open(p)).convert('RGB')
def crop_rows(im):
 import numpy as np
 ar=np.asarray(im);rows=np.flatnonzero(ar.max(axis=(1,2))>18)
 if len(rows) and 1<rows[0]<ar.shape[0]//4 and ar.shape[0]*.75<rows[-1]<ar.shape[0]-2:
  y=int(rows[0])//2*2;h=(int(rows[-1])+1-y)//2*2
  return y,h
 return None
def background(i,v):
 p=M/f'{i:02}-bg-{v}.jpg'
 if p.exists():return p
 im=source_image(i,v)
 if asset(i).suffix=='.webm':
  c=crop_rows(im)
  if c:im=im.crop((0,c[0],im.width,c[0]+c[1]))
 bg=ImageOps.fit(im,(1600,900),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(45))
 bg=ImageEnhance.Brightness(bg).enhance(.42)
 front=ImageOps.contain(im,(1540,830),Image.Resampling.LANCZOS)
 bg.paste(front,((1600-front.width)//2,(900-front.height)//2-14))
 bg.save(p,quality=93,subsampling=0)
 return p
def label(i,opening=False):
 p=M/f'{i:02}-{"open" if opening else "label"}.png'
 if p.exists():return p
 im=Image.new('RGBA',(W,H));d=ImageDraw.Draw(im)
 f=ImageFont.truetype(fontb,22);txt=rows[i]['label'];w=int(d.textlength(txt,font=f))+36
 if w>W-40:f=ImageFont.truetype(fontb,18);w=int(d.textlength(txt,font=f))+36
 d.rounded_rectangle((20,H-55,20+w,H-12),radius=5,fill=(9,13,18,214))
 d.rectangle((20,H-55,25,H-12),fill=(241,199,56,255))
 d.text((34,H-47),txt,font=f,fill=(247,247,240,255))
 if opening:
  f1=ImageFont.truetype(fontb,40);f2=ImageFont.truetype(font,23)
  d.rounded_rectangle((38,60,680,166),radius=5,fill=(9,14,20,220))
  d.rectangle((38,60,46,166),fill=(241,199,56,255))
  d.text((60,70),'TRİBÜNLERİN HİKÂYESİ',font=f1,fill='white')
  d.text((60,124),'Futbolun mahalleyle buluşması',font=f2,fill=(235,211,154))
 im.save(p);return p
def enc(out,fr):return ['-map','[v]','-an','-frames:v',fr,'-c:v','libx264','-preset','veryfast','-crf','24','-maxrate','1050k','-bufsize','2100k','-threads','2','-g','60','-keyint_min','60','-sc_threshold','0','-pix_fmt','yuv420p','-r',30,'-video_track_timescale','90000','-movflags','+faststart',out]
def still(i,fr,v,out,opening=False):
 bg=background(i,v);lp=label(i,opening)
 zmax=1.035 if i in (7,8,9,10,13) else 1.055
 z=(f'1+{zmax-1:.4f}*on/{max(1,fr-1)}' if v%2==0 else f'{zmax:.4f}-{zmax-1:.4f}*on/{max(1,fr-1)}')
 filt=f"[0:v]zoompan=z='{z}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d={fr}:s=1280x720:fps=30,setsar=1[base];[base][1:v]overlay=0:0:shortest=0[v]"
 cmd(['-i',bg,'-i',lp,'-filter_complex',filt,*enc(out,fr)])
def clip(i,fr,start,out):
 p=asset(i);lp=label(i)
 c=crop_rows(source_image(i,4));crop=f'crop=iw:{c[1]}:0:{c[0]},' if c else ""
 filt=f"[0:v]{crop}fps=30,split=2[a][b];[a]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,boxblur=28:8,eq=brightness=-0.18[bg];[b]scale=1280:720:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1,tpad=stop_mode=clone:stop_duration=0.25[base];[base][1:v]overlay=0:0[v]"
 cmd(['-ss',round(start,3),'-i',p,'-i',lp,'-filter_complex',filt,*enc(out,fr)])
def concat(paths,out):
 f=out.with_suffix('.concat');f.write_text(''.join(f"file '{str(x.resolve())}'\n" for x in paths));cmd(['-f','concat','-safe','0','-i',f,'-c','copy','-movflags','+faststart',out])
def frame_count(p):return int(probe(p)['streams'][0]['nb_frames'])
def audio_frame_count(path):
 with wave.open(str(path),'rb') as w:
  assert w.getnchannels()==1 and w.getsampwidth()==2 and w.getframerate()==48000
  return (w.getnframes()+1599)//1600
def render_scene(h):
 n=h['name'];wav=V/(n+'.wav');fr=audio_frame_count(wav);base=fr//len(h['assets']);left=fr;shots=[]
 for j,i in enumerate(h['assets']):
  allotted=base if j<len(h['assets'])-1 else left;left-=allotted
  a=asset(i)
  if a.suffix=='.webm':
   occurrences=[x['name'] for x in feed if i in x['assets']]
   idx=occurrences.index(n);section=(dur(a)-.4)/len(occurrences)
   count=max(1,min(allotted,int(section*FPS)))
   shot=S/f'{n}-{j:02}a.mp4';clip(i,count,idx*section,shot);act=frame_count(shot);shots.append(shot)
   if allotted>act:
    shot=S/f'{n}-{j:02}b.mp4';still(i,allotted-act,idx%2,shot);shots.append(shot)
  else:
   if n=='01-acilis' and j==0:
    shot=S/f'{n}-{j:02}-open.mp4';still(i,120,0,shot,True);shots.append(shot);allotted-=120
   shot=S/f'{n}-{j:02}.mp4';still(i,allotted,(int(n[:2])+j)%2,shot);shots.append(shot)
 actual=sum(frame_count(s) for s in shots)
 assert actual==fr,(n,actual,fr)
 print(n,fr,'frames',len(shots),'shots',flush=True)
 return shots,fr
def build_chapter(c):
 allshots=[];meta=[];combined=O/f'chapter-{c}.wav'
 with wave.open(str(combined),'wb') as dst:
  dst.setnchannels(1);dst.setsampwidth(2);dst.setframerate(48000)
  for h in (z for z in feed if z['chapter']==c):
   shots,fr=render_scene(h);allshots.extend(shots)
   with wave.open(str(V/(h['name']+'.wav')),'rb') as a:
    buf=a.readframes(a.getnframes());pad=fr*1600-a.getnframes()
    assert 0<=pad<1600;dst.writeframes(buf+b'\x00\x00'*pad)
   meta.append({'name':h['name'],'frames':fr,'shots':len(shots),'visualAssets':h['assets']})
 vr=O/f'chapter-{c}-video.mp4';concat(allshots,vr)
 frames=sum(x['frames'] for x in meta)
 assert frame_count(vr)==frames
 out=O/f'Tribunlerin-Hikayesi-Bolum-{c}.mp4'
 cmd(['-i',vr,'-i',combined,'-filter_complex','[1:a]highpass=f=65,lowpass=f=14000,loudnorm=I=-16:TP=-1.5:LRA=9,aresample=48000,apad[a]','-map','0:v','-map','[a]','-c:v','copy','-c:a','aac','-b:a','128k','-ac','2','-ar','48000','-t',f'{frames/FPS:.6f}','-movflags','+faststart',out])
 p=probe(out);vs=p['streams'][0];a=p['streams'][1]
 assert vs['codec_name']=='h264' and int(vs['nb_frames'])==frames and vs['width']==1280 and vs['height']==720 and vs['r_frame_rate']=='30/1' and a['codec_name']=='aac' and a['sample_rate']=='48000' and a['channels']==2 and out.stat().st_size<100_000_000
 subprocess.run(['ffmpeg','-v','error','-xerror','-i',str(out),'-map','0:v','-map','0:a','-f','null','-'],check=True)
 loud=subprocess.run(['ffmpeg','-hide_banner','-nostats','-i',str(out),'-af','ebur128','-vn','-f','null','-'],capture_output=True,text=True,check=True)
 (O/f'chapter-{c}-loudness.txt').write_text(loud.stderr[-600:])
 # Verify representative decoded visual frames, not just metadata. Contact sheet
 # consists of first frame after each scene midpoint (small factual labels).
 thumbs=[]
 pos=0.0
 for m in meta:
  t=pos+m['frames']/FPS/2
  path=M/f'qa-{c}-{m["name"]}.jpg';cmd(['-ss',f'{t:.3f}','-i',out,'-frames:v','1',path]);thumbs.append((m,path));pos+=m['frames']/FPS
 contact=Image.new('RGB',(1280,800),(17,21,25));d=ImageDraw.Draw(contact);f=ImageFont.truetype(font,14)
 for k,(m,path) in enumerate(thumbs):
  im=ImageOps.contain(Image.open(path).convert('RGB'),(310,175))
  x=k%4*320;y=k//4*200
  contact.paste(im,(x+(320-im.width)//2,y));d.text((x+7,y+178),m['name'],font=f,fill='white')
 contact.save(O/f'chapter-{c}-qa.jpg',quality=92)
 obj={'file':out.name,'chapter':c,'duration':float(p['format']['duration']),'frames':frames,'size':out.stat().st_size,'sha256':hashlib.sha256(out.read_bytes()).hexdigest(),'video':'h264','width':1280,'height':720,'fps':30,'audio':'aac','sampleRate':48000,'channels':2,'decodedAV':'pass','scenes':meta,'loudness':loud.stderr[-600:]}
 (O/f'chapter-{c}-manifest.json').write_text(json.dumps(obj,ensure_ascii=False,indent=2))
 print(json.dumps(obj,ensure_ascii=False),flush=True)
if __name__=='__main__':
 for c in map(int,sys.argv[1:] or ['1','2','3']):build_chapter(c)
