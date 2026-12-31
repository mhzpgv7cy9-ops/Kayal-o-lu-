import json,pathlib,urllib.request,http.client,concurrent.futures,hashlib,io,time
from PIL import Image,ImageOps
p=pathlib.Path('.')
script=json.loads((p/'script.json').read_text());ids=set(s['image'] for s in script)
(p/'media').mkdir(exist_ok=True);(p/'metadata').mkdir(exist_ok=True)
names={934485:'Iznik Ceramic Dish',451490:'Dish Depicting Two Birds among Flowering Plants', 451833:'Footed Dish with Foliate Rim in Imitation of Chinese Porcelain',453400:"Border Tiles with 'Saz' Leaf Design", 454630:'Mosque Lamp', 450384:"Dish with 'Tughra-illuminator' Design",444897:'Tile with Floral and Cloud-band Design',823310:'Tile with Cintamani Design',444876:"Blue-ground Ewer with Floral, Tiger-stripe and 'Cintamani' Designs",444891:"Dish with 'Cintamani' and Tiger-stripe Pattern",452296:'Border Tile with Split-Palmette Design'}
def download(u,timeout=45,attempts=3):
 for k in range(attempts):
  try:
   req=urllib.request.Request(u,headers={'User-Agent':'Kayaliogluspor-TV-OpenAccess-ArtHistory/1.0'})
   with urllib.request.urlopen(req,timeout=timeout) as f:return f.read()
  except Exception as e:
   print('download retry:',u,k+1,str(e),flush=True);time.sleep(1+2*k)
 raise RuntimeError(u)
def fetch(id):
 api=f'https://collectionapi.metmuseum.org/public/collection/v1/objects/{id}'
 j=json.loads(download(api,attempts=5));assert j['isPublicDomain'] and j['primaryImage'] and j['objectID']==id
 if id in names:assert j['title']==names[id],(id,j['title'])
 (p/f'metadata/{id}.json').write_text(json.dumps(j,ensure_ascii=False))
 for u in [j['primaryImage'],j['primaryImageSmall']]:
  try:
   assert u.startswith('https://images.metmuseum.org/')
   data=download(u,timeout=55,attempts=2); im=Image.open(io.BytesIO(data)); im.load(); im=ImageOps.exif_transpose(im).convert('RGB'); assert min(im.size)>=450
   im.thumbnail((1600,1600)); dest=p/f'media/{id}.jpg'; im.save(dest,quality=91,optimize=True)
   rec={'id':id,'title':j['title'],'objectDate':j['objectDate'],'geography':j['city'] or j['country'],'medium':j['medium'],'accessionNumber':j['accessionNumber'],'creditLine':j['creditLine'],'license':'CC0 1.0','licenseUrl':'https://creativecommons.org/publicdomain/zero/1.0/','isPublicDomain':j['isPublicDomain'],'provider':'The Metropolitan Museum of Art, New York','objectUrl':j['objectURL'],'apiUrl':api,'sourceImageUrl':u,'rawSha256':hashlib.sha256(data).hexdigest(),'preparedSha256':hashlib.sha256(dest.read_bytes()).hexdigest(),'preparedDimensions':im.size,'preparedFile':str(dest),'modifications':'Proportional scaling and modest cropping; soft source-derived side fill in rendered video; no invented illustration.'}
   print('verified image',id,im.size,len(data),flush=True);return rec
  except Exception as e: print('image fallback',id,u,str(e),flush=True)
 raise RuntimeError(id)
with concurrent.futures.ThreadPoolExecutor(max_workers=5) as ex:rights=list(ex.map(fetch,sorted(ids)))
(p/'media-rights.json').write_text(json.dumps(rights,indent=2,ensure_ascii=False))
