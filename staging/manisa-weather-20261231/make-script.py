import json,pathlib,datetime,decimal
P=pathlib.Path('.');f=json.loads((P/'forecast.json').read_text());slot=f['edition']['slot'];r=datetime.datetime.fromisoformat(f['retrievalFinishedTSI']);today=r.date()
units=['sıfır','bir','iki','üç','dört','beş','altı','yedi','sekiz','dokuz'];tens=['','on','yirmi','otuz','kırk','elli','altmış','yetmiş','seksen','doksan']
months=['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];week=['Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi','Pazar']
def words_int(i):
 i=int(i)
 if i<0:return 'eksi '+words_int(-i)
 if i<10:return units[i]
 if i<100:return (tens[i//10]+(' '+units[i%10] if i%10 else '')).strip()
 if i<1000:return (('' if i//100==1 else words_int(i//100)+' ')+'yüz'+(' '+words_int(i%100) if i%100 else '')).strip()
 return ('bin' if i//1000==1 else words_int(i//1000)+' bin')+(' '+words_int(i%1000) if i%1000 else '')
def number(x):
 if x is None:return None
 q=decimal.Decimal(str(x)).quantize(decimal.Decimal('0.1'))
 if q==q.to_integral():return words_int(int(q))
 a,b=str(abs(q)).split('.');return ('eksi ' if q<0 else '')+words_int(int(a))+' virgül '+units[int(b)]
def timed(t):return 'saat '+words_int(t.hour)+((' '+words_int(t.minute)) if t.minute else '')
def dated(t):return words_int(t.day)+' '+months[t.month-1]
def climatic(x):
 if x['condition'] and x['low'] is not None and x['high'] is not None:return x['condition'].lower()+', en düşük '+number(x['low'])+', en yüksek '+number(x['high'])+' derece'
 if x['low'] is not None and x['high'] is not None:return 'hava olayı tanımı mevcut değil, en düşük '+number(x['low'])+', en yüksek '+number(x['high'])+' derece'
 if x['condition']:return x['condition'].lower()+', sıcaklık tahmini mevcut değil'
 return 'günlük tahmin değeri mevcut değil'
def observation(d):
 o=d.get('observation')
 if not o:return 'İstasyondan alınabilen güncel ölçüm bilgisi yok.'
 if not o['fresh']:return 'Güncel istasyon ölçümü mevcut değil.'
 t=datetime.datetime.fromisoformat(o['timeTSI']);s='Son istasyon ölçümü '+timed(t)+', sıcaklık '+number(o['temperature'])+' derece'
 if t.date()!=today:s='Son istasyon ölçümü '+dated(t)+', '+timed(t)+', sıcaklık '+number(o['temperature'])+' derece'
 if o.get('humidityPct') is not None:s+=', nem yüzde '+number(o['humidityPct'])
 return s+'.'
def forecast_line(label,x):return label+' için günlük tahmin '+climatic(x)+'.'
def district_name(d):return d['district']+' için'
edition='On altı bültenimizin' if slot=='16:00' else 'On dokuz ana haberimizin' if slot=='19:00' else 'Ön izleme'
intro=edition+' sonunda Manisa ve ilçelerinin hava durumuna bakalım. Meteoroloji Genel Müdürlüğü verilerini '+dated(r)+', '+timed(r)+' itibarıyla kontrol ettik. Ekranda üç günlük tahmin ile istasyonun son gözlemini ayrı ayrı göreceksiniz.'
feed=[{'name':'00-opening','type':'open','narration':intro}]
for i,d in enumerate(f['districts'],1):
 a,b,c=d['forecast'];prefix=district_name(d)+', '
 if slot=='19:00':
  n=prefix+dated(datetime.date.fromisoformat(b['date']))+' Cuma' if datetime.date.fromisoformat(b['date']).weekday()==4 else prefix+dated(datetime.date.fromisoformat(b['date']))+' '+week[datetime.date.fromisoformat(b['date']).weekday()]
  n+=' günü '+climatic(b)+'. '+forecast_line(dated(datetime.date.fromisoformat(c['date'])),c)+' '+observation(d)
 else:
  n=prefix+'bugünün günlük tahmini '+climatic(a)+'. Yarın '+dated(datetime.date.fromisoformat(b['date']))+' günü '+climatic(b)+'. '+observation(d)
 if d['district']=='Şehzadeler' and f['centralShared']:n+=' Şehzadeler ve Yunusemre, Meteoroloji Genel Müdürlüğünün ortak Manisa merkez istasyonunu kullanıyor.'
 if d['district']=='Yunusemre' and f['centralShared']: n+=' Bu değerler Manisa merkez istasyonuna ait, Şehzadeler ile ortaktır.'
 feed.append({'name':f'{i:02}-district','type':'district','district':d['district'],'districtIndex':i,'narration':n})
valid=[(d['district'],d['forecast'][1]) for d in f['districts'] if d['forecast'][1]['low'] is not None and d['forecast'][1]['high'] is not None]
summary={'validTomorrow':len(valid),'districtCount':17}
end='Manisa genelinde tahminler ilçelere göre değişiklik gösterebilir. '
if valid:
 low=min(x['low'] for _,x in valid);high=max(x['high'] for _,x in valid);ld=[n for n,x in valid if x['low']==low];hd=[n for n,x in valid if x['high']==high]
 summary.update({'minTomorrow':low,'maxTomorrow':high,'lowDistricts':ld,'highDistricts':hd})
 end+=dated(datetime.date.fromisoformat(f['districts'][0]['forecast'][1]['date']))+' için veri bulunan ilçeler arasında en düşük sıcaklık '+number(low)+', tahmin edilen en yüksek sıcaklık '+number(high)+' derece. '
raincodes={'Y','HY','SY','GSY','KGSY','KSY','MSY','KKY'}
rain=[d['district'] for d in f['districts'] if d['forecast'][1]['code'] in raincodes];summary['rainTomorrowCount']=len(rain);summary['rainTomorrowDistricts']=rain
cond_count=sum(bool(d['forecast'][1]['condition']) for d in f['districts']);summary['conditionCount']=cond_count
if cond_count:
 end+='Yarın hava olayı tahmini bulunan '+words_int(cond_count)+' ilçenin '+words_int(len(rain))+' tanesinde yağışlı hava öngörülüyor. '
end+='Bunlar istasyon gözlemlerinden farklı olan günlük tahminlerdir. Gün içinde değişebilecek hava koşulları ve resmi meteorolojik uyarılar için Meteoroloji Genel Müdürlüğünün duyurularını takip edebilirsiniz.'
feed.append({'name':'18-closing','type':'end','narration':end})
(P/'script.json').write_text(json.dumps(feed,ensure_ascii=False,indent=2));(P/'script-tr.md').write_text('# Manisa Hava Tahmini\n\n'+'\n\n'.join(x['narration'] for x in feed));(P/'summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2))
print('PASSAGES',len(feed),'WORDS',sum(len(s['narration'].split()) for s in feed))
for s in feed:print(s['name'],s['narration'])
