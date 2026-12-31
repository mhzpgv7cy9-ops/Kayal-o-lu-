import json, os, sys, hashlib, urllib.request, urllib.parse, io, shutil, time
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
D=json.loads(Path('academy.json').read_text())
local=Path('local'); M=local/'media'; M.mkdir(exist_ok=True)
index=int(sys.argv[1]); part=D['parts'][index-1]; sources=D['sources']
photo_root=Path('photo-cache'); photo_root.mkdir(exist_ok=True)
rights={}; photos={}
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def dump(p,d):p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
def font(size,bold=True):return ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans'+('-Bold' if bold else '')+'.ttf',size)
def fit(d,s,maxwidth,size=42,bold=True):
 while size>16 and d.textlength(s,font=font(size,bold))>maxwidth:size-=1
 return font(size,bold)
def card(k,title,rows):
 im=Image.new('RGB',(1100,600),'#12262b');d=ImageDraw.Draw(im)
 for y in range(600):
  t=y/600;d.line((0,y,1100,y),fill=(int(7+12*t),int(31+14*t),int(26+18*t)))
 d.rectangle((0,0,1100,10),fill='#ecb84e')
 d.text((38,29),'KAYALI TV   /   AMATÖR KULÜBÜN OKULU',font=font(23),fill='#f2ce76')
 d.text((38,84),title,font=fit(d,title,1024,50),fill='white')
 subtitle=['ANTRENMAN & ÖĞRENME','MAÇ GÜNÜ ORGANİZASYONU','MAÇ ANALİZİ','KULÜP GELİŞİMİ'][index-1]
 d.text((38,154),f'{index}. BÖLÜM | {subtitle}',font=fit(d,subtitle,1020,29),fill='#c3ddcf')
 for i,t in enumerate(rows):
  y=210+i*112;d.rounded_rectangle((38,y,1062,y+96),radius=12,fill='#1f4a3d')
  d.ellipse((60,y+30,92,y+62),fill='#e6b94a')
  d.text((116,y+28),t,font=fit(d,t,920,35),fill='white')
 p=M/(k+'.jpg');im.save(p,quality=93)
 rights[k]={'path':'media/'+p.name,'label':'Özgün eğitim kartı','author':'Kayalıoğluspor TV','license':'Özgün tasarım','note':'Eğitim amaçlı kurgusal örnek ve genel yaklaşım.','source':sources[0],'sources':sources,'sha256':sha(p)}
for a in D['photos']:
 key,file,author,lic,label,url=a
 if not any(r[2]==key for r in part['rows']):continue
 name=file.replace(' ','_');h=hashlib.md5(name.encode()).hexdigest(); raw='https://upload.wikimedia.org/wikipedia/commons/'+h[0]+'/'+h[:2]+'/'+urllib.parse.quote(name)
 src='https://commons.wikimedia.org/wiki/File:'+urllib.parse.quote(name)
 p=photo_root/(key+'.jpg'); meta=photo_root/(key+'.json')
 if not p.exists():
  try:
   for attempt in range(2):
    try:
     req=urllib.request.Request(raw,headers={'User-Agent':'Kayaliogluspor TV research (CC attribution; https://github.com/mhzpgv7cy9-ops/Kayal-o-lu-)'})
     with urllib.request.urlopen(req,timeout=40) as resp: dat=resp.read()
     break
    except Exception:
     if attempt==1:raise
     time.sleep(2)
   im=Image.open(io.BytesIO(dat)).convert('RGB');im.thumbnail((1100,620));im.save(p,quality=93)
   dump(meta,{'source':src,'downloadUrl':raw,'sha256Original':hashlib.sha256(dat).hexdigest(),'sha256':sha(p)})
  except Exception as e:
   print('PHOTO FALLBACK',key,e);continue
 q=M/(key+'.jpg');shutil.copyfile(p,q);md=json.loads(meta.read_text());assert sha(q)==md['sha256']
 rights[key]={**md,'path':'media/'+q.name,'label':label,'author':author,'license':lic,'licenseUrl':url,'note':'Arşiv fotoğrafı | '+url.replace('https://','')+' | Boyut/biçim düzenlendi.','changes':'Fotoğraf bütünlüğü korundu, yalnızca boyut/biçim.'}
 photos[key]=rights[key]
headline=[]
for i,(title,txt,media,cards) in enumerate(part['rows'],1):
 sex='f' if i%2 else 'm'
 k=f'card-{index}-{i}'
 card(k,title,cards.split('|'))
 headline.append({'name':f'{i:02d}-{sex}','display':title.upper(),'narration':txt,'media':media if media in rights else k})
used={r['media'] for r in headline}
rights={k:v for k,v in rights.items() if k in used}
dump(local/'dialogue.json',{'headlines':headline})
dump(local/'programme.json',{'title':'KULÜBÜN OKULU','slot':f'{index}. BÖLÜM • FUTBOL EĞİTİMİ','names':{'f':'DERYA AKIN','m':'KEREM YALÇIN'},'pitch':{'f':0.91,'m':0.64},'identity':'Fully fictional AI-generated sports educators','output':'academy.mp4'})
dump(local/'media-rights.json',rights)
dump(local/'rights.json',{'programme':part['title'],'date':'2026-12-31','kind':'Özgün futbol eğitimi; gerçek maç verisi olmayan kurgusal örnekler; resmi yarışma kuralı yerine geçmez.','originalScript':f'{len(headline)} özgün Türkçe konuşma; {sum(len(r["narration"].split()) for r in headline)} sözcük.','audio':'EMA Lightning Apache-2.0 ve Rhubarb MIT; müzik yok; iki kurgusal AI sunucu.','visuals':'Açık lisanslı gerçek tarihli futbol arşiv fotoğrafları ve özgün eğitim kartları.','sources':[{'url':u,'use':'Genel pedagojik/operasyonel ilkeler; özgün Türkçe anlatım.'} for u in sources],'assets':rights})
out=Path('part-photos');out.mkdir(exist_ok=True)
for k,r in rights.items():
 if r['license'].startswith('CC'):shutil.copyfile(local/r['path'],out/(k+'.jpg'))
assert len(photos)>=1,photos
print('ACADEMY_READY',index,len(headline),len(photos),'licensed stills',flush=True)
