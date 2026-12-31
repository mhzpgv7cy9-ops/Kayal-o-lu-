import urllib.parse,urllib.request,json,pathlib,html,re,time,hashlib,os,sys
P=pathlib.Path(__file__).resolve().parent
A=P/'assets';A.mkdir(exist_ok=True)
rows=json.loads((P/'assets.json').read_text())
feed=json.loads((P/'feed.json').read_text())
UA='KayaliCast documentary project/1.0 (original sports cultural documentary; public domain and CC0 media research; https://github.com/mhzpgv7cy9-ops/Kayal-o-lu-)'
def get(url,maxwait=180,attempts=4):
 req=urllib.request.Request(url, headers={'User-Agent':UA})
 for n in range(attempts):
  try:
   with urllib.request.urlopen(req,timeout=90) as r:return r.read()
  except Exception as e:
   if n+1==attempts:raise
   hdr=getattr(e,'headers',{})
   t=hdr.get('Retry-After','') if hdr is not None else ''
   delay=min(maxwait,int(t) if t.isdigit() else 12*(n+1))
   print('wait',delay,str(e)[:200],flush=True);time.sleep(delay)
def strip(x):return html.unescape(re.sub('<[^>]+>','',x or '')).strip()
url='https://commons.wikimedia.org/w/api.php?'+urllib.parse.urlencode({'action':'query','format':'json','titles':'|'.join('File:'+r['file'] for r in rows),'prop':'imageinfo','iiprop':'url|extmetadata|size|mime|sha1'})
pages=list(json.loads(get(url))['query']['pages'].values())
lookup={p['title']:p for p in pages}
def valid(p,expected):
 inf=p["imageinfo"][0];m=inf["extmetadata"]
 lic=strip(m.get('LicenseShortName',{}).get('value',''))
 if lic!=expected:raise ValueError(('unexpected license',lic,expected))
 if strip(m.get('Restrictions',{}).get('value','')):raise ValueError(('unexpected restrictions',m.get('Restrictions')))
 return inf,m
rights=[];failed=[]
for row in rows:
 i=row['id'];n=row["file"];dst=A/f'{i:02d}.{n.rsplit(".",1)[-1].lower()}'
 try:
  page=lookup['File:'+n];inf,m=valid(page,row['expectedLicense'])
  keys=['ImageDescription','DateTimeOriginal','Artist','Credit','LicenseShortName','LicenseUrl','UsageTerms','Restrictions','Copyrighted','AttributionRequired']
  out={k:strip(m.get(k,{}).get('value','')) for k in keys}
  out.update(row);out.update({'url':inf['url'].split('?')[0],'page':inf['descriptionurl'],'width':inf['width'],'height':inf['height'],'mime':inf['mime'],'size':inf['size'],'commons_sha1':inf['sha1'],'license_verified':True})
  if not dst.exists():
   data=get(out['url'])
   assert len(data)==int(out['size']),(len(data),out['size'])
   actual=hashlib.sha1(data).hexdigest()
   expected=inf['sha1']
   # MediaWiki SHA1 is base36, API versions can return plain hex.
   assert actual==expected or int(actual,16)==int(expected,36),(actual,expected)
   dst.write_bytes(data)
  out['sha256']=hashlib.sha256(dst.read_bytes()).hexdigest()
  out['localFile']=dst.name;out['source_audio_used']=False
  rights.append(out);print(i,n,out['LicenseShortName'],out['size'],flush=True)
 except Exception as e:
  failed.append(i);print('unavailable',i,n,e,flush=True)
 time.sleep(.65)
available={r['id'] for r in rights}
required=set(range(1,19))|{22,23,26,27,28,29,30,33}
# The source and rights identities of every photograph are verified on the file
# description API. Any unavailable optional asset is excluded, never substituted
# with another event under its label. Adapt the original narration if necessary.
assert len(available&set(range(1,19)))>=15 and len(available&set(range(20,27)))>=3 and len(available&set(range(27,34)))>=4,available
fallback={
 19:(15,16),
 20:(17,23),21:(16,23),24:(22,23),25:(27,29),31:(33,30),32:(29,30)
}
if any(i not in available for i in (1,2,3,5,6,7,8,9,10,11,12,13,14,15,16,17,18,22,23,26,27,28,29,30,33)):
 # This core evidence is key to the story. Fail rather than falsely represent
 # historical locations. No active playout change in case of failure.
 missing=[i for i in (1,2,3,5,6,7,8,9,10,11,12,13,14,15,16,17,18,22,23,26,27,28,29,30,33) if i not in available]
 raise RuntimeError(('missing essential source files',missing))
by={h['name']:h for h in feed['headlines']}
def edit(name,old,new):
 h=by[name];assert old in h['narration'],(name,old)
 h['narration']=h['narration'].replace(old,new)
if 19 not in available:
 edit('12-kuplar','Ekrandaki Fransa takımına ait fotoğraf da Montevideo\'da Şili ile oynanan bin dokuz yüz otuz yılının bir karşılaşmasından.','Montevideo\'da, ilk Dünya Kupası sırasında Fransa da Şili ile karşı karşıya gelmişti.')
if 20 not in available:
 edit('14-deplasman','Hollanda Ulusal Arşivinde korunan bin dokuz yüz altmış üç tarihli kare, Totınham ile Atletiko Madrid arasındaki karşılaşmanın İspanyol taraftarlarını gösteriyor.','Bin dokuz yüz altmış üç yılında Totınham ile Atletiko Madrid Avrupa Kupa Galipleri Kupası finalinde karşı karşıya geldi.')
if 21 not in available:
 edit('14-deplasman','Bin dokuz yüz seksen sekiz yılında Avrupa Şampiyonası\'nda İngiltere ile Hollanda karşı karşıya geldiğinde çekilen ikinci fotoğraf da seyircileri tribünde yakalıyor.','Bin dokuz yüz seksen sekiz yılında da Avrupa Şampiyonası karşılaşmaları farklı ülkelerin taraftarlarını bir araya getirdi.')
if 25 not in available:
 edit('14-deplasman','Çok daha yakın bir tarihte, Uganda milli takımı taraftarlarının Namboole\'ye doğru yolculuk ederken çekilmiş renkli fotoğrafı var.','Uganda\'daki yerel taraftar görüntüleri de futbola farklı bir coğrafyadan bakmamıza imkân veriyor.')
if 20 not in available or 21 not in available:
 edit('16-belge','ve Hollanda Ulusal Arşivinden alınan iki tribün fotoğrafı','ve farklı yıllardan gelen tribün fotoğrafları')
if 24 not in available:
 edit('15-renkler','İki bin on bir yılında İsviçre\'deki Servet ve Lozan maçından, iki bin on sekiz yılında','İki bin on sekiz yılında')
if 32 not in available:
 edit('18-kucuk-saha','ve Wakiso bölgesindeki okul futbolu karşılaşmalarından görüntüler ise','ise')
 edit('20-okul','Uganda\'nın Wakiso bölgesindeki iki bin yirmi altı yılının okullar futbol finallerinden kaydedilen görüntüler, futbolun okul çevresindeki yerini düşünmemiz için güzel bir fırsat.','Futbolun genç kuşaklar ve okul çevresindeki yerini düşünelim. Ekrandaki yerel futbol sahaları da bu sporun farklı ortamlarda yapılabileceğini gösteriyor.')
for h in feed['headlines']:
 ids=[]
 for i in h['assets']:
  if i in available:ids.append(i)
  else:ids.extend([v for v in fallback.get(i,[]) if v in available][:1])
 if not ids:raise RuntimeError(h['name'])
 h['assets']=list(dict.fromkeys(ids))
(P/'feed-final.json').write_text(json.dumps(feed,ensure_ascii=False,indent=2))
(P/'labels.json').write_text(json.dumps({str(r['id']):r['label'] for r in rights},ensure_ascii=False,indent=2))
used={x for h in feed['headlines'] for x in h['assets']}

ledger={'program':'Tribünlerin Hikâyesi: Futbolun Mahalleyle Buluşması','originalTurkishNarration':True,'musicUsed':False,'sourceAudioUsed':False,'sourceMedia':[r for r in rights if r['id'] in used],'unavailable':failed,'facts':[
'https://inside.fifa.com/en/news/london-s-football-history-laws-of-the-game-2902981',
'https://www.efl.com/about-the-efl/history/',
'https://nationalfootballmuseum.com/collections-development-policy/',
'https://www.tff.org/default.aspx?pageID=293',
'https://www.tff.org/default.aspx?pageID=310',
'https://www.fifa.com/en/articles/uruguay-1930-tournament-review',
'https://inside.fifa.com/news/estadio-centenario-an-icon-of-world-football-turns-90',
'https://www.uefa.com/development/grassroots/overview/',
'https://www.uefa.com/news-media/news/02a9-21b695eaf263-aeac6a5ed85e-1000--what-grassroots-football-looks-like-around-europe/'
]}
assert all(r['LicenseShortName'] in ('Public domain','CC0') and r['license_verified'] for r in ledger['sourceMedia'])
(P/'rights.json').write_text(json.dumps(ledger,ensure_ascii=False,indent=2))
(P/'script-tr.md').write_text('\n\n'.join('### '+h['title']+'\n\n'+h['narration'] for h in feed['headlines']))
print('READY',len(ledger['sourceMedia']),'rights-safe assets',flush=True)
