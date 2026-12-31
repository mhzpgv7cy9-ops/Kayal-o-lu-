import hashlib,json,pathlib,re,html,urllib.parse,urllib.request,time,sys,subprocess
from PIL import Image,ImageOps,ImageDraw,ImageFont
P=pathlib.Path(__file__).resolve().parent
M=P/'media'; M.mkdir(exist_ok=True)
A=json.loads((P/'assets.json').read_text())
UA='KayaliCast 19.00 original documentary newsroom/1.0 (licensed media research; https://github.com/mhzpgv7cy9-ops/Kayal-o-lu-)'
def fetch(url,attempts=4):
 req=urllib.request.Request(url,headers={'User-Agent':UA})
 for n in range(attempts):
  try:
   with urllib.request.urlopen(req,timeout=90) as r:return r.read()
  except Exception as e:
   if n+1==attempts:raise
   hdr=getattr(e,'headers',{})
   t=hdr.get('Retry-After','') if hdr is not None else ''
   wait=min(180,int(t) if t.isdigit() else 12*(n+1))
   print('retry',str(e)[:140],wait,flush=True);time.sleep(wait)
def strip(s):return html.unescape(re.sub('<[^>]+>','',s or '')).strip()
def getmeta(rows):
 result={}
 for i in range(0,len(rows),20):
  u='https://commons.wikimedia.org/w/api.php?'+urllib.parse.urlencode({'action':'query','format':'json','titles':'|'.join('File:'+r['name'] for r in rows[i:i+20]),'prop':'imageinfo','iiprop':'url|extmetadata|size|mime|sha1'})
  data=json.loads(fetch(u))
  if 'query' not in data:raise RuntimeError(data)
  result.update({p['title']:p for p in data['query']['pages'].values()})
  time.sleep(.7)
 return result
def media(row,meta):
 info=meta['File:'+row['name']]['imageinfo'][0];m=info['extmetadata']
 keys=['ImageDescription','DateTimeOriginal','Artist','Credit','LicenseShortName','LicenseUrl','UsageTerms','Restrictions','Copyrighted','AttributionRequired']
 rights={k:strip(m.get(k,{}).get('value','')) for k in keys}
 if rights['LicenseShortName'] not in row['allowed']:raise ValueError(('license not accepted',rights['LicenseShortName'],row['allowed']))
 if rights['Restrictions']:raise ValueError(('rights limitation',rights['Restrictions']))
 if not rights['Artist']:rights['Artist']='Belirtilmemiş'
 src=info['url'].split('?')[0];out=M/(row['id']+'.'+row['name'].rsplit('.',1)[-1].lower())
 if not out.exists():
  b=fetch(src);assert len(b)==info['size'],(len(b),info['size'])
  check=hashlib.sha1(b).hexdigest();assert check==info['sha1'] or int(check,16)==int(info['sha1'],36)
  out.write_bytes(b)
 h=hashlib.sha256(out.read_bytes()).hexdigest()
 if out.suffix=='.webm':
  assert rights['LicenseShortName'] in ('CC BY 3.0','CC BY 4.0','CC0','Public domain')
  dur=float(json.loads(subprocess.check_output(['ffprobe','-v','error','-show_format','-of','json',str(out)]))['format']['duration'])
  subprocess.run(['ffmpeg','-v','error','-xerror','-i',str(out),'-map','0:v','-f','null','-'],check=True)
  typ='video'
 else:
  with Image.open(out) as im:im.verify()
  typ='photo';dur=None
 result={**row,**rights,'file':out.name,'download':src,'url':info['descriptionurl'],'license':rights['LicenseShortName'],'credit':rights['Artist'],'licenseUrl':rights['LicenseUrl'],'sha256':h,'originalBytes':out.stat().st_size,'sourceType':typ,'duration':dur,'sourceAudioUsed':False,'sourceAlterations':'Proportional display, unchanged photograph; videos shortened with archive audio removed; source/date label outside image.'}
 print(row['id'],rights['LicenseShortName'],rights['Artist'],out.stat().st_size,flush=True)
 return result
def contacts(rows):
 f=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',14)
 for i in range(0,len(rows),12):
  grid=Image.new('RGB',(1280,720),(16,21,28));d=ImageDraw.Draw(grid)
  for k,r in enumerate(rows[i:i+12]):
   path=M/r['file']
   if r['sourceType']=='video':
    jpg=P/(r['id']+'-contact.jpg')
    subprocess.run(['ffmpeg','-y','-v','error','-ss','2','-i',str(path),'-frames:v','1',str(jpg)],check=True);path=jpg
   im=ImageOps.contain(ImageOps.exif_transpose(Image.open(path)).convert('RGB'),(316,205))
   x=k%4*320;y=k//4*240;grid.paste(im,(x+(320-im.width)//2,y+(205-im.height)//2))
   d.text((x+8,y+208),r['id']+' | '+r['license'],font=f,fill='white')
  grid.save(P/f'asset-contact-{i//12+1}.jpg',quality=86)
def main():
 selected=set()
 if '--preflight' in sys.argv:selected={r['id'] for r in A}
 else:
  d=json.loads((P/'feed-draft.json').read_text())
  selected={i for s in d['stories'] for i in s.get('assets',[]) if i!='facts'}
 rows=[r for r in A if r['id'] in selected]
 assert len(rows)==len(selected),(len(rows),len(selected))
 meta=getmeta(rows);out=[];bad=[]
 for r in rows:
  try:out.append(media(r,meta))
  except Exception as e:bad.append({'id':r['id'],'name':r['name'],'error':str(e)});print('SKIP',r['id'],e,flush=True)
  time.sleep(.7)
 lock={'selected':len(rows),'verified':out,'unavailable':bad}
 (P/'asset-lock.json').write_text(json.dumps(lock,ensure_ascii=False,indent=2))
 if '--preflight' in sys.argv:
  contacts(out);assert len(out)>=22,len(out)
 else:
  # Every story must retain at least one independently verified, directly
  # related real picture or moving clip. No generic substitution.
  have={r['id'] for r in out}
  for story in d['stories']:
   if story.get('assets'):
    story['assets']=[a for a in story['assets'] if a=='facts' or a in have]
    assert any(x in have for x in story['assets']),story['id']
  d['photos']={x['id']:x for x in out}
  (P/'feed-verified.json').write_text(json.dumps(d,ensure_ascii=False,indent=2))
if __name__=='__main__':main()
