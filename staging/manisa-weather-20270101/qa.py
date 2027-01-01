import json,pathlib,hashlib,datetime,subprocess,re,math
P=pathlib.Path('.');forecast=json.loads((P/'forecast.json').read_text());rows=forecast['districts'];manifest=json.loads((P/'source-manifest.json').read_text())
for m in manifest:
 if 'sha256' in m:
  p=P/m['file'];assert p.stat().st_size==m['bytes'] and hashlib.sha256(p.read_bytes()).hexdigest()==m['sha256']
assert len(rows)==17 and len({x['district'] for x in rows})==17
date=datetime.datetime.fromisoformat(forecast['retrievalStartedTSI']).date()
assert date.isoformat()==forecast['edition']['date']
missing=[];fresh=0;valid=0;forecast_count=0
for d in rows:
 for i,x in enumerate(d['forecast']):
  assert x['date']==(date+datetime.timedelta(days=i)).isoformat()
  if x['low'] is not None and x['high'] is not None:
   assert x['station'] and x['low']<=x['high']
   j=json.loads((P/f"raw/forecast-{x['station']}.json").read_text());raw=next(y for y in j if str(y['istNo'])==str(x['station']))
   # The API's UTC timestamp can fall on the preceding UTC calendar day; verify exact instant and Turkish calendar date.
   from zoneinfo import ZoneInfo
   def parse(raw_stamp):
    try:return datetime.datetime.fromisoformat(str(raw_stamp).replace('Z','+00:00'))
    except (ValueError,TypeError):return None
   target=parse(x['sourceValidTimestamp'])
   assert target is not None and target.astimezone(ZoneInfo('Europe/Istanbul')).date().isoformat()==x['date']
   matching=[k for k in range(6) if parse(raw.get('tarihGun'+str(k)))==target];assert matching
   # Explicit date-and-slot verification: Gun0 is the source's current calendar day. The official regional Manisa page confirms Gun0's partly cloudy condition even when Gun1 duplicates date with cloudier condition.
   k=min(matching);assert x['sourceSlot']==k
   if len(matching)>1:
    print('MGM duplicate dated fields:',d['district'],x['date'],[(i,raw.get('hadiseGun'+str(i)),raw.get('enDusukGun'+str(i)),raw.get('enYuksekGun'+str(i))) for i in matching],'selected',k)
   assert raw['enDusukGun'+str(k)]==x['low'] and raw['enYuksekGun'+str(k)]==x['high'] and raw['hadiseGun'+str(k)]==x['code']
   forecast_count+=1
  else:missing.append({'district':d['district'],'date':x['date']})
 if any(x['low'] is not None and x['high'] is not None for x in d['forecast']):valid+=1
 o=d['observation']
 if o:
  j=json.loads((P/f"raw/observation-{o['station']}.json").read_text());rr=next(y for y in j if str(y['istNo'])==str(o['station']))
  assert round(float(rr['sicaklik']),1)==o['temperature']
  assert datetime.datetime.fromisoformat(rr['veriZamani'].replace('Z','+00:00'))==datetime.datetime.fromisoformat(o['timeUTC'])
  if o['humidityPct'] is not None:assert rr['nem']==o['humidityPct']
  if o['fresh']:fresh+=1
assert valid>0, 'No verified daily forecasts at all; do not create misleading publication.'
(P/'data-qa.json').write_text(json.dumps({'districts':17,'districtsWithForecast':valid,'forecastCellsVerified':forecast_count,'missing':missing,'freshStationObservations':fresh,'centralSharedStation':forecast['centralShared'],'retrievalFinishedTSI':forecast['retrievalFinishedTSI']},ensure_ascii=False,indent=2))
rights={'title':'Manisa • 17 ilçe hava tahmini '+forecast['edition']['slot'],'source':'T.C. Meteoroloji Genel Müdürlüğü, public district-centre daily forecast and station observation factual data','officialWebsite':'https://www.mgm.gov.tr/tahmin/il-ve-ilceler.aspx?il=Manisa','regionalWebsite':'https://izmir.mgm.gov.tr/tahmin-tum-merkezler.aspx?i=MANISA','legend':'https://www.mgm.gov.tr/site/yardim1.aspx?=Simgeler2','retrievedTSI':forecast['retrievalFinishedTSI'],'dailyValidity':[x['date'] for x in rows[0]['forecast']],'dataRights':'Original selection and transformation of factual publicly published meteorological values. No official MGM logo, weather-icon artwork, map imagery, third-party clips or recordings reproduced; no affiliation or endorsement implied. Public source attributed on screen. No use of paid meteorological products.','method':'MGM district centre IDs verified, daily forecast dates, explicit slot and temperatures separately checked against each raw API response. When Gun0 and Gun1 share the current date, Gun0 is selected; current regional MGM Manisa condition cross-check confirms this rule; station observations labelled actual measurements with source UTC timestamp converted to Türkiye time. Missing and stale values disclosed; same station shared for Şehzadeler/Yunusemre only when verified. Retrieval time is not claimed publication time.','rawSourceManifest':'source-manifest.json','forecastSHA256':hashlib.sha256((P/'forecast.json').read_bytes()).hexdigest(),'sourceManifestSHA256':hashlib.sha256((P/'source-manifest.json').read_bytes()).hexdigest(),'graphic':'Original animated PIL/NumPy design, custom-drawn weather symbols','voice':'Original Turkish script via offline EMA Lightning synthetic female voice, Apache-2.0 model; deterministic source PCM gain envelope for safety','voiceModel':'https://huggingface.co/canberkkkkkk/ema-lightning','music':'none','verifiedSourceCount':sum('sha256' in x for x in manifest)}
(P/'rights.json').write_text(json.dumps(rights,ensure_ascii=False,indent=2))
print('DATA QA PASS',valid,forecast_count,fresh,len(missing))
p=P/'programme.mp4'
if not p.exists():raise SystemExit(0)
def run(c,**kw):return subprocess.run(c,check=True,**kw)
run(['ffmpeg','-nostdin','-v','error','-xerror','-threads','2','-i',str(p),'-map','0:v','-map','0:a','-f','null','-'])
probe=json.loads(run(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(p)],capture_output=True,text=True).stdout)
(P/'probe.json').write_text(json.dumps(probe,indent=2));v,a=probe['streams'];n=int(v['nb_frames']);duration=float(probe['format']['duration'])
assert v['codec_name']=='h264' and v['width']==1280 and v['height']==720 and v['avg_frame_rate']=='30/1'
assert a['codec_name']=='aac' and a['sample_rate']=='48000' and a['channels']==2
assert abs(float(v['duration'])-float(a['duration']))<.1
shots=json.loads((P/'shot-manifest.json').read_text());assert len(shots)==19 and n==sum(x['frames'] for x in shots)
assert 235<=duration<=390,(duration,'not 4–6 min target')
assert p.stat().st_size<95_000_000
master=json.loads((P/'master.json').read_text());assert -20<master['integratedLufs']<-12 and master['truePeakDbfs']<=-1.
h=hashlib.sha256(p.read_bytes()).hexdigest()
meta={'id':'weather-manisa-'+forecast['edition']['slot'],'title':'Manisa • 17 ilçe hava tahmini','edition':forecast['edition'],'retrievedTSI':forecast['retrievalFinishedTSI'],'durationSeconds':round(duration,3),'frames':n,'bytes':p.stat().st_size,'sha256':h,'format':'1280x720 H264 30fps AAC 48k stereo','fullDecodePassed':True,'integratedLufs':master['integratedLufs'],'truePeakDbfs':master['truePeakDbfs'],'validForecastDistricts':valid,'forecastCellsVerified':forecast_count,'missingValues':missing,'freshObservations':fresh,'centralSharedStation':forecast['centralShared'],'noMusic':True}
(P/'qa.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2));(P/'manifest.sha256').write_text(h+'  programme.mp4\n');print('WEATHER_QA_PASS',json.dumps(meta,ensure_ascii=False))
