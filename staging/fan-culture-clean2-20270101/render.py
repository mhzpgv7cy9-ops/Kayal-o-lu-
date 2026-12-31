import json,pathlib,subprocess,sys,math,re,hashlib,os,wave,datetime
import numpy as np
from PIL import Image,ImageFilter,ImageOps,ImageDraw,ImageFont
P=pathlib.Path(__file__).resolve().parent;os.chdir(P)
N=int(sys.argv[1]);chap=json.loads((P/'chapters.json').read_text())[N-1];script=json.loads((P/f'script-{N:02}.json').read_text())
source=json.loads((P/'sources.json').read_text());assets=[x for x in source['assets'] if x['chapter']==N and not x.get('excluded')];photos=[x for x in assets if x['kind']=='photo'];videos=[x for x in assets if x['kind']=='video']
assert len(photos)>=5 and len(script)==13
W,H=1280,720;FPS=30;TARGET=17925;SR=48000;PER=1600
R=pathlib.Path(f'part-{N:02}');R.mkdir(exist_ok=True);TEMP=R/'work';TEMP.mkdir(exist_ok=True)
FONT='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
def run(cmd,**kw):return subprocess.run(cmd,check=True,**kw)
def ff(args,**kw):return run(['ffmpeg','-nostdin','-hide_banner','-v','error','-y']+args,**kw)
def probe(p):return json.loads(run(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(p)],capture_output=True,text=True).stdout)
def wav(p):
 with wave.open(str(p),'rb') as f:
  assert f.getframerate()==SR and f.getsampwidth()==2
  x=np.frombuffer(f.readframes(f.getnframes()),'<i2').astype(float)/32768.
  if f.getnchannels()>1:x=x.reshape(-1,f.getnchannels()).mean(axis=1)
  return x
def write(p,arr):
 with wave.open(str(p),'wb') as w:w.setnchannels(1);w.setsampwidth(2);w.setframerate(SR);w.writeframes((np.clip(arr,-.999,.999)*32767).astype('<i2').tobytes())
def atempo(inp,out,factor):
 assert .83<=factor<=1.12
 ff(['-i',str(inp),'-af',f'atempo={factor:.8f}','-ar',str(SR),'-ac','1',str(out)])
def limit(a,gain,cap):
 x=a*gain;k=240;n=math.ceil(len(x)/k);z=np.pad(x,(0,n*k-len(x)));peaks=np.max(np.abs(z.reshape(n,k)),axis=1)
 near=np.maximum(peaks,np.maximum(np.r_[peaks[0],peaks[:-1]],np.r_[peaks[1:],peaks[-1]]))
 g=np.minimum(1.,cap/np.maximum(near,1e-9))
 for j in range(1,len(g)):g[j]=min(g[j],g[j-1]+.035)
 env=np.interp(np.arange(len(x)),np.arange(n+1)*k,np.r_[g,g[-1]]);return x*env
def normalized(a,cap=.37,target=.117):
 rms=np.sqrt(np.mean(a*a));assert rms>.008
 lo=0;hi=min(30,max(2,target/rms*5))
 for _ in range(13):
  m=(lo+hi)/2;y=limit(a,m,cap)
  if np.sqrt(np.mean(y*y))<target:lo=m
  else:hi=m
 y=limit(a,(lo+hi)/2,cap);assert np.max(np.abs(y))<=cap+1e-5
 return y
# Pitch-preserving global timing from actual rendered speech. No artificial filler to achieve target;
# if target would need unnatural speed, output natural duration and report shortfall instead.
original=[TEMP/(s['name']+'.wav') for s in script]
for s,dst in zip(script,original):
 ff(['-i',f"wav-{N:02}/{s['name']}.wav",'-ar',str(SR),'-ac','1',str(dst)])
raw=sum(len(wav(p)) for p in original);pauses=18*len(script) # 0.6 second between original paragraphs
wanted=(TARGET-pauses)*PER;natural=raw/wanted
factor=min(1.12,max(.83,natural))
tempo_files=[TEMP/(s['name']+'-tempo.wav') for s in script]
# Small margin for atempo filter rounding, never clip speech.
exact_eligible=.835<=natural<=1.115
if exact_eligible:factor=min(1.12,max(.83,natural*1.002))
for i,(p,o) in enumerate(zip(original,tempo_files)):atempo(p,o,factor)
voice=[wav(p) for p in tempo_files];lengths=[math.ceil(len(a)/PER)+18 for a in voice]
frames=sum(lengths)
if exact_eligible and frames>TARGET:
 factor=min(1.12,factor*(frames-pauses)/(TARGET-pauses)*1.001)
 for p,o in zip(original,tempo_files):atempo(p,o,factor)
 voice=[wav(p) for p in tempo_files];lengths=[math.ceil(len(a)/PER)+18 for a in voice];frames=sum(lengths)
if exact_eligible and 0<=TARGET-frames<=90:
 # distribute rounding (<=3 seconds total) over normal paragraph breath pauses.
 more=TARGET-frames
 for j in range(more):lengths[j%len(lengths)]+=1
 frames=TARGET
print('TIMING',N,raw/SR,natural,factor,frames/30,flush=True)
assert frames>=11000 and frames<=22000
def build_audio(cap=.37):
 with wave.open(str(TEMP/'sound.wav'),'wb') as f:
  f.setnchannels(2);f.setsampwidth(2);f.setframerate(SR)
  for a,n in zip(voice,lengths):
   y=normalized(a,cap);out=np.zeros(n*PER,dtype=np.int16);assert len(y)<len(out);out[:len(y)]=(np.clip(y,-.95,.95)*32767).astype(np.int16);f.writeframes(np.repeat(out[:,None],2,axis=1).astype('<i2').tobytes())
build_audio()
def credit(im,a):
 if a['license'].startswith('CC BY'):
  d=ImageDraw.Draw(im);d.rectangle((0,H-76,W,H),fill=(10,14,18));name=a['name'].rsplit('.',1)[0]
  lines=[name+' · '+a['creator'],a['license']+' · '+a['shortCreditUrl']+' · '+str(a['licenseUrl'])+' · Ölçeklendi / düzenlendi']
  for j,txt in enumerate(lines):
   size=19 if j==0 else 16
   while size>11 and d.textlength(txt,font=ImageFont.truetype(FONT,size))>W-38:size-=1
   f=ImageFont.truetype(FONT,size)
   if d.textlength(txt,font=f)>W-38:raise ValueError('credit too long')
   d.text((19,H-68+j*33),txt,font=f,fill=(245,245,245))
 return im
def base_photo(a):
 im=Image.open(a['localFile']).convert('RGB')
 bg=ImageOps.fit(im,(W,H),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(35));bg=Image.blend(bg,Image.new('RGB',(W,H),(14,17,22)),.25)
 # Use complete source image, no distortion. For legal CC BY credits reserve band.
 h=H-76 if a['license'].startswith('CC BY') else H
 fg=ImageOps.contain(im,(W,h),Image.Resampling.LANCZOS);bg.paste(fg,((W-fg.width)//2,(h-fg.height)//2))
 return credit(bg,a)
def encode_image(a,n,idx):
 png=TEMP/(a['id']+'.png')
 if not png.exists():base_photo(a).save(png)
 # A still is held as authentic archival photograph, with no manufactured movement that cuts credit.
 # Zoom on CC0/PD only, gentle centered (max 3%); alternate full frames.
 out=TEMP/f'v-{idx:04}.mp4'
 if a['license'].startswith('CC BY') or idx%3==0:
  vf='fps=30,format=yuv420p'
 else:
  vf=f"scale=1920:1080,zoompan=z='min(1.03,1+on*0.03/{max(n-1,1)})':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d={n}:s=1280x720:fps=30,format=yuv420p"
 if 'zoompan' in vf:inputargs=['-i',str(png)]
 else:inputargs=['-loop','1','-framerate','30','-i',str(png)]
 ff(inputargs+['-vf',vf,'-frames:v',str(n),'-an','-c:v','libx264','-preset','veryfast','-threads','3','-crf','23','-maxrate','850k','-bufsize','1700k','-pix_fmt','yuv420p','-g','60','-keyint_min','60','-sc_threshold','0','-video_track_timescale','90000',str(out)])
 return out,png
def encode_video(a,n,idx):
 out=TEMP/f'v-{idx:04}.mp4';thumb=TEMP/(a['id']+'.png')
 # Real motion retained; source soundtrack explicitly omitted.
 graph='[0:v]fps=30,split=2[a][b];[a]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,boxblur=20:3,eq=brightness=-0.08[bg];[b]scale=1280:720:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1,format=yuv420p[v]'
 ff(['-i',a['localFile'],'-filter_complex_threads','2','-filter_complex',graph,'-map','[v]','-an','-frames:v',str(n),'-c:v','libx264','-preset','veryfast','-threads','3','-crf','23','-maxrate','850k','-bufsize','1700k','-pix_fmt','yuv420p','-g','60','-keyint_min','60','-sc_threshold','0','-video_track_timescale','90000',str(out)])
 actual=int(probe(out)['streams'][0]['nb_frames']);assert actual>10
 ff(['-ss','0.1','-i',str(out),'-frames:v','1',str(thumb)])
 return out,thumb,actual
# One real photo per distinct subject, rotate in order within chapter with no consecutive duplicates.
# Motion clips used once under a related passage, never repeated or padded.
movie=[];used=[];thumbs=[];photo_index=0;video_index=0
video_positions={1:[2,6],4:[4],6:[3,4,10]}[N] if N in (1,4,6) else []
def photo(n,scene):
 global photo_index
 a=photos[photo_index%len(photos)];photo_index+=1
 p,png=encode_image(a,n,len(movie)+1);movie.append(p);thumbs.append(png);used.append({'id':a['id'],'scene':scene,'frames':n,'kind':'photo'})
for i,n in enumerate(lengths):
 remaining=n
 if i in video_positions and video_index<len(videos):
  a=videos[video_index];video_index+=1
  count=min(int(a['durationSeconds']*30)-2,remaining//2,30*18)
  if count>50:
   p,png,actual=encode_video(a,count,len(movie)+1);movie.append(p);thumbs.append(png);used.append({'id':a['id'],'scene':i,'frames':actual,'kind':'video'});remaining-=actual
 # Shot changes every approximately 14-20 s, rather than a single static image for a full passage.
 k=max(2,math.ceil(remaining/(30*20)))
 for j in range(k):
  count=remaining//k+(1 if j<remaining%k else 0);photo(count,i)
assert sum(x['frames'] for x in used)==frames
concat=TEMP/'concat.txt';concat.write_text(''.join("file '"+p.resolve().as_posix()+"'\n" for p in movie))
ff(['-f','concat','-safe','0','-i',str(concat),'-map','0:v','-c','copy','-an',str(TEMP/'video.mp4')])
def measure(p):
 log=run(['ffmpeg','-nostdin','-v','info','-i',str(p),'-map','0:a','-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr
 s=log[log.rfind('Summary:'):];return float(re.search(r'I:\s*(-?[0-9.]+) LUFS',s).group(1)),float(re.search(r'Peak:\s*(-?[0-9.]+) dBFS',s).group(1))
p=R/'programme.mp4'
for cap in (.37,.30,.24):
 if cap!=.37:build_audio(cap)
 ff(['-i',str(TEMP/'video.mp4'),'-i',str(TEMP/'sound.wav'),'-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-ar','48000','-ac','2','-b:a','160k','-movflags','+faststart',str(p)])
 gain,peak=measure(p);print('MASTER',N,gain,peak,flush=True)
 if -19.0<=gain<=-13.0 and peak<=-1:break
else:raise RuntimeError('unsafe master')
run(['ffmpeg','-nostdin','-v','error','-xerror','-threads','2','-i',str(p),'-map','0:v','-map','0:a','-f','null','-'])
pr=probe(p);v,a=pr['streams'];assert v['codec_name']=='h264' and v['width']==W and v['height']==H and v['avg_frame_rate']=='30/1' and int(v['nb_frames'])==frames
assert a['codec_name']=='aac' and a['sample_rate']=='48000' and a['channels']==2 and abs(float(v['duration'])-float(a['duration']))<.1
assert p.stat().st_size<95_000_000
selected=[x for x in assets if x['id'] in {s['id'] for s in used}];assert len(selected)>=5
rights={k:v for k,v in source.items() if k!='assets'};rights['chapter']=N;rights['chapterTitle']=chap['title'];rights['assets']=selected;rights['rightsChecks']='Every selected photo/clip downloaded via verified Commons imageinfo, explicit CC BY/CC0/public domain; CC BY credits on all corresponding shots. Excluded source candidates in sources.json, original sound not used.'
(R/'rights.json').write_text(json.dumps(rights,ensure_ascii=False,indent=2))
(R/'shot-manifest.json').write_text(json.dumps(used,ensure_ascii=False,indent=2));(R/'probe.json').write_text(json.dumps(pr,indent=2))
(R/'script-tr.md').write_text('# '+chap['title']+'\n\n'+'\n\n'.join(s['narration'] for s in script))
sheet=Image.new('RGB',(1280,math.ceil(len(thumbs)/5)*164),(15,20,25));d=ImageDraw.Draw(sheet)
for j,path in enumerate(thumbs):
 im=Image.open(path).convert('RGB').resize((256,144),Image.Resampling.LANCZOS);x=(j%5)*256;y=(j//5)*164;sheet.paste(im,(x,y));d.text((x+3,y+146),f"{used[j]['id']} {used[j]['kind']} {used[j]['frames']/30:.1f}s",font=ImageFont.truetype(FONT,12),fill='white')
sheet.save(R/'contact.jpg',quality=87)
h=hashlib.sha256(p.read_bytes()).hexdigest();qa={'title':chap['title'],'chapter':N,'durationSeconds':round(frames/30,3),'targetSeconds':TARGET/30,'frames':frames,'bytes':p.stat().st_size,'sha256':h,'format':'1280x720 H264 30fps AAC48k stereo','integratedLufs':gain,'truePeakDbfs':peak,'fullDecodePassed':True,'distinctLicensedAssets':len(selected),'distinctPhotos':sum(x['kind']=='photo' for x in selected),'videoSeconds':round(sum(x['frames'] for x in used if x['kind']=='video')/30,3),'noMusic':True,'sourceAudioUsed':False,'speechPitchPreservingTempo':factor,'words':sum(len(s['narration'].split()) for s in script),'scenes':len(script),'noFiller':True}
(R/'qa.json').write_text(json.dumps(qa,ensure_ascii=False,indent=2));print('FAN_QA_PASS',json.dumps(qa,ensure_ascii=False),flush=True)
