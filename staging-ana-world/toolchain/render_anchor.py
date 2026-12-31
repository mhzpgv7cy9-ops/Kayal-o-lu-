"""Recovered exact approved V4 Münevver identity, video-only professional news inserts."""
from pathlib import Path
import argparse,bisect,json,math,subprocess,os,sys,wave
import numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageFilter
from scipy.ndimage import gaussian_filter1d,map_coordinates
from scipy.spatial import Delaunay
P=Path(__file__).resolve().parent;sys.path.insert(0,str(P/'opencv-fast'))
try:
 import cv2;cv2.setNumThreads(1)
except ImportError:cv2=None
W,H=1280,720;MX,MY,MW,MH=650,225,190,130
def warp(img,x,y):
 if cv2 is not None:return cv2.remap(np.ascontiguousarray(img),np.ascontiguousarray(x,dtype=np.float32),np.ascontiguousarray(y,dtype=np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
 return np.stack([map_coordinates(img[:,:,c],[y,x],order=1,mode='nearest',prefilter=False) for c in range(3)],axis=-1).astype(np.uint8)
BASE=np.array(Image.open(P/'closed.png').convert('RGB'));REST=BASE[MY:MY+MH,MX:MX+MW].copy()
tex=[REST]+[np.array(Image.open(P/(n+'.png')).convert('RGB'))[MY:MY+MH,MX:MX+MW] for n in ['open','round']]
points=[
[(62,62),(126,62),(77,54),(95,53),(113,54),(77,72),(95,75),(113,72),(77,61),(95,61),(113,61),(77,63),(95,64),(113,63),(95,105)],
[(65,65),(127,65),(78,52),(96,51),(114,54),(78,81),(96,88),(114,82),(78,62),(96,59),(114,62),(78,75),(96,79),(114,75),(96,115)],
[(73,64),(117,65),(83,55),(95,54),(108,56),(82,77),(95,83),(108,77),(85,64),(95,63),(106,64),(85,69),(95,71),(106,68),(95,110)]
]
boundary=[(0,0),(94,0),(189,0),(189,42),(189,86),(189,129),(94,129),(0,129),(0,86),(0,42),(48,35),(142,35),(43,103),(147,103)]
PTS=np.array([p+boundary for p in points],dtype=float);GY,GX=np.mgrid[:MH,:MW];XY=np.stack([GX.ravel(),GY.ravel()],axis=1)
outer=np.clip((1-((GX-95)/65)**2-((GY-70)/47)**2)*4,0,1)[:,:,None]
SHAPES={'X':(1.,0.,0.),'A':(1.,0.,0.),'B':(.75,.25,0),'C':(.18,.82,0),'D':(.04,.96,0),'E':(.12,.25,.63),'F':(.1,0,.9),'G':(.65,.35,0),'H':(.4,.50,.1)}
cache={};cache_dir=P/'cache';cache_dir.mkdir(exist_ok=True)
def pose(weights):
 k=np.rint(np.array(weights)*18).astype(int);k[np.argmax(k)]+=18-k.sum();key=tuple(k)
 if key[0]==18:return REST
 if key in cache:return cache[key]
 f=cache_dir/('pose-'+'-'.join(map(str,key))+'.npy')
 if f.exists():
  try:
   q=np.load(f,allow_pickle=False)
   if q.shape==REST.shape:cache[key]=q;return q
  except ValueError:pass
 w=k/18.;target=np.tensordot(w,PTS,axes=1);tri=Delaunay(target);simp=tri.find_simplex(XY);assert (simp>=0).all()
 tf=tri.transform[simp];u=np.einsum('nij,nj->ni',tf[:,:2,:],XY-tf[:,2,:]);bary=np.column_stack([u,1-u.sum(1)]);v=tri.simplices[simp]
 patches=[]
 for i,vw in enumerate(w):
  if vw<=0:patches.append(None);continue
  src=np.einsum('nkj,nk->nj',PTS[i][v],bary).reshape(MH,MW,2);patches.append(warp(tex[i],src[:,:,0],src[:,:,1]).astype(float))
 result=sum(q*w[i] for i,q in enumerate(patches) if q is not None)
 if 0<w[0]<1:
  cavity=Image.new('L',(MW,MH));ImageDraw.Draw(cavity).polygon([tuple(target[i]) for i in [0,8,9,10,1,13,12,11]],fill=255)
  a=np.array(cavity.filter(ImageFilter.GaussianBlur(.6)))[:,:,None]/255*min(.85,w[0]*1.6)
  opens=sum(q*w[i]/(1-w[0]) for i,q in enumerate(patches) if i and q is not None)
  result=result*(1-a)+opens*a
 result=np.clip(REST*(1-outer)+result*outer,0,255).astype(np.uint8);cache[key]=result
 tmp=f.with_name(f.stem+'.'+str(os.getpid())+'.npy');np.save(tmp,result,allow_pickle=False);os.replace(tmp,f)
 return result
EYES=np.array(Image.open(P/'blink.png').convert('RGB'));EY,EX=np.mgrid[:76,:178]
eye_mask=(np.maximum(np.clip(1-((EX-47)/29)**2-((EY-36)/17)**2,0,1),np.clip(1-((EX-124)/29)**2-((EY-36)/17)**2,0,1))*3).clip(0,1)[:,:,None]
AY,AX=np.mgrid[62:588,462:1048].astype(np.float32)
hmask=np.exp(-(((AX-744)/127)**6+((AY-222)/162)**6));hmask*=np.clip((AY-62)/14,0,1)*np.clip((587-AY)/12,0,1)
def base_with_title(title):
 im=Image.fromarray(BASE.copy());d=ImageDraw.Draw(im);d.rectangle((31,596,625,677),fill='#780f27');d.rectangle((31,596,38,677),fill='#eec64e')
 f='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';d.text((50,603),'MÜNEVVER ŞİMŞEK',font=ImageFont.truetype(f,30),fill='white')
 title=title.replace('MÜNEVVER ŞİMŞEK','').strip(' •');size=23
 while size>12 and d.textlength(title,font=ImageFont.truetype(f,size))>552:size-=1
 d.text((50,641),title,font=ImageFont.truetype(f,size),fill='#f2ca54');return np.array(im)
p=argparse.ArgumentParser();p.add_argument('--audio',type=Path,required=True);p.add_argument('--cues',type=Path,required=True);p.add_argument('--frames',type=int,required=True);p.add_argument('--start-frame',type=int,default=0);p.add_argument('--title',required=True);p.add_argument('--out',type=Path,required=True);a=p.parse_args()
with wave.open(str(a.audio)) as wf:assert wf.getframerate()==48000;dur=wf.getnframes()/48000
assert a.start_frame>=0 and a.frames>0 and a.start_frame+a.frames<=math.ceil(dur*30)
c=json.loads(a.cues.read_text())['mouthCues'];ends=[x['end'] for x in c];rate=120
raw=np.array([SHAPES[c[min(len(c)-1,bisect.bisect_right(ends,(i+.5)/rate))]['value']] for i in range(round(dur*rate)+1)])
track=gaussian_filter1d(raw,3.2,axis=0,mode='nearest');base=base_with_title(a.title)
ff=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','1280x720','-r','30','-i','-','-an','-c:v','libx264','-preset','veryfast','-crf','27','-bf','0','-pix_fmt','yuv420p','-r','30','-g','300','-keyint_min','30','-sc_threshold','0','-threads','1','-movflags','+faststart',str(a.out)],stdin=subprocess.PIPE)
for n in range(a.frames):
 t=(n+.5)/30;st=t+a.start_frame/30;v=track[min(len(track)-1,round(st*rate))];f=base.copy();f[MY:MY+MH,MX:MX+MW]=pose(v)
 blink=math.exp(-((t-2.42)/.08)**2)
 if blink>.003:
  eye=f[174:250,651:829];f[174:250,651:829]=np.clip(eye*(1-eye_mask*blink)+EYES*eye_mask*blink,0,255).astype(np.uint8)
 dx=(1.7*math.sin(t*1.1)+.5*math.sin(t*1.9))*hmask;dy=(.9*math.sin(t*1.3)+.6*(1-v[0]))*hmask
 f[62:588,462:1048]=warp(f[62:588,462:1048],AX-462-dx,AY-62-dy);ff.stdin.write(f.tobytes())
ff.stdin.close();assert ff.wait()==0
print(a.out,'video-only frames',a.frames,flush=True)
