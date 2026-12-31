"""Three newly proportioned synthetic camera plates for Munevver Simsek, higher desk.
No paid inference, all local CPU, actual prior V4 viseme textures transferred to all camera plates.
B and C use the same viseme texture displacement transferred to angle-specific landmarks.
Generated alternate viewpoints; this is NOT live/captured human video."""
from pathlib import Path
import argparse, json, math, subprocess, wave, os, hashlib, bisect
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import gaussian_filter1d
cv2.setNumThreads(1)
P=Path(__file__).resolve().parent; A=P.parent/'night-presenter'
legacy={'__file__':str(A/'render_anchor.py')}
exec((A/'render_anchor.py').read_text().split('p=argparse.ArgumentParser();p.add_argument')[0],legacy)
W,H=1280,720
font='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
bold='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
FONT=ImageFont.truetype(bold,25); LABEL=ImageFont.truetype(font,17); TITLE=ImageFont.truetype(bold,19)
def resize(p):
 return np.asarray(Image.open(p).convert('RGB').resize((W,H),Image.Resampling.LANCZOS)).copy()
# Re-use exact prior monitor artwork, projected from original approved frame to the matching physical monitor.
LEGACY_FRONT=legacy['BASE'].copy()
def project_monitor(frame, corners):
 src=LEGACY_FRONT[121:373,20:412].copy()
 M=cv2.getPerspectiveTransform(np.float32([[0,0],[391,0],[391,251],[0,251]]),np.float32(corners))
 patch=cv2.warpPerspective(src,M,(W,H))
 mask=cv2.warpPerspective(np.full(src.shape[:2],255,np.uint8),M,(W,H)).astype(float)/255
 return np.uint8(frame*(1-mask[:,:,None])+patch*mask[:,:,None])
FRONT=project_monitor(resize(P/'camera-a-front.png'),[(18,125),(416,157),(416,371),(18,374)])
SIDE=project_monitor(resize(P/'camera-b-side.png'),[(43,119),(380,155),(380,351),(43,351)])
WIDE=project_monitor(resize(P/'camera-c-wide.png'),[(125,153),(401,173),(401,318),(125,319)])
# Coordinates on actual generated plates after native proportionate scaling.
CONFIG={
 'a':dict(base=FRONT,mouth=(696,240),factor=.54,eyes=[(670,191),(720,191)],head=(694,192,73,98)),
 'b':dict(base=SIDE,mouth=(663,230),factor=.47,eyes=[(643,188),(682,188)],head=(656,187,66,91)),
 'c':dict(base=WIDE,mouth=(641,268),factor=.25,eyes=[(631,249),(648,249)],head=(640,248,34,46))}
SHAPES=legacy['SHAPES'];REST=legacy['REST'];EYES=legacy['EYES']
def fit_text(d,text,width,size=19):
 while size>11 and d.textlength(text,font=ImageFont.truetype(bold,size))>width:size-=1
 return ImageFont.truetype(bold,size)
def overlay(f,title,shot):
 im=Image.fromarray(f);d=ImageDraw.Draw(im)
 # Restored brand monitor and modest name strap preserve the user-approved style.
 d.rounded_rectangle((32,609,472,676),7,fill='#670e20')
 d.rectangle((32,609,38,676), fill='#ffcb39')
 d.text((48,614),"Münevver Şimşek'le Ana Haber",font=fit_text(d,"Münevver Şimşek'le Ana Haber",405,25),fill='#ffffff')
 d.text((48,646),title,font=fit_text(d,title,405),fill='#ffd566')
 d.rounded_rectangle((1000,673,1249,704),6,fill='#13151a')
 d.text((1010,678),'Yapay zekâ sunucu',font=LABEL,fill='white')
 return np.asarray(im)
def regional_warp(f,cfg,t,weights,seed):
 cx,cy,rx,ry=cfg['head']
 x0=max(0,int(cx-rx*1.5));x1=min(W,int(cx+rx*1.5)+1);y0=max(0,int(cy-ry*1.26));y1=min(H,int(cy+ry*1.3)+1)
 yy,xx=np.mgrid[y0:y1,x0:x1].astype(np.float32)
 # smooth, bounded and nonperiodic micro-nod; desk/body stay fixed
 local=np.exp(-(((xx-cx)/rx)**6+((yy-cy)/ry)**6))
 local*=np.clip((yy-y0)/8,0,1)*np.clip((y1-1-yy)/8,0,1)
 phase=seed*.47
 nod=(.85*math.sin(t*.72+phase)+.52*math.sin(t*1.81+phase)+.5*(1-weights[0]))*cfg['factor']
 sway=(.8*math.sin(t*.92+phase)+.4*math.sin(t*1.67+phase))*cfg['factor']
 px=xx-x0-local*sway;py=yy-y0-local*nod
 f[y0:y1,x0:x1]=cv2.remap(f[y0:y1,x0:x1].copy(),px.astype(np.float32),py.astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
def viseme(f,cfg,weights,shot):
  # Transfer continuous, actual V4 mouth textures at shot-specific anatomical scale.
 # Color delta is derived from exact neutral V4 versus the target angle, never abrupt full-face switching.
 cx,cy=cfg['mouth'];s=cfg['factor'];zw=int(round(190*s));zh=int(round(130*s));left=int(round(cx-95*s));top=int(round(cy-62*s))
 box=f[top:top+zh,left:left+zw].copy().astype(np.float32)
 rest=cv2.resize(REST,(zw,zh),interpolation=cv2.INTER_AREA).astype(np.float32)
 target=cv2.resize(legacy['pose'](weights),(zw,zh),interpolation=cv2.INTER_AREA).astype(np.float32)
 yy,xx=np.mgrid[:zh,:zw].astype(np.float32);dx=(xx-95*s)/s;dy=(yy-62*s)/s
 feather=np.exp(-((dx/36)**6+(dy/18)**6))
 # In the cavity blend actual dark oral textures; on lips use bounded motion residuals.
 # Rest mouth remains source pixels for exact same face when silent.
 motion=1-weights[0]
 residual=np.clip(target-rest,-90,90)
 q=box+residual*.63*feather[:,:,None]
 cavity=np.clip(1-(dx/24)**2-(dy/10)**2,0,1)**.5*min(.70,motion)
 color=np.median((box-rest)[feather<.10],axis=0)
 q=q*(1-cavity[:,:,None])+np.clip(target+color*.5,0,255)*cavity[:,:,None]
 if motion<.02:return
 f[top:top+zh,left:left+zw]=np.uint8(np.clip(q,0,255))
def blink(f,cfg,shot,t,events):
 amount=max([math.exp(-((t-x)/(w/2.6))**2) for x,w in events]+[0.])
 if amount<.02:return
  s=cfg['factor']
 for j,(ecx,ecy) in enumerate(cfg['eyes']):
  rx=max(6,int(round(27*s)));ry=max(4,int(round(16*s)))
  x0=ecx-rx;y0=ecy-ry;target=f[y0:y0+2*ry+1,x0:x0+2*rx+1].copy().astype(np.float32)
  xx0=47 if j==0 else 124;patch=EYES[19:54,xx0-27:xx0+28]
  close=cv2.resize(patch,(2*rx+1,2*ry+1)).astype(np.float32)
  yy,xx=np.mgrid[-ry:ry+1,-rx:rx+1];m=np.clip(1-(xx/rx)**2-(yy/ry)**2,0,1)*2.5
  m=np.clip(m,0,1)*amount
  shift=np.median((target-close)[m<.1],axis=0)
  f[y0:y0+2*ry+1,x0:x0+2*rx+1]=np.uint8(np.clip(target*(1-m[:,:,None])+(close+shift)*m[:,:,None],0,255))
def frame(shot,weights,t,events,seed,title):
 cfg=CONFIG[shot];f=cfg['base'].copy()
 # reduced exaggerated jaw amplitude, smoother coarticulation
 weights=np.array(weights);weights=.88*weights+.12*np.array([1.,0,0])
 viseme(f,cfg,weights,shot);blink(f,cfg,shot,t,events);regional_warp(f,cfg,t,weights,seed)
 return overlay(f,title,shot)
def render_seg(row,index,audiopath,cuepath,out):
 with wave.open(str(audiopath)) as wav:
  assert wav.getframerate()==48000 and wav.getnchannels()==1
  sample=np.frombuffer(wav.readframes(wav.getnframes()),dtype=np.int16).astype(np.float32)/32768
 frames=len(sample)//1600;assert frames>0
 c=json.loads(cuepath.read_text())['mouthCues'];ends=[i['end'] for i in c]
 raw=np.array([SHAPES[c[min(len(c)-1,bisect.bisect_right(ends,(i+.5)/120))]['value']] for i in range(frames*4)])
 track=gaussian_filter1d(raw,3.0,axis=0,mode='nearest')
 # envelope gates mouth during actual breath/silence, independent from dialogue viseme timing
 rms=np.sqrt(np.mean(sample.reshape(frames,1600)**2,axis=1));gate=gaussian_filter1d(np.clip((rms-.006)/.025,0,1),.7)
 events=[];tm=1.6+index*.17
 while tm<frames/30-.2:
  events.append((tm,.17+.025*((index+len(events))%3)));tm+=2.7+(.43*((index+len(events))%5))
 cmd=['ffmpeg','-v','error','-y','-f','rawvideo','-pixel_format','rgb24','-video_size','1280x720','-framerate','30','-i','pipe:0','-i',str(audiopath),'-map','0:v','-map','1:a','-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-r','30','-g','60','-bf','0','-threads','2','-c:a','aac','-b:a','128k','-ar','48000','-ac','2','-movflags','+faststart','-t',f'{frames/30:.9f}',str(out)]
 mux=subprocess.Popen(cmd,stdin=subprocess.PIPE)
 for k in range(frames):
  w=track[k*4+2];w=w*gate[k]+np.array([1.,0.,0.])*(1-gate[k]);f=frame(row['shot'],w,(k+.5)/30,events,index,row['lowerThird']);mux.stdin.write(f.tobytes())
 mux.stdin.close();assert mux.wait()==0
 return {'shot':row['shot'],'frames':frames,'seconds':frames/30,'visemes':len(c),'blinks':events,'audioRms':float(np.sqrt(np.mean(sample**2)))}
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--feed',default=P/'feed.json',type=Path);p.add_argument('--wav',default=P/'wav',type=Path);p.add_argument('--cues',default=P/'cues',type=Path);p.add_argument('--out',default=P/'output',type=Path);args=p.parse_args()
 args.out.mkdir(exist_ok=True);doc=json.loads(args.feed.read_text());rows=doc['headlines'];audit=[]
 for k,row in enumerate(rows):
  n=row['name'];audit.append(render_seg(row,k,args.wav/(n+'.wav'),args.cues/(n+'.json'),args.out/(n+'.mp4')))
 (args.out/'motion-audit.json').write_text(json.dumps(audit,indent=2));print(audit)
