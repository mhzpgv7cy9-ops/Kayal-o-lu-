import json,pathlib,math,subprocess,sys,wave,os,hashlib,collections
import numpy as np
from PIL import Image,ImageOps,ImageFilter,ImageEnhance,ImageDraw,ImageFont
P=pathlib.Path(__file__).resolve().parent;os.chdir(P)
script=json.load(open('script.json'));rights=json.load(open('media-rights.json'));byid={x['id']:x for x in rights}
assert len(byid)==len(set(x['image'] for x in script))
for rec in rights:
 assert rec['isPublicDomain'] and rec['license']=='CC0 1.0'
 assert hashlib.sha256(pathlib.Path(rec['preparedFile']).read_bytes()).hexdigest()==rec['preparedSha256']
W,H=1600,900;FPS=30;SR=48000;SAMPLE_PER_FRAME=SR//FPS
threads=int(os.environ.get('VIDEO_THREADS',2))
for d in ['clips','stills']:pathlib.Path(d).mkdir(exist_ok=True)
def run(c):subprocess.run(c,check=True,stdout=subprocess.DEVNULL)
cropmap={451833:(.04,.15,.96,.85),450384:(.04,.13,.96,.87),444891:(.05,.16,.95,.84),444897:(.04,.16,.96,.84),452296:(.015,.235,.985,.765),823310:(.02,.15,.98,.87)}
def photo(im,id,detail=False):
 # Authentic original image, modest crops to remove excess museum photography background.
 if id in cropmap:
  x0,y0,x1,y1=cropmap[id];im=im.crop(tuple(round(v*s) for v,s in zip((x0,y0,x1,y1),(im.width,im.height,im.width,im.height))))
 if detail:
  im=im.crop((round(im.width*.13),round(im.height*.11),round(im.width*.87),round(im.height*.89)))
 bg=ImageOps.fit(im,(W,H),method=Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(46))
 bg=ImageEnhance.Brightness(bg).enhance(.47)
 scale=min(1460/im.width,844/im.height)
 fg=im.resize((round(im.width*scale),round(im.height*scale)),Image.Resampling.LANCZOS)
 x=(W-fg.width)//2;y=(H-fg.height)//2
 shadow=Image.new('L',(W,H));dr=ImageDraw.Draw(shadow);dr.rectangle((x+3,y+4,x+fg.width+3,y+fg.height+4),fill=125)
 shadow=shadow.filter(ImageFilter.GaussianBlur(18));bg.paste((7,10,13),(0,0,W,H),shadow);bg.paste(fg,(x,y));return bg
def voice(path):
 with wave.open(str(path),'rb') as wav:
  assert wav.getframerate()==SR and wav.getnchannels()==1 and wav.getsampwidth()==2
  a=np.frombuffer(wav.readframes(wav.getnframes()),'<i2').astype(np.float32)/32768.
 assert np.isfinite(a).all()
 rms=math.sqrt(np.mean(a*a));peak=np.max(np.abs(a));assert rms>0.008 and peak>0.045,(path,rms,peak)
 gain=min(10**(-20/20)/rms,.92/peak);a=a*gain
 frames=math.ceil((len(a)+int(.32*SR))/SAMPLE_PER_FRAME)
 out=np.zeros(frames*SAMPLE_PER_FRAME,np.int16);out[:len(a)]=(a*32767).astype(np.int16)
 return out,frames,{'rmsDb':round(20*math.log10(max(rms*gain,1e-6)),2),'peakDb':round(20*math.log10(max(peak*gain,1e-6)),2),'originalSeconds':round(len(a)/SR,3)}
def clip(still,frames,out,idx):
 z="1+0.03*on/"+str(max(frames-1,1)) if idx%2==0 else "1.03-0.03*on/"+str(max(frames-1,1))
 vf=f"zoompan=z='{z}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=1280x720:fps=30,setsar=1"
 run(['ffmpeg','-v','error','-nostdin','-y','-loop','1','-framerate','30','-i',str(still),'-vf',vf,'-frames:v',str(frames),'-an','-c:v','libx264','-threads',str(threads),'-profile:v','high','-preset','veryfast','-crf','18','-maxrate','1500k','-bufsize','3000k','-pix_fmt','yuv420p','-g','60','-keyint_min','60','-sc_threshold','0','-video_track_timescale','90000',str(out)])
def render():
 seen=collections.Counter();manifest=[];queue=[];last=None;detail=False
 with wave.open('narration.wav','wb') as sound:
  sound.setnchannels(1);sound.setsampwidth(2);sound.setframerate(SR)
  for i,s in enumerate(script):
   a,n,levels=voice('wav/'+s['name']+'.wav');sound.writeframes(a.tobytes())
   rec=byid[s['image']];seen[s['image']]+=1
   img=Image.open(rec['preparedFile']).convert('RGB');detail=(last==s['image'] and not detail);last=s['image']
   frame=photo(img,s['image'],detail);still=pathlib.Path(f'stills/{i:03}.jpg');frame.save(still,quality=91,optimize=True)
   out=pathlib.Path(f'clips/{i:03}.mp4');clip(still,n,out,i);queue.append(out)
   manifest.append({'shot':i+1,'chapter':s['name'],'imageId':s['image'],'detail':detail,'frames':n,'seconds':round(n/FPS,3),**levels})
   print(i+1,s['name'],n,levels,flush=True)
  end=Image.new('RGB',(W,H),(19,25,33));d=ImageDraw.Draw(end)
  fontpath='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';b='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
  f=lambda n,t=False:ImageFont.truetype(b if t else fontpath,n)
  d.text((W//2,225),'İznik Çinisinin İzinde',font=f(68,True),anchor='mm',fill=(245,239,225))
  d.text((W//2,355),'Özgün Türkçe anlatım • Kayalıoğluspor TV',font=f(38),anchor='mm',fill=(222,230,236))
  d.text((W//2,470),'Gerçek eser fotoğrafları: The Metropolitan Museum of Art',font=f(34),anchor='mm',fill=(225,234,241))
  d.text((W//2,526),'Open Access / CC0 1.0 • metmuseum.org',font=f(30),anchor='mm',fill=(205,218,228))
  d.text((W//2,622),'Kültürel miras bilgisi: UNESCO • ich.unesco.org',font=f(30),anchor='mm',fill=(205,218,228))
  end.save('stills/credit.jpg',quality=91);n=180;out=pathlib.Path('clips/credit.mp4');clip('stills/credit.jpg',n,out,0);queue.append(out);sound.writeframes(np.zeros(n*SAMPLE_PER_FRAME,np.int16).tobytes())
  manifest.append({'shot':len(script)+1,'chapter':'closing-credit','frames':n,'seconds':6})
 pathlib.Path('shot-manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2))
 pathlib.Path('concat.txt').write_text(''.join("file '"+str(x)+"'\nduration "+str(m['frames']/FPS)+"\n" for x,m in zip(queue,manifest)))
 # Reset the concat clock by decoded frame number. A constant-rate final encode avoids rounded MP4 container durations accumulating between shots.
 count=sum(m['frames'] for m in manifest)
 run(['ffmpeg','-v','error','-nostdin','-y','-f','concat','-safe','0','-i','concat.txt','-vf','setpts=N/(30*TB)','-r','30','-fps_mode','cfr','-frames:v',str(count),'-an','-c:v','libx264','-threads',str(threads),'-profile:v','high','-preset','veryfast','-crf','24','-maxrate','370k','-bufsize','740k','-pix_fmt','yuv420p','-g','60','-keyint_min','60','-sc_threshold','0','-video_track_timescale','90000','video-only.mp4'])
 run(['ffmpeg','-v','error','-nostdin','-y','-i','video-only.mp4','-i','narration.wav','-map','0:v','-map','1:a','-c:v','copy','-af','loudnorm=I=-16:LRA=11:TP=-1.2,aresample=48000','-c:a','aac','-b:a','128k','-ar','48000','-ac','2','-movflags','+faststart','programme.mp4'])
 thumbs=Image.new('RGB',(1280,((len(manifest)+7)//8)*95),(18,20,22));d=ImageDraw.Draw(thumbs)
 for i,m in enumerate(manifest):
  name='stills/credit.jpg' if m['chapter']=='closing-credit' else f'stills/{i:03}.jpg'
  thumb=Image.open(name);thumb.thumbnail((156,87));x=(i%8)*160;y=(i//8)*95;thumbs.paste(thumb,(x,y));d.text((x+4,y+3),str(i+1),fill='white')
 thumbs.save('contact.jpg',quality=88)
if __name__=='__main__':render()
