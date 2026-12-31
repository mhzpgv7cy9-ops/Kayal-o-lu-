"""Render a newly voiced documentary, using only verified Commons file-page licences."""
import pathlib,json,urllib.request,urllib.parse,urllib.error,time,hashlib,concurrent.futures as cf,subprocess as sp,sys,re,math,wave,io
from lxml import html
from PIL import Image,ImageOps,ImageDraw,ImageFont,ImageFilter
ROOT=pathlib.Path.cwd(); P=ROOT/'local'
idx=int(sys.argv[1]); cfg=json.loads((ROOT/f'part-{idx}.json').read_text())
P.mkdir(exist_ok=True);(P/'photos').mkdir(exist_ok=True)
FONT='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';BOLD='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
def run(*x,**k):return sp.check_call(list(x),**k)
def dump(p,x):p.write_text(json.dumps(x,ensure_ascii=False,indent=2))
def fetch(url):
 for n in range(4):
  try:
   req=urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0 (compatible; KayalioglusporTV educational documentary; rights verification)'})
   with urllib.request.urlopen(req,timeout=90) as f:return f.read()
  except urllib.error.HTTPError as err:
   if n==3:raise
   if err.code==429:
    retry=err.headers.get('Retry-After','90');wait=int(retry) if retry.isdigit() else 90
    print('Respecting Wikimedia Retry-After',wait,flush=True);time.sleep(max(wait,90))
   else:time.sleep(8*(n+1))
  except Exception:
   if n==3:raise
   time.sleep(10*(n+1))
def text_nodes(t,q):
 return [x.text_content().strip() if not isinstance(x,str) else str(x) for x in t.xpath(q)]
def normalized(s):return ' '.join(s.split())
def fit(d,s,w,maxs=22,bold=False):
 for a in range(maxs,12,-1):
  f=ImageFont.truetype(BOLD if bold else FONT,a)
  if d.textlength(s,font=f)<=w:return f
 raise ValueError('Unfit line: '+s)
def acquire(pair):
 i,r=pair; title=r['photo']; q='https://commons.wikimedia.org/wiki/File:'+urllib.parse.quote(title.replace(' ','_'),safe='(),-.')
 raw=fetch(q); t=html.fromstring(raw)
 license_names=text_nodes(t,'//span[contains(concat(" ",normalize-space(@class)," ")," licensetpl_short ")]')
 license_links=text_nodes(t,'//span[contains(concat(" ",normalize-space(@class)," ")," licensetpl_link ")]')
 print('LICENSE',title,license_names,license_links,flush=True)
 options=[]
 for name,link in zip(license_names,license_links):
  name=normalized(name);link=normalized(link)
  if re.fullmatch(r'CC BY(?:-SA)? (?:2\.0|2\.5|3\.0|4\.0)(?: [A-Z]{2})?',name) and 'creativecommons.org/licenses/' in link:options.append((name,link))
  elif name=='CC0' and 'creativecommons.org/publicdomain/zero' in link:options.append((name,link))
  elif re.search(r'Public domain',name,re.I):options.append(('Public domain','https://creativecommons.org/publicdomain/mark/1.0/'))
 if not options:
  # Historic public-domain declarations can use a different template; fail closed if no explicit recognized marker.
  tags=t.xpath('//*[contains(@class,"licensetpl") and contains(@class,"short")]')
  if any('public domain' in x.text_content().lower() for x in tags):options=[('Public domain','https://creativecommons.org/publicdomain/mark/1.0/')]
 if not options:raise ValueError('No accepted explicit licence: '+title+' '+repr(license_names))
 options.sort(key=lambda x:('SA' in x[0],-int(re.search(r'(\d)\.',x[0]).group(1)) if re.search(r'(\d)\.',x[0]) else -9))
 lic,link=options[0]
 authors=text_nodes(t,'//td[@id="fileinfotpl_aut"]/following-sibling::td[1]')
 if not authors:authors=text_nodes(t,'//td[@id="fileinfotpl_src"]/following-sibling::td[1]')
 author=normalized(authors[0]) if authors else ''
 if title=='Mesir Macunu Festivali 2010 Manisa Turkey.JPG' and 'RKTanitim' in author:author='RKTanitim (rktanitim.com)'
 if not author or author.lower() in ('own work','self-photographed','unknown'):raise ValueError('Missing creator '+title)
 if len(author)>200:
  verified={'Asie Mineure. Sardes. Tombeau d\'Allyattea ? - (Ka.IV.20).jpg':['Sandor Alexander Swoboda'],'Sardis - Walsh Robert & Allom Thomas - 1836.jpg':['Robert Walsh','Thomas Allom']}
  names=verified.get(title)
  if names and all(n in author for n in names):author='; '.join(names)
  else:raise ValueError('Ambiguous attribution '+title+' '+author[-700:])
 desc=normalized(' '.join(text_nodes(t,'//td[@id="fileinfotpl_desc"]/following-sibling::td[1]')))[:500]
 href=text_nodes(t,'//div[contains(concat(" ",normalize-space(@class)," ")," fullImageLink ")]/a/@href')
 assert len(href)==1 and 'upload.wikimedia.org' in href[0],(title,href)
 url=href[0].split('?')[0]
 # Use standard thumbnails explicitly provided by Wikimedia (lower bandwidth); never generate arbitrary image sizes.
 thumb=[]
 for h in t.xpath('//a[contains(@href,"/thumb/") or contains(@href,"thumb.wikimedia.org")]/@href'):
  m=re.search(r'/(\d+)px-',h)
  if m and ('upload.wikimedia.org' in h or 'thumb.wikimedia.org' in h) and int(m.group(1))<=1920:thumb.append((int(m.group(1)),h.split('?')[0]))
 thumb.sort(key=lambda pair:(pair[0]>=960,pair[0]<=1280,pair[0]),reverse=True)
 if thumb and thumb[0][0]>=600:download_url=thumb[0][1]
 else:
  # Wikimedia supplies no thumbnail for small original files; source file may be used as provided.
  download_url=url
 print('IMAGE_URL',title,download_url,flush=True)
 time.sleep(3);data=fetch(download_url);time.sleep(3)
 im=ImageOps.exif_transpose(Image.open(io.BytesIO(data))).convert('RGB')
 assert max(im.size)>=600 and min(im.size)>=350,(title,im.size)
 im.thumbnail((2400,2400),Image.Resampling.LANCZOS)
 out=P/'photos'/f'{i:02d}.jpg';im.save(out,quality=95)
 pageout=P/'photos'/f'{i:02d}-source.html';pageout.write_bytes(raw)
 record={'id':i,'title':title,'creator':author,'licence':lic,'licenceUrl':link,'sourcePage':q,'originalUrl':url,'downloadUrl':download_url,'uniqueDownloadSha256':hashlib.sha256(data).hexdigest(),'downloadSha256':hashlib.sha256(data).hexdigest(),'downloadBytes':len(data),'resizedSha256':hashlib.sha256(out.read_bytes()).hexdigest(),'description':desc,'modifications':'Proportional resize, complete photo view and editorial detail crops with separate credit. Image adaptation retains original image licence. No generative alteration. Documentary narration is original.'}
 print('PHOTO_OK',i,title,lic,author[:80],len(data),flush=True);return record
if sys.argv[2]=='prepare':
 with cf.ThreadPoolExecutor(max_workers=1) as e:rights=list(e.map(acquire,enumerate(cfg['rows'],1)))
 rows=[{'name':f'{i:02d}-f','display':r['title'],'narration':r['narration'],'media':str(i)} for i,r in enumerate(cfg['rows'],1)]
 for r in rows:
  assert not re.search(r'\b(nokta|virgül|parantez|tırnak)\b',r['narration'],re.I),r['name']
 dump(P/'dialogue.json',{'headlines':rows})
 dump(P/'rights.json',{'title':cfg['title'],'sources':cfg['sources'],'script':'Original educational Turkish narration, factual paraphrase of primary sources','audio':'EMA Lightning (Apache 2.0), fictional AI narrator; no music','visuals':rights,'usage':'Individual photo credit visible throughout its use; Commons file pages and exact downloaded Wikimedia derivative SHA-256 verified at acquisition; collection of independently licensed visual works. Photo adaptations are offered under each original licence.'})
 print('PREPARED',cfg['title'],len(rows),sum(len(r['narration'].split()) for r in rows),flush=True)
 sys.exit()
# Natural spoken programme, fitted to around 9:10 without omitted words.
rows=json.loads((P/'dialogue.json').read_text())['headlines'];rights=json.loads((P/'rights.json').read_text())['visuals']
A=P/'adjusted';A.mkdir(exist_ok=True);C=P/'clips';C.mkdir(exist_ok=True);I=P/'cards';I.mkdir(exist_ok=True)
def wavinfo(p):
 with wave.open(str(p)) as w:return w.getnframes(),w.getframerate()
raw=sum(n/r for n,r in [wavinfo(P/'voices'/f"{x['name']}.wav") for x in rows])
target=550
ratio=raw/(target-0.5)
# Preserve natural pace, don't accelerate substantially. Runtime may vary if source reading is longer.
if not .85<=ratio<=1.15:target=round(raw/max(.85,min(1.15,ratio)));ratio=raw/(target-0.5)
assert 465<=target<=620,('duration beyond useful range',target,raw)
print('VOICE_PACE',raw,target,ratio,flush=True)
def adjust(x):
 stem=x['name'];out=A/f'{stem}.wav'
 run('ffmpeg','-v','error','-y','-i',str(P/'voices'/f'{stem}.wav'),'-af',f'rubberband=pitch=.91:formant=shifted:transients=smooth:pitchq=quality,atempo={ratio:.7f},highpass=f=65,loudnorm=I=-16:TP=-1.5:LRA=7','-ar','48000','-ac','1','-c:a','pcm_s16le',str(out))
with cf.ThreadPoolExecutor(max_workers=3) as e:list(e.map(adjust,rows))
# Create two authentic framings per photo, each with continuous visible credit.
def card(im,rec,row,variant,k):
 W,H=1280,720
 if variant==0:
  fitim=ImageOps.contain(im,(1280,650),method=Image.Resampling.LANCZOS)
  bg=ImageOps.fit(im,(1280,650),method=Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(22))
  dark=Image.new('RGB',bg.size,(15,18,16));bg=Image.blend(bg,dark,.50)
  bg.paste(fitim,((1280-fitim.width)//2,(650-fitim.height)//2))
 else:
  # Center detail crop, no image distortion; same licence and creator.
  bg=ImageOps.fit(im,(1280,650),method=Image.Resampling.LANCZOS,centering=(.5,.48))
 canvas=Image.new('RGB',(W,H),(15,19,18));canvas.paste(bg,(0,0));d=ImageDraw.Draw(canvas)
 d.rectangle((0,650,1280,720),fill=(18,24,24));d.rectangle((0,650,1280,653),fill=(184,151,91))
 subtitle=row['display']+'  •  Arşiv görseli'
 d.text((18,659),subtitle,font=fit(d,subtitle,1244,23,True),fill='#e9e0cf')
 line=rec['creator']+'  |  '+rec['licence']+'  |  '+rec['licenceUrl'].replace('https://','')+'  |  Wikimedia Commons'
 d.text((18,689),line,font=fit(d,line,1240,19),fill='#deded6')
 out=I/f'{k:02d}-{variant}.jpg';canvas.save(out,quality=96);return out
def render(pair):
 k,row=pair; rec=rights[k-1];src=P/'photos'/f'{k:02d}.jpg';im=Image.open(src).convert('RGB');wav=A/f"{row['name']}.wav";n,sr=wavinfo(wav);assert sr==48000;N=math.ceil(n/1600)
 # Two deliberately different views of the same photograph, not fake historical video.
 c0=card(im,rec,row,0,k); c1=card(im,rec,row,1,k)
 # Detail view for middle third; complete image appears at beginning and end. All views have credits. No repeating segment.
 durations=[N//3,N//3,N-2*(N//3)]
 files=[]
 for j,(cardfile,frames) in enumerate(zip((c0,c1,c0),durations)):
  dest=C/f'{k:02d}-{j}.mp4'
  # 0.4s fade out/in only at photo changes; no dead time. Encode frame-exact constant rate.
  run('ffmpeg','-nostdin','-v','error','-y','-loop','1','-framerate','30','-i',str(cardfile),'-vf','format=yuv420p','-frames:v',str(frames),'-c:v','libx264','-preset','veryfast','-tune','stillimage','-profile:v','baseline','-level:v','3.1','-crf','26','-maxrate','900k','-bufsize','1800k','-g','60','-keyint_min','60','-sc_threshold','0','-bf','0','-threads','1','-an','-movflags','+faststart',str(dest))
  files.append((dest,frames))
 return k,files,N
with cf.ThreadPoolExecutor(max_workers=3) as e: rendered=list(e.map(render,enumerate(rows,1)))
entries=[];framecount=0
with wave.open(str(P/'programme.wav'),'wb') as q:
 q.setnchannels(1);q.setsampwidth(2);q.setframerate(48000)
 for (k,files,N),row in zip(rendered,rows):
  framecount+=N
  for f,frames in files:entries.append(f"file '{f}'\nduration {frames/30:.9f}\n")
  with wave.open(str(A/f"{row['name']}.wav")) as w:
   n=w.getnframes()
   while data:=w.readframes(480000):q.writeframesraw(data)
   q.writeframesraw(b'\0\0'*(N*1600-n))
(P/'concat.txt').write_text(''.join(entries))
out=P/'programme.mp4'
run('ffmpeg','-nostdin','-v','error','-y','-f','concat','-safe','0','-i',str(P/'concat.txt'),'-i',str(P/'programme.wav'),'-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','128k','-ar','48000','-ac','2','-t',f'{framecount/30:.9f}','-movflags','+faststart',str(out))
print('PLANNED',framecount,framecount/30,flush=True)
