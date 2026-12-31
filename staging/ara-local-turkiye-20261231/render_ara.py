"""Original 31 Dec newsroom assembly on isolated Actions runner.
Use one continuous synthetic Turkish voice and licensed unchanged photos."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageDraw, ImageFont, ImageOps
import subprocess, json, math, wave, os, sys, hashlib
P=Path(__file__).resolve().parent; A=P.parent/'night-presenter'
R=A/'rhubarb/Rhubarb-Lip-Sync-1.14.0-Linux/rhubarb'
FONT='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'; BOLD='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
FEED=json.loads((P/'feed.json').read_text());rows=FEED['headlines'];photos=FEED['photos']
for f in ('adjusted','cues','clips','frames','media'): (P/f).mkdir(exist_ok=True)
def run(cmd):subprocess.run(cmd,check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
def ft(d,t,maxwidth,initial=32,bold=True):
 size=initial
 while size>13 and d.textlength(t,font=ImageFont.truetype(BOLD if bold else FONT,size))>maxwidth:size-=1
 return ImageFont.truetype(BOLD if bold else FONT,size)
def textfit(d,x,y,t,w,size,bold=True,color='white'):d.text((x,y),t,font=ft(d,t,w,size,bold),fill=color)
def header(row):
 im=Image.new('RGB',(1280,720),'#141b25');d=ImageDraw.Draw(im)
 d.rectangle((0,0,1280,90),fill='#620f22');d.rectangle((0,90,1280,95),fill='#f0c658')
 textfit(d,29,12,'16.00 ARA HABER',650,32)
 textfit(d,29,55,row.get('category','GÜNDEM'),800,20,False,color='#ffdc7e')
 textfit(d,890,24,'31 ARALIK 2026',360,26,color='#f2cc61')
 textfit(d,36,110,row['display_title'],1208,36,color='#ffd569')
 textfit(d,36,166,row['subtitle'],1208,23,False,color='#e9e9e8')
 d.rectangle((0,662,1280,720),fill='#620f23')
 textfit(d,35,675,row['source'],1200,20,False)
 return im,d
def card(row,variant=0):
 n=row['name'];rr=row['rows']
 if n=='01a-remembrance':
  im=Image.new('RGB',(1280,720),'#0a0a0a');d=ImageDraw.Draw(im)
  def centered(y,t,size,bold=True,color='#efefef'):
   font=ft(d,t,1160,size,bold);d.text(((1280-d.textlength(t,font=font))/2,y),t,font=font,fill=color)
  centered(62,'ACIMIZ BÜYÜK',40)
  d.line((280,139,1000,139),fill='#626262',width=2)
  centered(196,'Muhammet Enes Akgün',50)
  centered(263,'20 yaşında',27,False,'#bebebe')
  centered(345,'Ramazan Akadar',50)
  centered(412,'22 yaşında',27,False,'#bebebe')
  centered(520,'Ailelerine ve spor camiamıza başsağlığı diliyoruz.',31,False)
  centered(610,'31 ARALIK 2026  |  KAYALIOĞLUSPOR TV',22,False,'#b8b8b8')
  out=P/'frames'/f"{n}-{variant}.png";im.save(out);return out
 im,d=header(row)
 if variant==0:
  rh=min(94,414//len(rr));sy=219
  for i,line in enumerate(rr):
   y=sy+i*rh;d.rounded_rectangle((35,y,1245,y+rh-10),radius=8,fill='#283545' if i%2==0 else '#1e2937')
   d.rectangle((35,y,42,y+rh-10),fill='#d9ad42')
   textfit(d,62,y+(rh-10-ft(d,line,1150,29).size)//2-4,line,1150,29)
 else:
  main=row.get('stat',['31','ARALIK','2026 • Perşembe'])
  d.rounded_rectangle((36,217,477,631),radius=18,fill='#6a1327')
  textfit(d,57,297,main[0],400,115,color='#f5cc58')
  textfit(d,61,440,main[1],398,38,color='white')
  textfit(d,61,516,main[2],398,25,False,color='#fbe4a6')
  rh=min(95,414//len(rr))
  for i,line in enumerate(rr):
   y=219+i*rh;d.rounded_rectangle((503,y,1245,y+rh-9),radius=7,fill='#273343')
   textfit(d,523,y+20,line,702,26)
 out=P/'frames'/f"{n}-{variant}.png";im.save(out);return out
def photo_card(row,key):
 im=Image.new('RGB',(1280,720),'#101720');d=ImageDraw.Draw(im);asset=photos[key];photo=ImageOps.exif_transpose(Image.open(P/'media'/asset['file'])).convert('RGB')
 photo.thumbnail((1280,544),Image.Resampling.LANCZOS)
 im.paste(photo,((1280-photo.width)//2,52+(544-photo.height)//2))
 d=ImageDraw.Draw(im);d.rectangle((0,0,1280,52),fill='#620f23');d.rectangle((0,49,1280,52),fill='#efc653')
 textfit(d,22,9,row['display_title'],900,24,color='white');textfit(d,1005,9,'31 ARALIK 2026',250,19,color='#f4d260')
 d.rectangle((0,596,1280,720),fill='#111924');d.rectangle((0,596,1280,601),fill='#dcb84f')
 textfit(d,24,607,asset['label'],1232,24,color='#ffda73')
 textfit(d,24,644,asset['credit']+' | '+asset['license'],1232,18,False)
 textfit(d,24,675,asset['note'],1232,18,False)
 out=P/'frames'/f"{row['name']}-{key}.png";im.save(out);return out
def enc_card(im,frames,out):
 run(['ffmpeg','-v','error','-y','-loop','1','-framerate','30','-i',str(im),'-frames:v',str(frames),'-an','-c:v','libx264','-preset','veryfast','-crf','26','-bf','0','-pix_fmt','yuv420p','-r','30','-g','300','-keyint_min','30','-sc_threshold','0','-threads','1','-movflags','+faststart',str(out)])
def prepare(row):
 n=row['name'];raw=P/'wav'/f'{n}.wav';tmp=P/'adjusted'/f'{n}-raw.wav';pad=P/'adjusted'/f'{n}.wav'
 run(['ffmpeg','-v','error','-y','-i',str(raw),'-af','highpass=f=70,loudnorm=I=-16:TP=-1.5:LRA=7','-ar','48000','-ac','1','-c:a','pcm_s16le',str(tmp)])
 with wave.open(str(tmp)) as w:samples=w.getnframes();buf=w.readframes(samples)
 N=math.ceil(samples/1600)
 with wave.open(str(pad),'wb') as w:w.setnchannels(1);w.setsampwidth(2);w.setframerate(48000);w.writeframes(buf+b'\0\0'*(N*1600-samples))
 cue=P/'cues'/f'{n}.json'
 pref=min(180 if n.startswith('01') else 120,N)
 suff=min(135 if n.startswith('99') else 90,max(0,N-pref))
 cues=[]
 for j,(begin,count) in enumerate(((0,pref),(N-suff,suff))):
  if count<=0:continue
  wav16=P/'cues'/f'{n}-{j}.wav';small=P/'cues'/f'{n}-{j}.json'
  with wave.open(str(pad)) as w:
   w.setpos(begin*1600);rawseg=w.readframes(count*1600)
  temp=P/'cues'/f'{n}-{j}-48.wav'
  with wave.open(str(temp),'wb') as w:w.setnchannels(1);w.setsampwidth(2);w.setframerate(48000);w.writeframes(rawseg)
  run(['ffmpeg','-v','error','-y','-i',str(temp),'-ar','16000','-ac','1','-c:a','pcm_s16le',str(wav16)])
  run([str(R),'--threads','1','-r','phonetic','-f','json','-o',str(small),str(wav16)])
  seq=json.loads(small.read_text())['mouthCues'];off=begin/30
  if cues and off>cues[-1]['end']:cues.append({'start':cues[-1]['end'],'end':off,'value':'X'})
  for x in seq:cues.append({'start':off+x['start'],'end':off+x['end'],'value':x['value']})
  if cues[-1]['end']<(begin+count)/30:cues.append({'start':cues[-1]['end'],'end':(begin+count)/30,'value':'X'})
 cue.write_text(json.dumps({'mouthCues':cues}))
 frames=[card(row,0)]
 for key in row.get('photos',[]):frames.append(photo_card(row,key))
 frames.append(card(row,1))
 return row,N,pad,cue,frames
def render(item):
 row,N,pad,cue,frames=item;n=row['name'];out=[]
 prefix=180 if n.startswith('01') else 120;suffix=135 if n.startswith('99') else 90
 prefix=min(prefix,N);suffix=min(suffix,max(0,N-prefix))
 env={**os.environ,'OPENBLAS_NUM_THREADS':'1','OMP_NUM_THREADS':'1','MKL_NUM_THREADS':'1'}
 def anchor(start,duration,tag):
  f=P/'clips'/f'{n}-{tag}.mp4'
  subprocess.run([sys.executable,str(A/'render_anchor.py'),'--audio',str(pad),'--cues',str(cue),'--frames',str(duration),'--start-frame',str(start),'--title',row['display_title'],'--out',str(f)],check=True,env=env)
  return f,duration
 out.append(anchor(0,prefix,'intro'));length=N-prefix-suffix
 if length>0:
  k=min(len(frames),max(1,length//160));lengths=[length//k]*k;lengths[-1]+=length%k
  for i,(pic,d) in enumerate(zip(frames,lengths)):
   f=P/'clips'/f'{n}-visual{i}.mp4';enc_card(pic,d,f);out.append((f,d))
 if suffix:out.append(anchor(N-suffix,suffix,'outro'))
 print(n,N,'frames',flush=True);return out,N,pad
if __name__=='__main__':
 assert all((P/'media'/v['file']).is_file() for v in photos.values())
 with ThreadPoolExecutor(max_workers=2) as e:items=list(e.map(prepare,rows))
 with ThreadPoolExecutor(max_workers=3) as e:results=list(e.map(render,items))
 total=sum(x[1] for x in results);concat=''.join(f"file '{f}'\nduration {n/30:.9f}\n" for clips,_,_ in results for f,n in clips)
 (P/'concat.txt').write_text(concat)
 with wave.open(str(P/'master.wav'),'wb') as w:
  w.setnchannels(1);w.setsampwidth(2);w.setframerate(48000)
  for _,_,f in results:
   with wave.open(str(f)) as r:w.writeframesraw(r.readframes(r.getnframes()))
 out=P/'ara-haber-yerel-turkiye-20261231-1600.mp4'
 run(['ffmpeg','-v','error','-y','-f','concat','-safe','0','-i',str(P/'concat.txt'),'-i',str(P/'master.wav'),'-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-ar','48000','-ac','2','-b:a','128k','-t',f'{total/30:.9f}','-movflags','+faststart',str(out)])
 print('total',total,total/30,out,flush=True)
 (P/'media-rights.json').write_text(json.dumps([dict(key=k,sha256=hashlib.sha256((P/'media'/v['file']).read_bytes()).hexdigest(),**v,changes='Unmodified photographic content, displayed proportionally within video with visible attribution and distinct archive date; no event recording implied.') for k,v in photos.items()],ensure_ascii=False,indent=2))
