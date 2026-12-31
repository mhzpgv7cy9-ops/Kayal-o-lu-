import json,sys,math,pathlib,datetime,wave,os,subprocess,hashlib,re
import numpy as np
from PIL import Image,ImageDraw,ImageFont
P=pathlib.Path(__file__).resolve().parent;os.chdir(P)
forecast=json.loads((P/'forecast.json').read_text());script=json.loads((P/'script.json').read_text());summary=json.loads((P/'summary.json').read_text())
slot=forecast['edition']['slot'];retr=datetime.datetime.fromisoformat(forecast['retrievalFinishedTSI'])
districts={x['district']:x for x in forecast['districts']};W,H=1280,720;FPS=30;SR=48000;PER=1600
fontreg='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';fontbold='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
NAVY=(9,22,40);INK=(18,38,61);CARD=(26,52,77);CARD2=(20,44,69);TEXT=(242,248,253);MUTED=(160,190,214);BLUE=(114,202,247);GOLD=(255,202,89);ACC=(239,73,60);GREEN=(92,205,164)
months=['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];week=['Pzt','Sal','Çar','Per','Cum','Cmt','Paz']
def f(n,b=False):return ImageFont.truetype(fontbold if b else fontreg,n)
fonts={}
def F(n,b=False):
 k=(n,b)
 if k not in fonts:fonts[k]=f(n,b)
 return fonts[k]
def t(d,xy,txt,size=24,b=False,fill=TEXT,anchor=None):
 d.text(xy,str(txt),font=F(size,b),fill=fill,anchor=anchor)
def fit(d,xy,txt,w,size=29,minimum=15,b=False,fill=TEXT,anchor='mm'):
 while size>minimum and d.textlength(str(txt),font=F(size,b))>w:size-=1
 t(d,xy,txt,size,b,fill,anchor)
def roundrect(d,box,fill,r=20,outline=None,width=1):d.rounded_rectangle(box,radius=r,fill=fill,outline=outline,width=width)
def datefmt(s):
 x=datetime.date.fromisoformat(s);return f'{x.day} {months[x.month-1]} {week[x.weekday()]}'
def temperature(v):
 if v is None:return '—'
 s=str(int(v)) if float(v).is_integer() else f'{float(v):.1f}'.replace('.',',')
 return s+'°'
def obs_temp(v):
 return '—' if v is None else f'{float(v):.1f}'.replace('.',',')+'°'
def background():
 # Original subtle navy / cyan gradient, no borrowed graphics.
 y=np.linspace(0,1,H)[:,None,None];a=np.array([9,22,40])[None,None,:];b=np.array([17,43,67])[None,None,:]
 bg=np.broadcast_to(a+(b-a)*y,(H,W,3)).astype(np.uint8).copy();im=Image.fromarray(bg);d=ImageDraw.Draw(im)
 d.rectangle((0,0,W,8),fill=ACC);d.rectangle((0,0,112,8),fill=GOLD)
 return im
def header(im,title='MANİSA HAVA TAHMİNİ'):
 d=ImageDraw.Draw(im);t(d,(50,36),'KAYALIOĞLUSPOR TV',18,True,GOLD);t(d,(50,65),title,35,True,TEXT)
 roundrect(d,(950,34,1230,105),CARD2,14)
 t(d,(1090,52),slot+' BÜLTENİ' if slot!='preflight' else 'ÖN İZLEME',22,True,TEXT,'mt')
 t(d,(1090,80),retr.strftime('%d.%m.%Y · %H:%M TSİ'),16,False,MUTED,'mt')
 d.line((50,120,1230,120),fill=(46,76,102),width=2)
def footer(im,extra='Günlük tahmin değerleri ve istasyon ölçümleri birbirinden ayrılmıştır.'):
 d=ImageDraw.Draw(im);d.line((50,642,1230,642),fill=(46,76,102),width=2)
 t(d,(50,657),'Kaynak: Meteoroloji Genel Müdürlüğü',19,True,TEXT)
 fit(d,(1230,667),extra,720,18,12,False,MUTED,'rm')
 d.rectangle((50,702,1230,707),fill=(47,75,96))
def icon(im,cx,cy,code,phase,scale=1.):
 d=ImageDraw.Draw(im);code=str(code or '').upper();r=28*scale;shift=math.sin(phase)*7*scale
 def E(x0,y0,x1,y1,fill):d.ellipse((cx+x0*scale,cy+y0*scale,cx+x1*scale,cy+y1*scale),fill=fill)
 def cloud(y=0,gray=False):
  col=(158,179,195) if gray else (228,240,248)
  sx=shift
  E(-48+sx,-8+y,50+sx,24+y,col);E(-37+sx,-24+y,0+sx,18+y,col);E(-6+sx,-36+y,45+sx,19+y,col)
 def sun(x=0,y=0):
  u=cx+x*scale;v=cy+y*scale
  d.ellipse((u-r,v-r,u+r,v+r),fill=GOLD)
  for k in range(8):
   q=phase*.12+k*math.pi/4
   d.line((u+36*scale*math.cos(q),v+36*scale*math.sin(q),u+43*scale*math.cos(q),v+43*scale*math.sin(q)),fill=GOLD,width=max(2,round(4*scale)))
 if code in ('A','S','SO'):sun()
 elif code in ('AB','PB'):
  sun(-13,-15);cloud(6,False)
 elif code in ('CB','ÇB'):cloud(0,True);cloud(-12,False)
 elif code in ('Y','HY','SY','GSY','KGSY','KSY','MSY','KKY'):
  cloud(-8,True)
  for k in range(5):
   x=(-36+18*k)*scale;y=(24+((phase*7+k*7)%19))*scale
   d.line((cx+x,cy+y,cx+x-6*scale,cy+y+12*scale),fill=BLUE,width=max(2,round(4*scale)))
  if code in ('GSY','KGSY'):
   poly=[(-4,20),(14,20),(2,38),(15,38),(-8,62),(-3,41),(-15,41)]
   d.polygon([(cx+x*scale,cy+y*scale) for x,y in poly],fill=GOLD)
 elif code in ('KY','K','HKY'):
  cloud(-9,True)
  for k in range(4):
   x=(-30+k*20)*scale;y=(25+((phase*5+k*5)%21))*scale
   for ang in (0,math.pi/3,2*math.pi/3):
    dx=5*scale*math.cos(ang);dy=5*scale*math.sin(ang);d.line((cx+x-dx,cy+y-dy,cx+x+dx,cy+y+dy),fill=TEXT,width=2)
 elif code in ('SIS','SİS','PUS','PU'):
  cloud(-13,True)
  for i in range(3):
   d.rounded_rectangle((cx+(-47+shift+i*4)*scale,cy+(20+i*12)*scale,cx+(47+shift-i*6)*scale,cy+(25+i*12)*scale),radius=3,fill=MUTED)
 elif code in ('R','RR'):
  for i in range(3):
   d.arc((cx-46*scale+shift,cy-38*scale+i*21*scale,cx+40*scale+shift,cy+4*scale+i*21*scale),185,355,fill=BLUE,width=max(2,round(4*scale)))
 else:
  roundrect(d,(cx-34*scale,cy-34*scale,cx+34*scale,cy+34*scale),CARD2,16,outline=MUTED,width=2)
  t(d,(cx,cy),'—',32,True,MUTED,'mm')
def split_label(s):
 if not s:return ['Bilgi yok']
 if len(s)<21:return [s]
 words=s.split();a='';b=''
 for w in words:
  if len(a+' '+w)<22 and not b:a=(a+' '+w).strip()
  else:b=(b+' '+w).strip()
 return [a,b] if b else [a]
def district_card(item):
 im=background();header(im);d=ImageDraw.Draw(im)
 name=item['district'];idx=script.index(next(x for x in script if x.get('district')==name))
 t(d,(50,154),f'{idx:02}/17',22,True,GOLD);fit(d,(155,164),name,760,49,30,True,TEXT,'lm')
 t(d,(1230,172),'İLÇE MERKEZİ',18,True,MUTED,'rm')
 # Left observation, date and actual observed temperature distinct from forecasts.
 roundrect(d,(50,220,365,618),CARD2,22,outline=(55,87,110),width=2)
 t(d,(207,247),'SON ÖLÇÜM',23,True,BLUE,'mm');o=item.get('observation')
 if o and o['fresh']:
  stamp=datetime.datetime.fromisoformat(o['timeTSI'])
  fit(d,(207,291),stamp.strftime('%d.%m.%Y  %H:%M TSİ'),285,19,14,False,TEXT)
  t(d,(207,367),obs_temp(o['temperature']),61,True,TEXT,'mm')
  t(d,(207,421),'Ölçülen sıcaklık',19,False,MUTED,'mm')
  t(d,(207,475),'Nem  '+(str(int(o['humidityPct']))+'%' if o['humidityPct'] is not None else '—'),26,True,TEXT,'mm')
  fit(d,(207,525),o['condition'] or 'Hadise verisi yok',275,20,15,False,MUTED)
 else:
  t(d,(207,340),'—',60,True,MUTED,'mm');t(d,(207,402),'GÜNCEL ÖLÇÜM',19,True,MUTED,'mm');t(d,(207,432),'YOK',27,True,MUTED,'mm')
  if o:
   stamp=datetime.datetime.fromisoformat(o['timeTSI']);fit(d,(207,499),'Son kayıt '+stamp.strftime('%d.%m %H:%M'),280,17,13,False,MUTED)
 if name in ('Şehzadeler','Yunusemre') and forecast['centralShared']:
  t(d,(207,566),'Ortak Manisa merkez',17,True,GOLD,'mm');t(d,(207,590),'istasyonu • iki ilçe',17,False,MUTED,'mm')
 else:
  fit(d,(207,586),'İstasyon gözlemi • tahmin değil',285,16,12,False,MUTED)
 coords=[]
 for j,x in enumerate(item['forecast']):
  x0=385+j*282;x1=x0+268;cx=(x0+x1)//2
  rd=roundrect(d,(x0,220,x1,618),CARD,20,outline=(55,87,110),width=2)
  title=(('YARIN','CUMARTESİ','PAZAR') if slot=='19:00' else ('BUGÜN','YARIN','ERTESİ GÜN'))[j]
  t(d,(cx,245),title,19,True,GOLD if j==(0 if slot=='19:00' else 1) else MUTED,'mm')
  t(d,(cx,278),datefmt(x['date']),25,True,TEXT,'mm')
  coords.append((cx,354,x['code']))
  for k,line in enumerate(split_label(x['condition'])):fit(d,(cx,425+25*k),line,250,22,16,True,TEXT)
  d.line((x0+23,483,x1-23,483),fill=(71,103,130),width=1)
  t(d,(x0+72,508),'EN DÜŞÜK',15,True,BLUE,'mm');t(d,(x1-72,508),'EN YÜKSEK',15,True,GOLD,'mm')
  fit(d,(x0+72,552),temperature(x['low']),120,47,33,True,BLUE);fit(d,(x1-72,552),temperature(x['high']),120,47,33,True,GOLD)
  t(d,(cx,599),'GÜNLÜK TAHMİN',15,False,MUTED,'mm')
 footer(im,'Günlük tahmin sıcaklığı °C • Son ölçüm ayrı ve zaman damgalıdır')
 return im,coords
def opening():
 im=background();header(im);d=ImageDraw.Draw(im)
 t(d,(50,154),'17 İLÇE  •  3 GÜNLÜK TAHMİN',36,True,TEXT)
 t(d,(50,203),'Günlük en düşük/en yüksek sıcaklık ve ayrı zaman damgalı istasyon ölçümleri',18,False,MUTED)
 for i,x in enumerate(forecast['districts']):
  row=i//6;col=i%6;x0=50+col*198;y0=262+row*108
  roundrect(d,(x0,y0,x0+187,y0+86),CARD,15)
  fit(d,(x0+93,y0+25),x['district'],170,20,13,True)
  v=x['forecast'][0 if slot=='19:00' else 1];fit(d,(x0+93,y0+61),temperature(v['low'])+' / '+temperature(v['high']),170,23,17,True,GOLD)
 t(d,(50,605),'Kutulardaki değerler yarının günlük tahmini (en düşük / en yüksek).',18,False,MUTED)
 footer(im,'Veri kontrolü: '+retr.strftime('%d.%m.%Y %H:%M TSİ'));return im,[]
def closing():
 im=background();header(im,'MANİSA • GENEL GÖRÜNÜM');d=ImageDraw.Draw(im)
 t(d,(50,154),'YARIN  •  '+datefmt(forecast['districts'][0]['forecast'][0 if slot=='19:00' else 1]['date']),40,True,TEXT)
 boxes=[(50,225,425,554),(451,225,826,554),(852,225,1230,554)]
 for x in boxes:roundrect(d,x,CARD2,22,outline=(55,87,110),width=2)
 title=['EN DÜŞÜK','EN YÜKSEK','YAĞIŞ TAHMİNİ']
 vals=[temperature(summary.get('minTomorrow')),temperature(summary.get('maxTomorrow')),str(summary['rainTomorrowCount'])+' / '+str(summary['conditionCount'])]
 colors=[BLUE,GOLD,GREEN]
 subs=[', '.join(summary.get('lowDistricts',[])),', '.join(summary.get('highDistricts',[])),'Hava olayı verisi bulunan ilçeler']
 for (x0,y0,x1,y1),label,val,color,sub in zip(boxes,title,vals,colors,subs):
  cx=(x0+x1)//2;t(d,(cx,269),label,23,True,MUTED,'mm');fit(d,(cx,377),val,340,61,35,True,color)
  for k,ln in enumerate(split_label(sub or 'Bilgi yok')):fit(d,(cx,480+24*k),ln,345,20,13,False,TEXT)
 t(d,(50,588),'Günlük tahminler güncellenebilir. Resmî meteorolojik uyarılar: mgm.gov.tr',21,False,TEXT)
 footer(im,'Karşılaştırma yalnızca geçerli ilçe tahminleriyle yapılmıştır.');return im,[]
def base_for(s):
 if s['type']=='open':return opening()
 if s['type']=='end':return closing()
 return district_card(districts[s['district']])
def voice_data(name):
 with wave.open('wav/'+name+'.wav','rb') as src:
  assert src.getframerate()==SR and src.getnchannels()==1 and src.getsampwidth()==2
  a=np.frombuffer(src.readframes(src.getnframes()),'<i2').astype(np.float64)/32768.
 assert np.isfinite(a).all();assert np.sqrt(np.mean(a*a))>.008
 n=math.ceil((len(a)+int(.28*SR))/PER);return a,n
def limited(a,gain,cap):
 x=a*gain;k=240;n=math.ceil(len(x)/k);z=np.pad(x,(0,n*k-len(x)))
 peaks=np.max(np.abs(z.reshape(n,k)),axis=1)
 near=np.maximum(peaks,np.maximum(np.r_[peaks[0],peaks[:-1]],np.r_[peaks[1:],peaks[-1]]))
 g=np.minimum(1.,cap/np.maximum(near,1e-9))
 for j in range(1,len(g)):g[j]=min(g[j],g[j-1]+.035)
 env=np.interp(np.arange(len(x)),np.arange(n+1)*k,np.r_[g,g[-1]])
 y=x*env;assert np.max(np.abs(y))<=cap+1e-5;return y
def build_audio(cap=.32,targetdb=-18.):
 rows=[];target=10**(targetdb/20)
 with wave.open('narration.wav','wb') as w:
  w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR)
  for s in script:
   a,n=voice_data(s['name']);r=np.sqrt(np.mean(a*a));lo=0;hi=min(30,max(2,target/r*5))
   for i in range(13):
    mid=(lo+hi)/2;y=limited(a,mid,cap);rms=np.sqrt(np.mean(y*y))
    if rms<target:lo=mid
    else:hi=mid
   y=limited(a,(lo+hi)/2,cap);out=np.zeros(n*PER,np.int16);out[:len(y)]=(y*32767).astype(np.int16)
   w.writeframes(np.repeat(out[:,None],2,axis=1).astype('<i2').tobytes())
   rows.append({'name':s['name'],'frames':n,'sourceSeconds':round(len(a)/SR,3),'peakDb':round(20*np.log10(np.max(np.abs(y))),2),'rmsDb':round(20*np.log10(np.sqrt(np.mean(y*y))),2)})
 (P/'shot-manifest.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2));return rows
def render_video(rows):
 n=sum(x['frames'] for x in rows)
 # Single raw CFR frame pipeline; avoids container concat timing drift.
 proc=subprocess.Popen(['ffmpeg','-v','error','-nostdin','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r','30','-i','pipe:0','-frames:v',str(n),'-an','-c:v','libx264','-threads','4','-preset','veryfast','-crf','23','-maxrate','600k','-bufsize','1200k','-pix_fmt','yuv420p','-g','60','-keyint_min','60','-sc_threshold','0','-video_track_timescale','90000','video-only.mp4'],stdin=subprocess.PIPE)
 sheet=Image.new('RGB',(1280,math.ceil(len(script)/5)*146),(9,22,37))
 try:
  for idx,(s,r) in enumerate(zip(script,rows)):
   base,icons=base_for(s)
   # Progress bar and original weather symbols animate continuously; district typography and numbers remain stable.
   for i in range(r['frames']):
    frame=base.copy();dr=ImageDraw.Draw(frame)
    for j,(cx,cy,code) in enumerate(icons):icon(frame,cx,cy,code,2*math.pi*i/150+j*.8,.95)
    p=(i+1)/r['frames'];dr.rectangle((50,702,int(50+1180*p),707),fill=GOLD)
    if i==min(45,r['frames']-1):
     thumb=frame.resize((256,144),Image.Resampling.LANCZOS);sheet.paste(thumb,((idx%5)*256,(idx//5)*146))
    proc.stdin.write(frame.tobytes())
   print('rendered',s['name'],r['frames'],flush=True)
 finally:proc.stdin.close()
 assert proc.wait()==0
 sheet.save('contact.jpg',quality=90)
def measure(path):
 log=subprocess.run(['ffmpeg','-nostdin','-v','info','-i',path,'-map','0:a','-af','ebur128=peak=true','-f','null','-'],check=True,capture_output=True,text=True).stderr
 summary=log[log.rfind('Summary:'):];lufs=float(re.search(r'I:\s*(-?[0-9.]+) LUFS',summary).group(1));peak=float(re.search(r'Peak:\s*(-?[0-9.]+) dBFS',summary).group(1));return lufs,peak,summary
def main():
 if '--preview' in sys.argv:
  for i,s in enumerate(script[:3]):
   im,icons=base_for(s)
   for j,(cx,cy,code) in enumerate(icons):icon(im,cx,cy,code,j*.8,.95)
   im.save(f'preview-{i}.jpg',quality=93)
  return
 rows=build_audio(.32,-18.);render_video(rows)
 for cap in (.32,.25,.20):
  if cap!=.32:build_audio(cap,-18.)
  subprocess.run(['ffmpeg','-v','error','-nostdin','-y','-i','video-only.mp4','-i','narration.wav','-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','160k','-ar','48000','-ac','2','-movflags','+faststart','programme.mp4'],check=True)
  lufs,peak,log=measure('programme.mp4');print('MASTER',cap,lufs,peak,flush=True)
  if -20<lufs<-12 and peak<=-1.:break
 else:raise RuntimeError('True peak or loudness out of bounds')
 (P/'loudness.log').write_text(log);(P/'master.json').write_text(json.dumps({'integratedLufs':lufs,'truePeakDbfs':peak,'pcmCap':cap},indent=2))
if __name__=='__main__':main()
