import json, sys, hashlib
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
D=json.loads(Path('europe.json').read_text());i=int(sys.argv[1]);p=D['parts'][i-1];local=Path('local');m=local/'media';m.mkdir(exist_ok=True)
def dump(f,x):f.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n')
def font(z,b=True):return ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans'+('-Bold' if b else '')+'.ttf',z)
def fit(draw,txt,maxw,z=38,b=True):
 while z>18 and draw.textlength(txt,font=font(z,b))>maxw:z-=1
 return font(z,b)
def col(v):return [(228,186,65),(206,79,65),(84,168,227),(67,182,129),(155,133,219)][v-1]
accent=col(i)
def card(key,row,j):
 im=Image.new('RGB',(1100,600),'#101925');dr=ImageDraw.Draw(im)
 for y in range(600):
  t=y/600;dr.line((0,y,1100,y),fill=(int(14+8*t),int(22+14*t),int(35+19*t)))
 dr.rectangle((0,0,1100,10),fill=accent)
 dr.text((40,30),'AVRUPA LİG MASASI  /  31 ARALIK 2026',font=font(23),fill=accent)
 dr.text((40,79),row['title'],font=fit(dr,row['title'],1020,49),fill='white')
 dr.text((42,141),p['title'].upper(),font=font(25),fill='#bcc5d5')
 dr.line((40,185,1060,185),fill='#536374',width=2)
 lines=row['card'].split('|')
 st=row['style']
 if st=='pitch':
  # All players/paths are schematic, no identity and no actual match reconstruction.
  for n,t in enumerate(lines):
   y=206+n*100;dr.rounded_rectangle((40,y,535,y+86),12,fill='#223243')
   dr.text((59,y+22),t,font=fit(dr,t,455,27),fill='white')
  x0,y0,x1,y1=565,212,1055,490
  dr.rounded_rectangle((x0,y0,x1,y1),12,fill='#174633',outline='#b8d4bf',width=3)
  dr.line(((x0+x1)//2,y0,(x0+x1)//2,y1),fill='#d1e5d6',width=2)
  dr.ellipse((780,316,840,376),outline='#d1e5d6',width=2)
  dr.rectangle((x0,270,x0+83,432),outline='#d1e5d6',width=2);dr.rectangle((x1-83,270,x1,432),outline='#d1e5d6',width=2)
  for x,y in [(650,285),(690,414),(785,340),(935,260),(935,420)]:dr.ellipse((x-10,y-10,x+10,y+10),fill=accent)
  for x,y in [(720,300),(755,420),(845,360),(995,310),(995,405)]:dr.ellipse((x-10,y-10,x+10,y+10),fill='#e5eef6')
  dr.line((785,340,935,260),fill=accent,width=4);dr.polygon([(935,260),(910,267),(920,286)],fill=accent)
  dr.line((935,260,1025,346),fill='#ffffff',width=3);dr.polygon([(1025,346),(1001,340),(1009,322)],fill='#fff')
 elif st=='score':
  dr.rounded_rectangle((40,202,1060,326),16,fill='#253547',outline=accent,width=3)
  dr.text((550,265),lines[0],font=fit(dr,lines[0],970,52),fill='white',anchor='mm')
  for n,t in enumerate(lines[1:]):
   y=348+n*82;dr.text((50,y+15),t,font=fit(dr,t,1000,32),fill='#e3e9f2')
 elif st=='bars':
  # Exact values are displayed, and bar widths only for unambiguous single-value rows.
  import re
  vals=[]
  for t in lines:
   match=re.match(r'^(.*) (\d+)(?: • \d+ maç)?$',t)
   vals.append(int(match.group(2)) if match else None)
  scale=max([v for v in vals if v is not None]+[1])
  for n,t in enumerate(lines):
   y=202+n*76;dr.rounded_rectangle((40,y,1060,y+64),10,fill='#243345')
   if vals[n] is not None:dr.rounded_rectangle((44,y+49,44+int(1008*vals[n]/scale),y+59),5,fill=accent)
   dr.text((60,y+10),t,font=fit(dr,t,968,29),fill='white')
 else:
  for n,t in enumerate(lines):
   y=202+n*76;dr.rounded_rectangle((40,y,1060,y+64),9,fill='#223243')
   dr.rectangle((40,y,49,y+64),fill=accent)
   dr.text((63,y+16),t,font=fit(dr,t,960,30),fill='white')
 dr.line((40,526,1060,526),fill='#425263',width=2)
 dr.text((40,545),'Özgün grafik • Resmî lig verileri / eğitim şemaları',font=font(20,False),fill='#c1ccd8')
 dr.text((1060,545),f'{i}/5  •  {j:02d}',font=font(20),fill=accent,anchor='ra')
 path=m/(key+'.jpg');im.save(path,quality=93)
 return {'path':'media/'+path.name,'label':'Özgün veri grafiği','author':'Kayalıoğluspor TV','license':'Özgün üretim','note':'Resmî lig verileri • 31 Aralık 2026 kontrolü | Şemalar kurgusal eğitim örneği.','sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'sources':p['sources']}
rights={};rows=[]
for j,row in enumerate(p['rows'],1):
 sex='f' if j%2 else 'm';key=f'europe-{i}-{j}'
 rights[key]=card(key,row,j)
 rows.append({'name':f'{j:02d}-{sex}','display':row['title'].upper(),'narration':row['narration'],'media':key})
dump(local/'dialogue.json',{'headlines':rows})
dump(local/'programme.json',{'title':'AVRUPA LİG MASASI','slot':p['title'].upper(),'names':{'f':'DERYA AKIN','m':'KEREM YALÇIN'},'pitch':{'f':.91,'m':.64},'identity':'Fictional AI sports presenters','output':'europe.mp4','target':p['target']})
dump(local/'media-rights.json',rights)
dump(local/'rights.json',{'programme':p['title'],'date':'2026-12-31','targetSeconds':p['target'],'originalScriptWords':sum(len(r['narration'].split()) for r in rows),'sources':[{'url':u,'use':'Factual official football results, standings, fixtures, independent Turkish explanation.'} for u in p['sources']],'audio':'EMA Lightning Apache-2.0, Rhubarb MIT. No external music. AI voices, fictional presenter identities.','visuals':'Original fictional presenter rig reused from the user’s approved sports desk; original data cards and schematic pitch graphics. No third-party photos, video, logos or match footage. Club TV logo is user-authorized.','assets':rights})
print('READY',p['slug'],len(rows),sum(len(r['narration'].split()) for r in rows),flush=True)
