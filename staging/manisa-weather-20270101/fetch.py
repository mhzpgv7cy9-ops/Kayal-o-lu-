import json, pathlib, urllib.request, urllib.parse, hashlib, concurrent.futures, time, datetime, re, html, unicodedata
from zoneinfo import ZoneInfo
P=pathlib.Path('.');TZ=ZoneInfo('Europe/Istanbul');UTC=datetime.timezone.utc
edition=json.loads((P/'edition.json').read_text());slot=edition['slot'];assert slot in ('12:00','16:00','19:00','22:00','preflight')
now=datetime.datetime.now(UTC);local=now.astimezone(TZ)
if slot!='preflight':
 start=datetime.datetime.fromisoformat(edition['notBeforeTSI']);end=datetime.datetime.fromisoformat(edition['notAfterTSI'])
 assert start<=local<=end,('fetch outside authorized fresh time window',local.isoformat(),start.isoformat(),end.isoformat())
D=['Akhisar','Ahmetli','Alaşehir','Demirci','Gölmarmara','Gördes','Kırkağaç','Köprübaşı','Kula','Salihli','Sarıgöl','Saruhanlı','Selendi','Soma','Şehzadeler','Turgutlu','Yunusemre']
BASE='https://servis.mgm.gov.tr/web/'
raw=P/'raw';raw.mkdir(exist_ok=True)
manifest=[]
def get(name,url,parse=True):
 for k in range(3):
  try:
   req=urllib.request.Request(url,headers={'User-Agent':'Kayaliogluspor-TV-Manisa-weather/1.0','Origin':'https://www.mgm.gov.tr','Referer':'https://www.mgm.gov.tr/','Accept':'application/json, text/html;q=.9'})
   with urllib.request.urlopen(req,timeout=30) as f:
    b=f.read();headers=dict(f.headers.items());assert f.status==200
   parsed=json.loads(b) if parse else b.decode('utf-8',errors='replace')
   path=raw/(name+('.json' if parse else '.html'));path.write_bytes(b)
   rec={'key':name,'url':url,'sha256':hashlib.sha256(b).hexdigest(),'bytes':len(b),'responseDate':headers.get('Date'),'lastModified':headers.get('Last-Modified'),'retrievedUTC':datetime.datetime.now(UTC).isoformat(),'file':str(path)}
   return parsed,rec
  except Exception as e:print('retry',name,k+1,str(e),flush=True);time.sleep(2*(k+1))
 return None,{'key':name,'url':url,'error':'unavailable after 3 attempts','retrievedUTC':datetime.datetime.now(UTC).isoformat()}
def fetch_center(item):
 i,d=item;url=BASE+'merkezler?'+urllib.parse.urlencode({'il':'Manisa','ilce':d})
 j,rec=get(f'center-{i:02}',url)
 if not isinstance(j,list):return d,None,rec
 def norm(n):return ''.join(c for c in unicodedata.normalize('NFKD',str(n).lower().replace('ı','i')) if not unicodedata.combining(c))
 exact=[x for x in j if norm(x.get('ilce'))==norm(d) and norm(x.get('il'))=='manisa' and int(x.get('ilPlaka',0))==45]
 exact.sort(key=lambda x:not bool(x.get('gps')))
 return d,(exact[0] if exact else None),rec
with concurrent.futures.ThreadPoolExecutor(max_workers=5) as ex: centers=list(ex.map(fetch_center,enumerate(D,1)))
manifest.extend(x[2] for x in centers)
forecast_ids=sorted(set(int(x[1]['gunlukTahminIstNo']) for x in centers if x[1] and x[1].get('gunlukTahminIstNo')))
obs_ids=sorted(set(int(x[1]['sondurumIstNo']) for x in centers if x[1] and x[1].get('sondurumIstNo')))
def station_job(item):
 kind,id=item;path='tahminler/gunluk' if kind=='forecast' else 'sondurumlar'
 j,rec=get(f'{kind}-{id}',BASE+path+'?istno='+str(id));row=None
 if isinstance(j,list):
  matching=[x for x in j if str(x.get('istNo'))==str(id)]
  if matching:row=matching[0]
 return kind,id,row,rec
with concurrent.futures.ThreadPoolExecutor(max_workers=5) as ex: results=list(ex.map(station_job,[('forecast',i) for i in forecast_ids]+[('observation',i) for i in obs_ids]))
manifest.extend(x[3] for x in results);stations={(x[0],x[1]):x[2] for x in results}
# Secondary official regional page for source cross-check. Its next-five-day table usually excludes current day.
regional,regional_rec=get('regional-mgm-manisa','https://izmir.mgm.gov.tr/tahmin-tum-merkezler.aspx?i=MANISA',parse=False);manifest.append(regional_rec)
regional_rows={}
if regional:
 for tr in re.findall(r'<tr\b[^>]*>.*?</tr>',regional,re.I|re.S):
  cells=re.findall(r'<td\b[^>]*>.*?</td>',tr,re.I|re.S)
  if not cells:continue
  name=' '.join(html.unescape(re.sub('<[^>]+>',' ',cells[0])).split())
  if name in D:
   alts=[html.unescape(x) for x in re.findall(r'<img\b[^>]*\balt="([^"]+)"[^>]*>',tr,re.I)]
   regional_rows[name]=alts[:5]
def clean_number(v,lo,hi):
 if isinstance(v,(int,float)) and not isinstance(v,bool) and lo<=v<=hi:return v
 return None
def parsez(s):
 try:return datetime.datetime.fromisoformat(str(s).replace('Z','+00:00'))
 except:return None
LABELS={'A':'Açık','AB':'Az bulutlu','PB':'Parçalı bulutlu','CB':'Çok bulutlu','ÇB':'Çok bulutlu','Y':'Yağmurlu','HY':'Hafif yağmurlu','SY':'Sağanak yağışlı','GSY':'Gök gürültülü sağanak yağışlı','KGSY':'Kuvvetli gök gürültülü sağanak yağışlı','KY':'Kar yağışlı','K':'Kar yağışlı','KKY':'Karla karışık yağmurlu','SIS':'Sisli','SİS':'Sisli','PUS':'Puslu','PU':'Puslu','R':'Rüzgarlı','RR':'Kuvvetli rüzgarlı','S':'Sıcak','SO':'Soğuk','HKY':'Hafif kar yağışlı','KSY':'Kuvvetli sağanak yağışlı','MSY':'Mevzii sağanak yağışlı'}
def label(code):return LABELS.get(str(code).upper())
out=[]
for d,m,center_rec in centers:
 rec={'district':d,'centre':None,'forecast':[],'observation':None,'regionalConditions':regional_rows.get(d,[])}
 if m:
  rec['centre']={k:m.get(k) for k in ('merkezId','gunlukTahminIstNo','sondurumIstNo','enlem','boylam','yukseklik')}
  fid=m.get('gunlukTahminIstNo');oid=m.get('sondurumIstNo')
  g=stations.get(('forecast',int(fid))) if fid else None
  actual={}
  if g:
   for i in range(6):
    stamp=parsez(g.get('tarihGun'+str(i)))
    if not stamp:continue
    date=stamp.astimezone(TZ).date()
    code=g.get('hadiseGun'+str(i));low=clean_number(g.get('enDusukGun'+str(i)),-50,60);high=clean_number(g.get('enYuksekGun'+str(i)),-50,65)
    if low is not None and high is not None and low>high:low=high=None
    # Gun0 is the current calendar day issued by MGM. Gun1 may duplicate today with a different condition; prefer Gun0 for the current day, otherwise exact dated first matching daily slot.
    if date.isoformat() not in actual:
     actual[date.isoformat()]={'date':date.isoformat(),'code':code,'condition':label(code),'low':low,'high':high,'station':int(fid),'source':'MGM daily forecast','sourceValidTimestamp':stamp.isoformat(),'sourceSlot':i}
  for i in range(3):
   date=(local.date()+datetime.timedelta(days=i)).isoformat()
   rec['forecast'].append(actual.get(date,{'date':date,'code':None,'condition':None,'low':None,'high':None,'station':fid,'source':'MGM daily forecast unavailable'}))
  o=stations.get(('observation',int(oid))) if oid else None
  if o:
   stamp=parsez(o.get('veriZamani'));t=clean_number(o.get('sicaklik'),-70,65);hum=clean_number(o.get('nem'),0,100)
   if stamp and stamp<=datetime.datetime.now(UTC)+datetime.timedelta(minutes=5):
    age=(datetime.datetime.now(UTC)-stamp).total_seconds()/60
    if age>=-5 and t is not None:
     rec['observation']={'timeUTC':stamp.isoformat(),'timeTSI':stamp.astimezone(TZ).isoformat(),'ageMinutesAtRetrieval':round(age,1),'fresh':age<=120,'temperature':round(float(t),1),'humidityPct':hum,'station':int(oid),'condition':label(o.get('hadiseKodu')),'code':o.get('hadiseKodu'),'source':'MGM station observation'}
 else:
  for i in range(3):
   date=(local.date()+datetime.timedelta(days=i)).isoformat();rec['forecast'].append({'date':date,'code':None,'condition':None,'low':None,'high':None,'station':None,'source':'MGM centre unavailable'})
 out.append(rec)
 assert len(rec['forecast'])==3
 print(d,'forecast=',[(x['date'],x['condition'],x['low'],x['high']) for x in rec['forecast']],'observation=',rec['observation'],flush=True)
finished=datetime.datetime.now(UTC).astimezone(TZ)
cent={x['district']:x['centre'] for x in out}
m1=cent['Şehzadeler'];m2=cent['Yunusemre']
shared=bool(m1 and m2 and m1.get('gunlukTahminIstNo') is not None and m1.get('sondurumIstNo') is not None and m1.get('gunlukTahminIstNo')==m2.get('gunlukTahminIstNo') and m1.get('sondurumIstNo')==m2.get('sondurumIstNo'))
result={'edition':edition,'retrievalStartedTSI':local.isoformat(),'retrievalFinishedTSI':finished.isoformat(),'forecastType':'MGM daily forecast by district centre, not actual measurement. Daily day validity; on duplicate today Gun0 is used, consistent with regional MGM Manisa first-day condition; remaining distinct dates from Gun1–Gun5. No claimed issuance time.','observationType':'Latest available official station actual observation, actual time from veriZamani, not current forecast. Stale if >120 min at data retrieval.','centralShared':shared,'centralSharedStation':('MGM lists both Şehzadeler and Yunusemre with the same daily forecast and observation station; explicitly disclose shared values.' if shared else 'Shared station not established in this snapshot.'),'districts':out,'sourceManifest':manifest,'regionalReference':'Secondary official MGM regional page verified separately where available; primary numerical content from district API.','unavailableCount':sum(not any(x['low'] is not None and x['high'] is not None for x in y['forecast']) for y in out)}
assert len(out)==17 and [x['district'] for x in out]==D
assert result['unavailableCount']<=17
(P/'forecast.json').write_text(json.dumps(result,ensure_ascii=False,indent=2))
(P/'source-manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2))
# Never fabricate. Even if MGM returns an unavailable district, show explicit absence and still include district.
print('WEATHER SOURCE CHECK:',finished.isoformat(),sum(1 for x in out if x['forecast'][0]['low'] is not None),'/17 today forecast',sum(1 for x in out if x['observation'] and x['observation']['fresh']),'/17 recent observations',flush=True)
