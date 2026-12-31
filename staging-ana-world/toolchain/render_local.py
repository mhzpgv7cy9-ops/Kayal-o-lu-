"""Local original newsroom render: recovered approved anchor, original visual facts and licensed unchanged images.
No media published from this script."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageDraw, ImageFont
import subprocess, json, math, wave, os, sys, hashlib
P=Path(__file__).resolve().parent; A=P.parent/'night-presenter'
R=A/'rhubarb/Rhubarb-Lip-Sync-1.14.0-Linux/rhubarb'
FONT='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'; BOLD='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
rows=json.loads((P/'feed.json').read_text())['headlines']
for f in ('adjusted','cues','clips','frames'): (P/f).mkdir(exist_ok=True)
photos={
'akhisar-city.jpg':dict(label='AKHİSAR HÜRRİYET MAHALLESİ • 25 ŞUBAT 2022',credit='Barisgezici • CC BY-SA 4.0',license='https://creativecommons.org/licenses/by-sa/4.0/',url='https://commons.wikimedia.org/wiki/File:Günümüzden_Akhisar_Genel_Görünüm.jpg',note='Şehir arşivi; bugünkü depremin görüntüsü değildir.'),
'akhisar-map.png':dict(label='AKHİSAR İLÇESİNİN MANİSA İÇİNDEKİ KONUMU • 2010',credit='The Emirr • CC BY 3.0',license='https://creativecommons.org/licenses/by/3.0/',url='https://commons.wikimedia.org/wiki/File:Manisa_location_Akhisar.svg',note='İlçe konum haritası; depremin merkez üssü koordinatları AFAD kaydında.'),
'akhisar-kece.jpg':dict(label='AKHİSAR’DA KEÇECİLİK • 20 MART 2007',credit='Dosseman • CC BY-SA 4.0',license='https://creativecommons.org/licenses/by-sa/4.0/',url="https://commons.wikimedia.org/wiki/File:Orhan_Patoğlu's_workshop_in_Akhisar.jpg",note='Keçe ustası Orhan Patoğlu’nun atölyesi; sergide çekilmedi.'),
'igne-oyasi.jpg':dict(label='İĞNE OYASI • 5 HAZİRAN 2015',credit='Plusea • CC BY 2.0',license='https://creativecommons.org/licenses/by/2.0/',url='https://commons.wikimedia.org/wiki/File:Igne_Oyasi_coin-cell_holder_(18614268755).jpg',note='El sanatı örneği; bugünkü sergide çekilmedi.')
}
def run(cmd):subprocess.run(cmd,check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
def ft(d,t,maxwidth,initial=32,bold=True):
 size=initial
 while size>13 and d.textlength(t,font=ImageFont.truetype(BOLD if bold else FONT,size))>maxwidth:size-=1
 return ImageFont.truetype(BOLD if bold else FONT,size)
def textfit(d,x,y,t,w,size,bold=True,color='white'):d.text((x,y),t,font=ft(d,t,w,size,bold),fill=color)
def header(row):
 im=Image.new('RGB',(1280,720),'#131a25');d=ImageDraw.Draw(im)
 d.rectangle((0,0,1280,88),fill='#620f23');d.rectangle((0,88,1280,94),fill='#efc653')
 textfit(d,28,13,'ÖĞLE HABERLERİ',640,28,color='white')
 textfit(d,28,53,'MANİSA • AKHİSAR • KAYALIOĞLU',770,20,False,color='#ffdf82')
 textfit(d,925,25,'31 ARALIK 2026',320,25,color='#f2cc61')
 textfit(d,36,111,row['display_title'],1208,36,color='#ffd569')
 textfit(d,36,166,row['subtitle'],1208,22,False,color='#e9e9e8')
 d.rectangle((0,661,1280,720),fill='#620f23')
 textfit(d,35,676,row['source'],1200,20,False)
 return im,d
def card(row,variant=0):
 im,d=header(row);rr=row['rows']
 if variant==0:
  # Four factual information strips. Accent visual scale for selected key.
  rh=min(94,422//len(rr));sy=218
  for i,line in enumerate(rr):
   y=sy+i*rh;d.rounded_rectangle((35,y,1245,y+rh-11),radius=8,fill='#273343' if i%2==0 else '#1e2937')
   d.rectangle((35,y,42,y+rh-11),fill='#d9ac42')
   textfit(d,65,y+(rh-11-min(29,ft(d,line,1160,29).size))//2-4,line,1155,29)
 else:
  n=row['name']; first={
    '01-open':('31','ARALIK','2026 • Perşembe'),
    '02-quake':('3,6','ML','7,0 km derinlik'),
    '03-safety':('112','ACİL ÇAĞRI','Çök • Kapan • Tutun'),
    '04-prepared':('01','ÖNCEDEN','Toplanma alanını öğren'),
    '05-farm':('2027','ÇKS','Son gün 31 Aralık'),
    '06-power':('186','BİLGİ / ARIZA','Adres bazında sorgula'),
    '07-culture':('18:00','SERGİ','31 Aralık • Son gün'),
    '08-holiday':('1','OCAK','Cuma • Genel tatil'),
    '09-sport':('2–3','OCAK','2027 • Maç takvimi'),
    '10-close':('2027','YENİ YIL','Kayalıoğlu’na sağlık ve huzur')
  }[n]
  d.rounded_rectangle((36,217,477,631),radius=18,fill='#6a1327')
  textfit(d,61,295,first[0],395,118,color='#f5cc58')
  textfit(d,64,441,first[1],391,40,color='white')
  textfit(d,65,514,first[2],393,25,False,color='#fbe4a6')
  rh=min(95,414//len(rr))
  for i,line in enumerate(rr):
   y=219+i*rh;d.rounded_rectangle((503,y,1245,y+rh-9),radius=7,fill='#273343')
   textfit(d,523,y+20,line,702,26)
 out=P/'frames'/f"{row['name']}-{variant}.png";im.save(out);return out
def photo_card(row,key):
 im,d=header(row);asset=photos[key];photo=Image.open(P/'media'/key).convert('RGB')
 photo.thumbnail((1120,375),Image.Resampling.LANCZOS)
 im.paste(photo,((1280-photo.width)//2,204+(375-photo.height)//2))
 d=ImageDraw.Draw(im)
 d.rectangle((31,582,1249,655),fill='#111924')
 textfit(d,44,587,asset['label'],1185,22,color='#f9d26b')
 textfit(d,44,615,asset['credit']+' | '+asset['license'].replace('https://','')+' | Görüntü ekrana sığdırılmıştır.',1185,16,False)
 textfit(d,44,635,asset['note'],1185,14,False)
 out=P/'frames'/f"{row['name']}-{key}.png";im.save(out);return out
def visual_card(row):
 im,d=header(row);n=row['name']
 # Coordinate reading (no invented epicentre map), calendar, and electricity
 # schedule use original drawings from facts rather than simulated event photos.
 if n=='02-quake':
  d.rounded_rectangle((38,215,1242,631),radius=15,fill='#263141')
  textfit(d,60,234,'AFAD • EN YAKIN 5 YERLEŞİM',1168,34,color='#f2c55b')
  dist=[('Hürriyet','0,15'),('Atatürk','2,03'),('Hacı İshak','2,33'),('İnönü','2,59'),('Ragıp Bey','2,78')]
  for i,(nm,km) in enumerate(dist):
   y=301+i*55
   d.rounded_rectangle((65,y,1215,y+47),radius=6,fill='#17202d')
   textfit(d,86,y+7,nm,650,27)
   d.rounded_rectangle((700,y+8,700+int(float(km.replace(',','.'))/2.8*360),y+39),radius=4,fill='#dbb84e')
   textfit(d,1083,y+8,km+' km',123,21,color='#fff0bf')
  textfit(d,62,595,'Kaynak: AFAD olay kaydındaki 5 en yakın yerleşim tablosu',1180,17,False)
 elif n=='06-power':
  start=9;end=17;left=375;right=1194;x=lambda z:left+(z-start)/(end-start)*(right-left)
  for h in range(start,end+1):
   d.line((x(h),240,x(h),596),fill='#3a4a5a',width=2)
   textfit(d,int(x(h))-24,211,f'{h:02}:00',70,18)
  for i,(s,e,l) in enumerate([(9,13,'Aşağıdolma grubu'),(10,14,'Kayalıoğlu grubu'),(11,17,'İsaca grubu')]):
   y=285+i*100
   textfit(d,42,y+10,l,315,26)
   d.rounded_rectangle((x(s),y,x(e),y+56),radius=9,fill='#bd8227' if i!=1 else '#b42045')
   textfit(d,int(x(s))+10,y+13,f'{s:02}:00–{e:02}:00',int(x(e)-x(s))-21,26)
  textfit(d,42,605,'Çizelge planlanan aralıkları gösterir, anlık kesinti durumunu değil.',1200,19,False)
 else:
  return card(row,1)
 out=P/'frames'/f"{row['name']}-visual.png";im.save(out);return out
def enc_card(im,frames,out):
 run(['ffmpeg','-v','error','-y','-loop','1','-framerate','30','-i',str(im),'-frames:v',str(frames),'-an','-c:v','libx264','-preset','veryfast','-crf','27','-bf','0','-pix_fmt','yuv420p','-r','30','-g','300','-keyint_min','30','-sc_threshold','0','-threads','1','-movflags','+faststart',str(out)])
def prepare(row):
 n=row['name'];raw=P/'wav'/f'{n}.wav';tmp=P/'adjusted'/f'{n}-raw.wav';pad=P/'adjusted'/f'{n}.wav'
 run(['ffmpeg','-v','error','-y','-i',str(raw),'-af','highpass=f=70,loudnorm=I=-16:TP=-1.5:LRA=7','-ar','48000','-ac','1','-c:a','pcm_s16le',str(tmp)])
 with wave.open(str(tmp)) as w:samples=w.getnframes();buf=w.readframes(samples)
 N=math.ceil(samples/1600)
 with wave.open(str(pad),'wb') as w:w.setnchannels(1);w.setsampwidth(2);w.setframerate(48000);w.writeframes(buf+b'\0\0'*(N*1600-samples))
 cue=P/'cues'/f'{n}.json'
 pref=min(180 if n.startswith('01') else 120,N)
 suff=min(135 if n.startswith('10') else 90,max(0,N-pref))
 cues=[]
 # Only visible anchor intervals need sync analysis. Rejoin cue offsets into
 # same continuous (master speech) timeline; no fake mouth motion.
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
  for x in seq:
   cues.append({'start':off+x['start'],'end':off+x['end'],'value':x['value']})
  if cues[-1]['end']<(begin+count)/30:cues.append({'start':cues[-1]['end'],'end':(begin+count)/30,'value':'X'})
 cue.write_text(json.dumps({'mouthCues':cues}))
 frames=[card(row,0),visual_card(row)]
 photo_keys={'02-quake':['akhisar-map.png','akhisar-city.jpg'],'07-culture':['akhisar-kece.jpg','igne-oyasi.jpg']}.get(n,[])
 for key in photo_keys:
  if (P/'media'/key).is_file():frames.append(photo_card(row,key))
 return row,N,pad,cue,frames
def render(item):
 row,N,pad,cue,frames=item;n=row['name'];out=[]
 prefix=180 if n.startswith('01') else 120
 suffix=135 if n.startswith('10') else 90
 prefix=min(prefix,N);suffix=min(suffix,max(0,N-prefix))
 env={**os.environ,'OPENBLAS_NUM_THREADS':'1','OMP_NUM_THREADS':'1','MKL_NUM_THREADS':'1'}
 def anchor(start,duration,tag):
  f=P/'clips'/f'{n}-{tag}.mp4'
  subprocess.run([sys.executable,str(A/'render_anchor.py'),'--audio',str(pad),'--cues',str(cue),'--frames',str(duration),'--start-frame',str(start),'--title',row['display_title'],'--out',str(f)],check=True,env=env)
  return f,duration
 out.append(anchor(0,prefix,'intro'))
 length=N-prefix-suffix
 if length>0:
  k=min(len(frames),max(1,length//180));lengths=[length//k]*k;lengths[-1]+=length%k
  for i,(pic,d) in enumerate(zip(frames,lengths)):
   f=P/'clips'/f'{n}-visual{i}.mp4';enc_card(pic,d,f);out.append((f,d))
 if suffix:out.append(anchor(N-suffix,suffix,'outro'))
 print(n,N,'frames',flush=True);return out,N,pad
if __name__=='__main__':
 with ThreadPoolExecutor(max_workers=2) as e:items=list(e.map(prepare,rows))
 with ThreadPoolExecutor(max_workers=2) as e:results=list(e.map(render,items))
 total=sum(x[1] for x in results);concat=''.join(f"file '{f}'\nduration {n/30:.9f}\n" for clips,_,_ in results for f,n in clips)
 (P/'concat.txt').write_text(concat)
 with wave.open(str(P/'master.wav'),'wb') as w:
  w.setnchannels(1);w.setsampwidth(2);w.setframerate(48000)
  for _,_,f in results:
   with wave.open(str(f)) as r:w.writeframesraw(r.readframes(r.getnframes()))
 out=P/'ogle-haberleri-yerel-20261231.mp4'
 run(['ffmpeg','-v','error','-y','-f','concat','-safe','0','-i',str(P/'concat.txt'),'-i',str(P/'master.wav'),'-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-ar','48000','-ac','2','-b:a','128k','-t',f'{total/30:.9f}','-movflags','+faststart',str(out)])
 print('total',total,total/30,out,flush=True)
 (P/'media-rights.json').write_text(json.dumps([dict(file=k,sha256=hashlib.sha256((P/'media'/k).read_bytes()).hexdigest(),**v,changes='Unmodified photographic content, fit within a frame, visibly attributed; resized only; no implied endorsement.',redistribution='Original CC license retained for this component') for k,v in photos.items() if (P/'media'/k).exists()],ensure_ascii=False,indent=2))
