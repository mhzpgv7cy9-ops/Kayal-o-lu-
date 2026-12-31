import json,pathlib,math,subprocess,sys,wave,os,hashlib,collections,re
import numpy as np
from PIL import Image,ImageOps,ImageFilter,ImageEnhance,ImageDraw,ImageFont
P=pathlib.Path(__file__).resolve().parent;os.chdir(P)
script=json.load(open('script.json'));rights=json.load(open('media-rights.json'));byid={x['id']:x for x in rights}
assert len(byid)==len(set(x['image'] for x in script))
for rec in rights:
 assert rec['isPublicDomain'] and rec['license']=='CC0 1.0'
 assert hashlib.sha256(pathlib.Path(rec['preparedFile']).read_bytes()).hexdigest()==rec['preparedSha256']
W,H=1600,900;FPS=30;SR=48000;PER=1600;TARGET=34650;CREDIT=180
threads=int(os.environ.get('VIDEO_THREADS',3))
for d in ['clips','stills','retimed']:pathlib.Path(d).mkdir(exist_ok=True)
def run(c,**kw):return subprocess.run(c,check=True,**kw)
def retime():
 raw=[]
 for s in script:
  with wave.open('wav/'+s['name']+'.wav','rb') as w:
   assert w.getframerate()==SR and w.getnchannels()==1 and w.getsampwidth()==2
   raw.append(w.getnframes())
 ideal=(TARGET-CREDIT-len(script)*10)*PER
 tempo=sum(raw)/ideal
 for k in range(3):
  assert .83<=tempo<=1.13,('unexpected speech duration prevents natural timing',tempo)
  arrays=[]
  for s in script:
   b=run(['ffmpeg','-v','error','-nostdin','-i','wav/'+s['name']+'.wav','-af',f'atempo={tempo:.8f}','-ac','1','-ar','48000','-f','s16le','-'],capture_output=True).stdout
   a=np.frombuffer(b,'<i2').astype(np.float64)/32768.;assert np.isfinite(a).all() and np.sqrt(np.mean(a*a))>.008
   arrays.append(a)
  ms=[math.ceil(len(a)/PER) for a in arrays];remaining=TARGET-CREDIT-sum(ms)
  if len(script)*5<=remaining<=len(script)*18:break
  tempo*=sum(len(a) for a in arrays)/ideal
 else:raise ValueError('Cannot fit natural pacing')
 pauses=[(i+1)*remaining//len(script)-i*remaining//len(script) for i in range(len(script))]
 rows=[]
 for s,a,n,g,orig in zip(script,arrays,ms,pauses,raw):
  fp='retimed/'+s['name']+'.wav'
  with wave.open(fp,'wb') as w:w.setnchannels(1);w.setsampwidth(2);w.setframerate(SR);w.writeframes(np.clip(a*32767,-32768,32767).astype('<i2').tobytes())
  rows.append({'name':s['name'],'imageId':s['image'],'frames':n+g,'retimedSeconds':round(len(a)/SR,3),'sourceSeconds':round(orig/SR,3),'pauseFrames':g})
 rows.append({'name':'closing-credit','frames':CREDIT})
 assert sum(x['frames'] for x in rows)==TARGET
 (P/'shot-manifest.json').write_text(json.dumps(rows,indent=2,ensure_ascii=False))
 (P/'timing.json').write_text(json.dumps({'targetSeconds':TARGET/FPS,'originalVoiceSeconds':sum(raw)/SR,'tempo':tempo,'actualVoiceSeconds':sum(len(a) for a in arrays)/SR,'pauseRangeFrames':[min(pauses),max(pauses)],'creditSeconds':CREDIT/FPS},indent=2))
 return rows
def photo(im,detail=False):
 # Full authentic photograph visible; a detail view crops only the actual photograph.
 if detail:
  w,h=im.size;im=im.crop((round(w*.13),round(h*.11),round(w*.87),round(h*.89)))
 bg=ImageOps.fit(im,(W,H),method=Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(46))
 bg=ImageEnhance.Brightness(bg).enhance(.40);scale=min(1490/im.width,850/im.height)
 fg=im.resize((round(im.width*scale),round(im.height*scale)),Image.Resampling.LANCZOS);x=(W-fg.width)//2;y=(H-fg.height)//2
 shadow=Image.new('L',(W,H));dr=ImageDraw.Draw(shadow);dr.rectangle((x+3,y+4,x+fg.width+3,y+fg.height+4),fill=135)
 shadow=shadow.filter(ImageFilter.GaussianBlur(18));bg.paste((6,9,13),(0,0,W,H),shadow);bg.paste(fg,(x,y));return bg
def clip(still,n,out,idx):
 z="1+0.035*on/"+str(max(n-1,1)) if idx%2==0 else "1.035-0.035*on/"+str(max(n-1,1))
 vf=f"zoompan=z='{z}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=1280x720:fps=30,setsar=1"
 run(['ffmpeg','-v','error','-nostdin','-y','-loop','1','-framerate','30','-i',str(still),'-vf',vf,'-frames:v',str(n),'-an','-c:v','libx264','-threads',str(threads),'-profile:v','high','-preset','veryfast','-crf','18','-maxrate','1700k','-bufsize','3400k','-pix_fmt','yuv420p','-g','60','-keyint_min','60','-sc_threshold','0','-video_track_timescale','90000',str(out)])
def video(rows):
 queue=[];seen=collections.Counter();last=None;detail=False
 for i,(s,shot) in enumerate(zip(script,rows)):
  rec=byid[s['image']];seen[s['image']]+=1
  detail=(last==s['image'] and not detail);last=s['image']
  frame=photo(Image.open(rec['preparedFile']).convert('RGB'),detail)
  still=pathlib.Path(f'stills/{i:03}.jpg');frame.save(still,quality=94,optimize=True)
  out=pathlib.Path(f'clips/{i:03}.mp4');clip(still,shot['frames'],out,i);queue.append(out);print('shot',i+1,s['name'],shot['frames'],flush=True)
 end=Image.new('RGB',(W,H),(19,25,33));d=ImageDraw.Draw(end)
 fontpath='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';b='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
 f=lambda n,t=False:ImageFont.truetype(b if t else fontpath,n)
 d.text((W//2,222),'İlmek İlmek Anadolu: Halıların Dili',font=f(56,True),anchor='mm',fill=(245,239,225))
 d.text((W//2,355),'Özgün Türkçe anlatım • Kayalıoğluspor TV',font=f(38),anchor='mm',fill=(222,230,236))
 d.text((W//2,480),'Gerçek eser fotoğrafları: The Metropolitan Museum of Art',font=f(34),anchor='mm',fill=(225,234,241))
 d.text((W//2,540),'Open Access / CC0 1.0 • metmuseum.org',font=f(30),anchor='mm',fill=(205,218,228))
 end.save('stills/credit.jpg',quality=94);out=pathlib.Path('clips/credit.mp4');clip('stills/credit.jpg',CREDIT,out,0);queue.append(out)
 pathlib.Path('concat.txt').write_text(''.join("file '"+str(x)+"'\nduration "+str(m['frames']/FPS)+"\n" for x,m in zip(queue,rows)))
 run(['ffmpeg','-v','error','-nostdin','-y','-f','concat','-safe','0','-i','concat.txt','-vf','setpts=N/(30*TB)','-r','30','-fps_mode','cfr','-frames:v',str(TARGET),'-an','-c:v','libx264','-threads',str(threads),'-profile:v','high','-preset','veryfast','-crf','23','-maxrate','430k','-bufsize','860k','-pix_fmt','yuv420p','-g','60','-keyint_min','60','-sc_threshold','0','-video_track_timescale','90000','video-only.mp4'])
 sheet=Image.new('RGB',(1280,math.ceil(len(rows)/7)*104),(18,20,22));d=ImageDraw.Draw(sheet)
 for i,m in enumerate(rows):
  fn='stills/credit.jpg' if m['name']=='closing-credit' else f'stills/{i:03}.jpg'
  im=Image.open(fn);im.thumbnail((180,101));x=i%7*182;y=i//7*104;sheet.paste(im,(x,y));d.text((x+4,y+3),str(i+1),fill='white')
 sheet.save('contact.jpg',quality=89)
def limited(a,gain,cap):
 x=a*gain;k=240;n=math.ceil(len(x)/k);p=np.pad(x,(0,n*k-len(x)))
 peaks=np.max(np.abs(p.reshape(n,k)),axis=1)
 near=np.maximum(peaks,np.maximum(np.r_[peaks[0],peaks[:-1]],np.r_[peaks[1:],peaks[-1]]));g=np.minimum(1.,cap/np.maximum(near,1e-9))
 for i in range(1,len(g)):g[i]=min(g[i],g[i-1]+.035)
 env=np.interp(np.arange(len(x)),np.arange(n+1)*k,np.r_[g,g[-1]])
 y=x*env;assert np.max(np.abs(y))<=cap+1e-5;return y
def audio(rows,cap=.32,targetdb=-18.):
 target=10**(targetdb/20);levels=[]
 with wave.open('narration.wav','wb') as w:
  w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR)
  for s,shot in zip(script,rows):
   with wave.open('retimed/'+s['name']+'.wav','rb') as src:a=np.frombuffer(src.readframes(src.getnframes()),'<i2').astype(np.float64)/32768
   rms=np.sqrt(np.mean(a*a));lo=0;hi=min(30.,max(2.,target/rms*5.))
   for k in range(13):
    g=(lo+hi)/2;y=limited(a,g,cap)
    if np.sqrt(np.mean(y*y))<target:lo=g
    else:hi=g
   y=limited(a,(lo+hi)/2,cap);p=np.zeros(shot['frames']*PER,np.int16);assert len(y)<=len(p);p[:len(y)]=(y*32767).astype(np.int16)
   w.writeframes(np.repeat(p[:,None],2,axis=1).astype('<i2').tobytes())
   levels.append({'name':s['name'],'rmsDb':round(20*np.log10(np.sqrt(np.mean(y*y))),2),'peakDb':round(20*np.log10(np.max(np.abs(y))),2)})
  w.writeframes(np.zeros((CREDIT*PER,2),np.int16).tobytes())
 (P/'segment-levels.json').write_text(json.dumps(levels,indent=2))
def measure(path):
 log=run(['ffmpeg','-nostdin','-v','info','-i',path,'-map','0:a','-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr
 sm=log[log.rfind('Summary:'):];return float(re.search(r'I:\s*(-?[0-9.]+) LUFS',sm).group(1)),float(re.search(r'Peak:\s*(-?[0-9.]+) dBFS',sm).group(1)),sm
def main():
 rows=retime();video(rows)
 for cap in (.32,.25,.20):
  audio(rows,cap)
  run(['ffmpeg','-v','error','-nostdin','-y','-i','video-only.mp4','-i','narration.wav','-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','160k','-ar','48000','-ac','2','-movflags','+faststart','programme.mp4'])
  lufs,peak,log=measure('programme.mp4');print('MASTER',cap,lufs,peak,flush=True)
  if -20<lufs<-12 and peak<=-1.:break
 else:raise RuntimeError('Audio mastering could not satisfy decoded true peak')
 (P/'loudness.log').write_text(log);(P/'master.json').write_text(json.dumps({'integratedLufs':lufs,'truePeakDbfs':peak,'pcmCap':cap},indent=2))
if __name__=='__main__':main()
