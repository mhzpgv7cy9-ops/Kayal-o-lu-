from pathlib import Path
import json, hashlib, shutil, urllib.request, urllib.parse, io, time
from PIL import Image, ImageDraw, ImageFont
P=Path('local'); M=P/'media'; M.mkdir(exist_ok=True)
D=json.loads(Path('editorial.json').read_text()); sources=D['sources']; rows=D['rows']; cards=D['cards']
rights={}
def sha(path): return hashlib.sha256(path.read_bytes()).hexdigest()
def savejson(path,obj): path.write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n')
def F(n,bold=True): return ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans'+('-Bold' if bold else '')+'.ttf', n)
def fit(d,s,maxwidth,sz=43,bold=True):
    while sz>17 and d.textlength(s,font=F(sz,bold))>maxwidth: sz-=1
    return F(sz,bold)
def card(key,card):
    title,subtitle,items=card
    im=Image.new('RGB',(1100,600),'#0b1724'); d=ImageDraw.Draw(im)
    for y in range(600):
        t=y/600; d.line((0,y,1100,y),fill=(int(10+10*t),int(25+12*t),int(43+15*t)))
    d.rectangle((0,0,1100,10),fill='#e9b648')
    d.text((35,30),'KAYALI  /  SPOR MASASI',font=F(23),fill='#e9b648')
    d.text((35,78),title,font=fit(d,title,1030,48),fill='#ffffff')
    d.text((35,146),subtitle,font=fit(d,subtitle,1030,26),fill='#bdd0e6')
    for i,(lab,val) in enumerate(items):
        y=210+i*116
        d.rounded_rectangle((35,y,1065,y+98),radius=10,fill='#182e47')
        d.rectangle((35,y+12,42,y+86),fill='#e9b648')
        if lab:
            d.text((62,y+12),lab,font=fit(d,lab,980,22),fill='#eed29a')
            d.text((62,y+44),val,font=fit(d,val,960,35),fill='white')
        else:
            d.text((62,y+27),val,font=fit(d,val,960,35),fill='white')
    p=M/(key+'.jpg'); im.save(p,quality=93)
    urls=list(dict.fromkeys(sources[s] for r in rows if r[3]==key for s in r[4]))
    if not urls: urls=[sources['tff']]
    rights[key]={'path':'media/'+p.name,'label':'31 Aralık 2026','author':'Kayalıoğluspor TV','license':'Özgün bilgi grafiği','note':'Doğrulanmış bilgiler; özgün tasarım.','source':urls[0],'sources':urls,'sha256':sha(p)}
for k,c in cards.items(): card(k,c)
meta=json.loads(Path('assets/photo-metadata.json').read_text())
for key,m in meta.items():
    p0=Path('assets')/(key+'.jpg'); assert sha(p0)==m['sha256']
    k='ccstadium' if key=='cc-stadium' else key
    p=M/(k+'.jpg'); shutil.copyfile(p0,p)
    rights[k]={**m,'path':'media/'+p.name,'note':'Arşiv fotoğrafı | '+m['licenseUrl'].replace('https://','')+' | Boyut/biçim düzenlendi.'}
photos=[
 ('adana','New Adana Stadium I.png','Seyhan668','CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/','Yeni Adana Stadyumu • 16.10.2021','cup'),
 ('goztepe','Göztepe Stadyumu.jpg','Estin Giç Giç','CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/','Gürsel Aksel Stadyumu • 03.04.2020','cup'),
 ('ronaldo','Cristiano Ronaldo with Al Nassr, 19 September 2023 - 02.jpg','Meghdad Madadi / Tasnim News Agency','CC BY 4.0','https://creativecommons.org/licenses/by/4.0/','Cristiano Ronaldo • 19.09.2023','roncard')
]
fallback={}
for key,file,author,license,url,label,fb in photos:
    fname=file.replace(' ','_'); h=hashlib.md5(fname.encode()).hexdigest()
    download='https://upload.wikimedia.org/wikipedia/commons/'+h[0]+'/'+h[:2]+'/'+urllib.parse.quote(fname)
    source='https://commons.wikimedia.org/wiki/File:'+urllib.parse.quote(fname)
    try:
        for attempt in range(3):
            try:
                req=urllib.request.Request(download,headers={'User-Agent':'Kayaliogluspor TV archival media attribution (https://github.com/mhzpgv7cy9-ops/Kayal-o-lu-)'})
                with urllib.request.urlopen(req,timeout=25) as r: dat=r.read()
                break
            except Exception:
                if attempt==2: raise
                time.sleep(3)
        im=Image.open(io.BytesIO(dat)).convert('RGB'); im.thumbnail((1100,600))
        p=M/(key+'.jpg'); im.save(p,quality=94)
        rights[key]={'path':'media/'+p.name,'label':label,'author':author,'license':license,'licenseUrl':url,'note':'Arşiv fotoğrafı | '+url.replace('https://','')+' | Boyut/biçim düzenlendi.','source':source,'downloadUrl':download,'sha256Original':hashlib.sha256(dat).hexdigest(),'sha256':sha(p),'changes':'Boyut ve dosya biçimi düzenlendi; tam görüntü korundu.'}
    except Exception as e:
        print('PHOTO_FALLBACK', key, e); fallback[key]=fb
headline=[]
for i,r in enumerate(rows,1):
    sex,display,narration,media,sids=r
    media=fallback.get(media,media)
    assert media in rights,media
    headline.append({'name':f'{i:02d}-{sex}','display':display,'narration':narration,'media':media,'sources':[sources[k] for k in sids]})
savejson(P/'dialogue.json',{'headlines':headline})
savejson(P/'programme.json',{'title':'ARA HABER','slot':'16.00 • SPOR MASASI','names':{'f':'DERYA AKIN','m':'KEREM YALÇIN'},'pitch':{'f':0.91,'m':0.64},'identity':'Fully fictional AI-generated sports journalists','output':'ara16-spor-20261231.mp4'})
used={r['media'] for r in headline}; rights={k:v for k,v in rights.items() if k in used}
savejson(P/'media-rights.json',rights)
savejson(P/'rights.json',{'programme':'Ara Haber | Spor Masası — 31 Aralık 2026','date':'2026-12-31','intendedSlot':'16.00 TSİ','asOf':'2026-12-31 14.15 TSİ','kind':'Özgün kurgusal yapay zekâ sunucuları Derya Akın ve Kerem Yalçın','originalScript':f'{len(headline)} özgün konuşma; {sum(len(r["narration"].split()) for r in headline)} kelime','visuals':'Lisansı açık tarihli arşiv fotoğrafları, veri kartları, onaylı kurgusal sunucu stüdyosu ve Kayalıoğluspor TV logosu. Görüntüler bugünün maç görüntüsü gibi sunulmaz.','audio':'EMA Lightning Apache-2.0; Rhubarb MIT; özgün Türkçe anlatım, müzik yok.','sources':[{'url':u,'use':'Yalnızca doğrulanmış olgular, özgün Türkçe anlatım ve veri kartları'} for u in sources.values()],'rightsPolicy':'Açık lisanslı fotoğraf atıfları görselde; aynı lisanslı fotoğraf dosyaları ayrıca sunulur. Üçüncü taraf müzik veya maç yayını yok.','assets':rights})
shutil.copyfile('script-tr.md',P/'script-tr.md')
out=Path('photos'); out.mkdir(exist_ok=True)
for k,r in rights.items():
    if r['license'].startswith('CC'):
        shutil.copyfile(P/r['path'],out/(k+'.jpg'))
print('EDITORIAL_READY',len(headline),'turns',len(list(out.glob('*.jpg'))),'licensed photos')
