import json, pathlib, urllib.request, urllib.parse, urllib.error, re, html, time, hashlib, concurrent.futures, subprocess, os
from PIL import Image,ImageOps
P=pathlib.Path(__file__).resolve().parent;os.chdir(P);A=P/'assets';A.mkdir(exist_ok=True)
chapters=json.loads((P/'chapters.json').read_text())
UA='KayaliCast educational football culture documentary; respectful low-rate Wikimedia Commons retrieval'
def get(url,binary=False):
 for k in range(3):
  try:
   req=urllib.request.Request(url,headers={'User-Agent':UA})
   with urllib.request.urlopen(req,timeout=75) as f:
    assert f.status==200;data=f.read()
   time.sleep(1.1)
   return data if binary else json.loads(data)
  except urllib.error.HTTPError as e:
   print('HTTP',e.code,url[:150],flush=True)
   if e.code==429:
    wait=e.headers.get('Retry-After','60')
    try:delay=max(60,min(300,int(wait)))
    except:delay=120
    # Honor Wikimedia's published throttle; no alternate host, credentials or URL on 429.
    if k==2:raise
    time.sleep(delay)
   elif e.code==404:raise
   else:time.sleep(8)
  except Exception as e:
   print('retry',k+1,url[:140],str(e),flush=True);time.sleep(8)
 raise RuntimeError('source unavailable')
def clean(x):return ' '.join(html.unescape(re.sub('<[^>]+>',' ',str(x or ''))).split())
metadata={}
# Batch public metadata calls, using a standard cached Wikimedia thumb width, not original-size downloads.
allnames=[a for c in chapters if c['no']==2 for a in c['assets']]
for i in range(0,len(allnames),16):
 names=allnames[i:i+16]
 q={'action':'query','format':'json','prop':'imageinfo','iiprop':'url|extmetadata|size|sha1|mime','iiurlwidth':960,'titles':'|'.join('File:'+x for x in names)}
 url='https://commons.wikimedia.org/w/api.php?'+urllib.parse.urlencode(q)
 j=get(url)
 for x in j.get('query',{}).get('pages',{}).values():metadata[x['title'].replace('_',' ')]=(x,url)
 for x in j.get('query',{}).get('redirects',[]):
  if x['to'] in metadata:metadata[x['from']]=metadata[x['to']]
def src(task):
 no,i,name=task
 try:
  page,url=metadata[('File:'+name).replace('_',' ')];ii=page['imageinfo'][0];meta=ii['extmetadata']
  val=lambda k:meta.get(k,{}).get('value')
  license=val('LicenseShortName');lu=val('LicenseUrl')
  if license not in ('CC0','CC BY 2.0','CC BY 3.0','CC BY 4.0','CC BY 2.0 DE','Public domain'):raise ValueError('license not allowed: '+str(license))
  if 'CC BY' in license and not ('creativecommons.org/licenses/by/' in str(lu)):raise ValueError('missing license URL')
  artist=clean(val('Artist')) or 'Bilinmeyen fotoğrafçı'
  # Explicit CC BY creator always required; no candidate that lacks credit.
  if 'CC BY' in license and artist=='Bilinmeyen fotoğrafçı':raise ValueError('artist unavailable')
  desc=clean(val('ImageDescription'));title=page['title'][5:]
  if 'CC BY' in license and len(title+artist)>200:raise ValueError('credit too long for legible screen')
  if license=='Public domain' and str(val('Copyrighted')).lower() not in ('false','none',''):raise ValueError('PD record copyright metadata conflicts')
  video=ii['mime'].startswith('video/')
  if video and license!='CC0':raise ValueError('only explicit CC0 original motion clips; no third-party original audio')
  if video:download=ii['url'];suffix='.webm';duration=float(ii.get('duration') or 0)
  else:
   if not ii['mime'].startswith('image/') or ii.get('width',0)<500:raise ValueError('not usable image')
   download=(ii.get('thumburl') or ii['url']);suffix='.jpg';duration=0
  download=download.split('?utm_source=')[0]
  b=get(download,True)
  rawsha=hashlib.sha256(b).hexdigest();assert len(b)>1000
  base=f'{no:02}-{i:02}';path=A/(base+suffix)
  if video:
   path.write_bytes(b)
   pr=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_format','-show_streams','-of','json',str(path)]));duration=float(pr['format']['duration']);assert duration>1
   # Confirm first video stream decode, retain exact source hash; no source audio ever mapped.
   subprocess.run(['ffmpeg','-nostdin','-v','error','-xerror','-i',str(path),'-map','0:v:0','-an','-f','null','-'],check=True)
  else:
   import io
   im=ImageOps.exif_transpose(Image.open(io.BytesIO(b))).convert('RGB');im.thumbnail((1600,1600),Image.Resampling.LANCZOS);assert min(im.size)>200;im.save(path,quality=94)
  rec={'chapter':no,'id':base,'name':title,'commonsPage':ii['descriptionurl'],'pageId':page['pageid'],'shortCreditUrl':'https://commons.wikimedia.org/?curid='+str(page['pageid']),'creator':artist,'license':license,'licenseUrl':lu or ('https://creativecommons.org/publicdomain/mark/1.0/' if license=='Public domain' else 'https://creativecommons.org/publicdomain/zero/1.0/'),'description':desc,'copyrightMetadata':val('Copyrighted'),'usageTerms':clean(val('UsageTerms')),'apiUrl':url,'downloadUrl':download,'originalUrl':ii['url'],'originalMediaWikiSha1':ii.get('sha1'),'captureDateUtc':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()),'downloadSHA256':rawsha,'downloadBytes':len(b),'localFile':str(path.relative_to(P)),'localSHA256':hashlib.sha256(path.read_bytes()).hexdigest(),'kind':'video' if video else 'photo','durationSeconds':duration,'adaptation':'Muted source video, resizing and composition; no source audio. Original Turkish narration.' if video else 'Resized, fitted to 16:9 without distortion, source-derived background and pan/zoom; original Turkish narration.'}
  print('VERIFIED',base,license,title,flush=True);return rec
 except Exception as e:print('SKIP',no,i,name,str(e),flush=True);return {'chapter':no,'id':f'{no:02}-{i:02}','name':name,'excluded':str(e)}
jobs=[(c['no'],i+1,a) for c in chapters if c['no']==2 for i,a in enumerate(c['assets'])]
rows=[src(job) for job in jobs]
rights={'title':'Tribün ve Spor Kültürü — 1 Ocak 2027','editorial':'Original evergreen Turkish educational commentary, independent archive examples, no invented current event. No original source sound, no music. No endorsement. Only verified CC0/CC BY/public-domain candidates accepted; all detected unsupported licenses and failed downloads excluded.','assets':rows,'editorialReferences':['https://www.theifab.com/laws/latest/the-referee/','https://www.theifab.com/laws/latest/the-other-match-officials/','https://publications.fifa.com/en/football-stadiums-guidelines/general-process-guidelines/design/accessibility/','https://publications.fifa.com/en/football-stadiums-guidelines/technical-guideline/stadium-guidelines/technical-systems-and-services/'],'voice':'Original Turkish narration, EMA Lightning offline Apache-2.0 model, no source audio/music.'}
(P/'sources.json').write_text(json.dumps(rights,ensure_ascii=False,indent=2))
for c in chapters:
 if c['no']!=2:continue
 selected=[a for a in rows if a['chapter']==c['no'] and not a.get('excluded')]
 print('CHAPTER',c['no'],len(selected),'sources',sum(a['kind']=='video' for a in selected),'videos')
 if sum(a['kind']=='photo' for a in selected)<5:print('INSUFFICIENT',c['no'],flush=True)

for c in chapters:
 if c['no']!=2:continue
 rows2=[a for a in rows if a['chapter']==c['no'] and not a.get('excluded')]
 from PIL import ImageDraw,ImageFont
 contact=Image.new('RGB',(1200,max(1,(len(rows2)+3)//4)*195),(14,20,28));dr=ImageDraw.Draw(contact)
 for j,a in enumerate(rows2):
  file=P/a['localFile']
  if a['kind']=='video':
   thumb=A/(a['id']+'-thumbnail.jpg')
   subprocess.run(['ffmpeg','-nostdin','-v','error','-y','-ss','0.2','-i',str(file),'-frames:v','1',str(thumb)],check=True)
   file=thumb
  im=Image.open(file).convert('RGB');im.thumbnail((296,166));x=(j%4)*300;y=(j//4)*195
  contact.paste(im,(x+(300-im.width)//2,y+(166-im.height)//2))
  dr.text((x+3,y+170),a['id']+' '+a['license']+' '+a['kind'],font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',12),fill='white')
 contact.save(P/f'source-contact-{c["no"]:02}.jpg',quality=85)
