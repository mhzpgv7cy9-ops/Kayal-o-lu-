#!/usr/bin/env python3
"""Offline synthetic news duo. Input independent 48k audio and explicit turns. 
No TTS or external API; preserves supplied voice master. Realistic camera crop/composite, not actual filming."""
import argparse,json,math,subprocess,wave,hashlib
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont,ImageFilter,ImageEnhance,ImageOps
import numpy as np
from scipy.spatial import Delaunay
from scipy.ndimage import map_coordinates
p=argparse.ArgumentParser(); p.add_argument('--audio',required=True);p.add_argument('--plan',required=True);p.add_argument('--out',required=True);p.add_argument('--frames',type=int);p.add_argument('--copy-audio',action='store_true',help='Preserve existing AAC stream; source must be compatible 48 kHz stereo');a=p.parse_args()
base=Path(__file__).resolve().parent; cfg=json.loads((base/'cameras.json').read_text());plan=json.loads(Path(a.plan).read_text()); F=30;W,H=1280,720
raw=subprocess.check_output(['ffmpeg','-v','error','-i',a.audio,'-map','0:a:0','-ac','1','-ar','16000','-f','s16le','-'])
audio=np.frombuffer(raw,dtype='<i2').astype(np.float32)/32768;frames=a.frames or int(math.ceil(len(audio)/16000*F))
turns=plan['turns']; shots=plan['shots']; names=cfg['names']
font='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';bold='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
def fnt(s,b=False): return ImageFont.truetype(bold if b else font,s)
def ellipse_mask(size,rect,blur=8):
 m=Image.new('L',size);ImageDraw.Draw(m).ellipse(rect,fill=255);return m.filter(ImageFilter.GaussianBlur(blur))
def crop_resize(im,b,size):return im.crop(b).resize(size,Image.Resampling.LANCZOS)
close={k:Image.open(base/(k+'-closed.jpg')).convert('RGB') for k in 'fm'}
opened={k:Image.open(base/(k+'-open.jpg')).convert('RGB') for k in 'fm'}
rig=json.loads((base/'rig.json').read_text()); logo=Image.open(base/'ks-tv-playout-logo.png').convert('RGBA');logo.thumbnail((78,78))
wide=Image.open(base/'wide.png').convert('RGB').resize((W,H),Image.Resampling.LANCZOS)
# Compute level-smoothed mouth opening from actual original waveform. Active speaker only.
lev=[]
for n in range(frames):
 pos=n*16000/F; s=audio[max(0,int(pos-200)):min(len(audio),int(pos+500))]
 lev.append(float(np.sqrt(np.mean(s*s))) if len(s) else 0)
lev=np.array(lev); lev=np.convolve(lev,np.array([.12,.3,.38,.2]),'same')
q=float(np.quantile(lev[lev>.007],.85)) if any(lev>.007) else .08
def active(t):
 return next((r['speaker'] for r in turns if r['start']<=t<r['end']),None)
def shot(t):return next((r['camera'] for r in shots if r['start']<=t<r['end']),'wide')
def mouth_amount(n,k):
 if active(n/F)!=k:return 0
 return float(np.clip((lev[n]-.005)/(q*.78),0,1)**.70)*(.75+.25*math.sin(n*1.91)**2)
def nod_factor(n,k):
 t=n/F
 if active(t)==k:return .65*math.sin(t*1.4)+(0.35*math.sin(t*3.8))
 # single restrained listener response after a phrase, not a repetitive bounce
 val=0
 for nd in plan.get('reactions',[]):
  if nd['speaker']==k:
   d=t-nd['at']; dur=nd.get('duration',.65)
   if 0<=d<=dur: val+=2.2*math.sin(math.pi*d/dur)**2
 return val
def make_mesh(k):
 x1,y1,x2,y2=rig[k]['roi']; w=x2-x1;h=y2-y1
 ca=np.asarray(close[k].crop((x1,y1,x2,y2))).astype(float); oa=np.asarray(opened[k].crop((x1,y1,x2,y2))).astype(float)
 boundary=np.array([(0,0),(w/2,0),(w-1,0),(w-1,h/2),(w-1,h-1),(w/2,h-1),(0,h-1),(0,h/2)])
 c=np.vstack([np.asarray(rig[k]['closed']),boundary]); o=np.vstack([np.asarray(rig[k]['open']),boundary])
 yy,xx=np.mgrid[:h,:w]; qy=np.column_stack((xx.ravel(),yy.ravel()))
 imgs=[]
 for i in range(21):
  alpha=i/20;target=c*(1-alpha)+o*alpha
  tri=Delaunay(target); si=tri.find_simplex(qy); valid=si>=0; ix=si[valid]; trans=tri.transform[ix];delta=qy[valid]-trans[:,2]
  bary=np.einsum('ijk,ik->ij',trans[:,:2],delta);bary=np.column_stack((bary,1-bary.sum(1)))
  verts=tri.simplices[ix]
  cp=np.einsum('ijk,ij->ik',c[verts],bary);op=np.einsum('ijk,ij->ik',o[verts],bary)
  out=ca.reshape(-1,3).copy()
  for j in range(3):
   out[valid,j]=map_coordinates(ca[:,:,j],[cp[:,1],cp[:,0]],order=1,mode='nearest')*(1-alpha)+map_coordinates(oa[:,:,j],[op[:,1],op[:,0]],order=1,mode='nearest')*alpha
  imgs.append(Image.fromarray(np.clip(out.reshape(h,w,3),0,255).astype(np.uint8)))
 return imgs
meshes={k:make_mesh(k) for k in 'fm'}
def close_pose(n,k):
 orig=close[k].copy(); amt=mouth_amount(n,k)
 if amt>.01:
  x1,y1,x2,y2=rig[k]['roi']; patch=meshes[k][round(amt*20)]
  mask=ellipse_mask(patch.size,(44,28,178,135),13);orig.paste(patch,(x1,y1),mask)
 # gentle discrete head/shoulder motion via virtual camera; no facial invention
 y=nod_factor(n,k); x=.9*math.sin(n/F*1.1+(.4 if k=='f' else 1.7))
 return orig.transform((W,H),Image.Transform.AFFINE,(.995,0,3+x,0,.995,1+y),resample=Image.Resampling.BICUBIC)
def wide_pose(n):
 im=wide.copy()
 for k in 'fm':
  area=cfg['wide_mouth'][k]; x1,y1,x2,y2=area; w=x2-x1;h=y2-y1; amt=mouth_amount(n,k)
  if amt>.01:
   # localized mouth interior and lip geometry from validated original identity, color matched
   s=cfg['ref_mouth'][k]; pc=crop_resize(close[k],s,(w,h)); xx,yy,_,_=rig[k]['roi']; ss=[s[0]-xx,s[1]-yy,s[2]-xx,s[3]-yy]; po=crop_resize(meshes[k][round(amt*20)],ss,(w,h))
   # delta between original closed and open, transferred to wide camera face without swapping identity
   dest=np.asarray(im.crop(tuple(area))).astype(np.float32)
   d=np.asarray(po).astype(np.float32)-np.asarray(pc).astype(np.float32)
   out=np.clip(dest+d*.82,0,255).astype(np.uint8)
   mask=ellipse_mask((w,h),(max(1,w*.08),max(1,h*.08),w*.92,h*.94),max(1,w*.06));im.paste(Image.fromarray(out),(x1,y1),mask)
  # localized listener nod, 1–2 px smooth shift, mask avoids moving background
  r=cfg['wide_head'][k]; bx,by,bx2,by2=r; ww=bx2-bx;hh=by2-by; adj=nod_factor(n,k)*.60
  if abs(adj)>.05:
   roi=im.crop(tuple(r));shift=roi.transform(roi.size,Image.Transform.AFFINE,(1,0,0,0,1,-adj),resample=Image.Resampling.BICUBIC)
   im.paste(shift,(bx,by),ellipse_mask((ww,hh),(ww*.08,hh*.05,ww*.92,hh*.98),max(2,ww*.10)))
 return im
def split(n):
 # broadcast composite, intentionally not a claimed physically filmed angle
 im=Image.new('RGB',(W,H),'#101923')
 left=crop_resize(close_pose(n,'f'),(390,0,995,680),(610,660))
 right=crop_resize(close_pose(n,'m'),(370,0,975,680),(610,660))
 # angled screen division; retain unwarped identities
 lm=Image.new('L',left.size);ImageDraw.Draw(lm).polygon([(0,0),(610,0),(568,660),(0,660)],fill=255)
 rm=Image.new('L',right.size);ImageDraw.Draw(rm).polygon([(42,0),(610,0),(610,660),(0,660)],fill=255)
 im.paste(left,(0,0),lm);im.paste(right,(670,0),rm)
 d=ImageDraw.Draw(im);d.line([(638,0),(596,660)],fill='#deb249',width=3)
 return im
def decorate(im,t,mode):
 d=ImageDraw.Draw(im);im.paste(logo,(1186,22),logo)
 d.rounded_rectangle((21,22,307,62),radius=7,fill='#151c27');d.text((36,30),cfg.get('title','SPORUN MANŞETLERİ'),font=fnt(22,True),fill='#eac66a')
 d.rounded_rectangle((22,68,216,94),radius=5,fill='#6c1823');d.text((32,71),cfg.get('badge','STÜDYO PROVASI'),font=fnt(15,True),fill='white')
 k=active(t); d.rectangle((0,647,W,H),fill='#111c2b');d.rectangle((0,647,W,650),fill='#d7a73d'); 
 if mode in ('wide','split'):
  d.text((31,663),names['f'],font=fnt(25,True),fill='#f7f7f2');d.text((693,663),names['m'],font=fnt(25,True),fill='#f7f7f2')
  for kk,x in [('f',31),('m',693)]: d.ellipse((x,699,x+9,708),fill='#eac66a' if kk==k else '#4f5865')
 else:
  d.text((31,663),names['f' if mode=='left' else 'm'],font=fnt(26,True),fill='#f7f7f2')
 d.text((1000,698),'YAPAY ZEKA SUNUCULAR',font=fnt(14),fill='#b9c3cf')
 return im
cmd=['ffmpeg','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','1280x720','-r','30','-i','pipe:0','-i',a.audio,'-map','0:v:0','-map','1:a:0','-c:v','libx264','-preset','fast','-crf','19','-pix_fmt','yuv420p','-g','60','-c:a','aac','-b:a','128k','-ar','48000','-ac','2','-movflags','+faststart','-shortest',a.out]
if a.copy_audio:
 i=cmd.index('-c:a'); j=cmd.index('-movflags');cmd[i:j]=['-c:a','copy'];cmd.remove('-shortest')
pr=subprocess.Popen(cmd,stdin=subprocess.PIPE)
for n in range(frames):
 t=n/F;mode=shot(t)
 im=wide_pose(n) if mode=='wide' else split(n) if mode=='split' else close_pose(n,'f' if mode=='left' else 'm')
 pr.stdin.write(decorate(im,t,mode).tobytes())
pr.stdin.close();assert pr.wait()==0
