import json,hashlib,pathlib,subprocess
from PIL import Image,ImageDraw,ImageFont
P=pathlib.Path("local")
cards=json.loads((P/"cards.json").read_text())
media={}
(P/"media").mkdir(exist_ok=True)
B="/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
F="/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
def fit(d,s,n,maxw,font=B):
 while n>12:
  f=ImageFont.truetype(font,n)
  if d.textlength(s,font=f)<=maxw:return f
  n-=1
 return ImageFont.truetype(font,n)
for k,c in sorted(cards.items(),key=lambda row: "photo" in row[1]):
 if "photo" in c:
  u=P/"media"/(k+".orig")
  try:
   subprocess.run(["curl","-fLsS","--retry","2","--max-time","120",c["photo"],"-o",str(u)],check=True)
   if c.get("sourceSHA256"):assert hashlib.sha256(u.read_bytes()).hexdigest()==c["sourceSHA256"]
   im=Image.open(u).convert("RGB");im.thumbnail((1280,960),Image.Resampling.LANCZOS)
   path="media/"+k+".jpg";im.save(P/path,quality=92)
   media[k]={"path":path,"label":c["label"],"author":c["author"],"license":c["license"],"note":"Arşiv görseli • Yeniden boyutlandırıldı; güncel müsabaka görüntüsü değildir.","source":c["source"],"licenseUrl":c["licenseUrl"],"sourceImageUrl":c["photo"],"sourceSHA256":hashlib.sha256(u.read_bytes()).hexdigest(),"modification":"Resized, framed, no invented action","sha256":hashlib.sha256((P/path).read_bytes()).hexdigest()}
   u.unlink()
  except (OSError,subprocess.CalledProcessError,AssertionError) as e:
   print("LICENCED_PHOTO_FALLBACK",k,type(e).__name__)
   u.unlink(missing_ok=True)
   media[k]=dict(media[c["fallback"]]);media[k]["note"]="Özgün bilgi grafiği; arşiv fotoğrafı kullanılmadı."
 else:
  im=Image.new("RGB",(1200,530),"#172131");d=ImageDraw.Draw(im)
  d.rounded_rectangle((10,8,1190,520),16,outline="#52657a",width=2)
  d.rectangle((24,24,33,87),fill="#eec64e")
  d.text((50,25),c["title"],font=fit(d,c["title"],36,1130),fill="#f7ce57")
  d.text((50,70),c["sub"],font=fit(d,c["sub"],24,1120,F),fill="#e8e8e8")
  if "rows" in c:
   rows=c["rows"]; ht=min(47,365//(len(rows)+1))
   xs=[42,85,490,575,655,735,815,895,991,1108]
   for j,header in enumerate(["#","TAKIM","O","G","B","M","AG","YG","AV","P"]):
    d.text((xs[j],116+ht/2),header,anchor="lm" if j==1 else "mm",font=fit(d,header,20,80),fill="#f8d66b")
   for i,row in enumerate(rows):
    y=116+(i+1)*ht;d.rounded_rectangle((25,y,1175,y+ht-3),5,fill="#28394b" if i%2==0 else "#202b3a")
    for j,val in enumerate([str(i+1)]+[str(v) for v in row]):
     d.text((xs[j],y+(ht-3)/2),val,anchor="lm" if j==1 else "mm",font=fit(d,val,min(26,ht-4),390 if j==1 else 75),fill="#f8d66b" if i==0 or j==9 else "#ffffff")
  else:
   n=len(c["lines"]);ht=min(61,360//n)
   for i,line in enumerate(c["lines"]):
    y=116+i*ht;d.rounded_rectangle((29,y,1171,y+ht-5),7,fill=("#28394b" if i%2==0 else "#202b3a"))
    d.text((48,y+(ht-5)/2),line,anchor="lm",font=fit(d,line,26,1100),fill="#ffffff" if i!=0 else "#f8d66b")
  d.text((48,499),"LİG MASASI • 31 ARALIK 2026 • Özgün bilgi grafiği",font=fit(d,"LİG MASASI • 31 ARALIK 2026 • Özgün bilgi grafiği",15,1120,F),fill="#adbac8")
  path="media/"+k+".jpg";im.save(P/path,quality=93)
  media[k]={"path":path,"label":"31 Aralık 2026 • Özgün bilgi grafiği","author":"Kayalıoğluspor TV","license":"Özgün grafik","note":"Doğrulanmış sonuç ve program verileri; özgün görsel düzen.","sha256":hashlib.sha256((P/path).read_bytes()).hexdigest()}
rights=json.loads((P/"rights.json").read_text());rights["media"]=media
(P/"rights.json").write_text(json.dumps(rights,ensure_ascii=False,indent=2))
(P/"media-rights.json").write_text(json.dumps(media,ensure_ascii=False,indent=2))
credits=["Lig Masası | 31 Aralık 2026 | Görsel atıfları"]
for item in media.values():
 if item["license"].startswith("CC"):
  credits += ["",item["label"]+" — "+item["author"],item["source"],item["license"]+" "+item["licenseUrl"],"Yeniden boyutlandırılıp çerçevelendi."]
(P/"credits.txt").write_text("\\n".join(credits).replace("\\n","\n"))
