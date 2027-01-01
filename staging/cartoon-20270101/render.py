import json,hashlib,urllib.request,subprocess as sp,pathlib as p,math,re,wave
from PIL import Image,ImageDraw,ImageFont
import numpy as np
P=p.Path('.'); F=json.loads((P/'sources.json').read_text());SR=48000
def run(args):sp.run(args,check=True)
def probe(path):
 return json.loads(sp.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(path)]))
def score(seconds,index,out):
 # Original programme music: independent procedurally composed notes, no samples or pre-existing melodies.
 n=math.ceil(seconds*SR); stereo=np.zeros((n,2),np.float32)
 tempo=[116,82,104][index];beat=60/tempo; rng=np.random.default_rng(142+index)
 chords=[[(53,57,60,64),(55,58,62,65),(52,55,59,62),(57,60,64,67),(50,53,57,60),(55,59,62,67),(48,52,55,59),(53,57,60,65)],[(52,55,59,66),(55,59,62,69),(48,52,55,62),(50,53,57,64),(45,48,52,59),(53,57,60,67),(47,50,54,62),(52,55,59,66)],[(48,52,55,60),(50,53,57,62),(52,55,59,64),(53,57,60,65),(55,59,62,65),(57,60,64,67),(53,56,60,65),(48,52,55,60)]][index]
 def note(start,duration,midi,amp,pan,kind):
  pos=round(start*SR); ln=min(round(duration*SR),n-pos)
  if ln<2:return
  t=np.arange(ln)/SR; f=440*2**((midi-69)/12)
  if kind=='bell': sig=(np.sin(2*np.pi*f*t)+.23*np.sin(2*np.pi*f*2.01*t)+.08*np.sin(2*np.pi*f*3.98*t))*np.exp(-t*3.4)
  else:sig=(np.sin(2*np.pi*f*t)+.16*np.sin(2*np.pi*f*2*t)+.035*np.sin(2*np.pi*f*3*t))*np.exp(-t*2.1)
  env=np.minimum(1,t/.018)*np.minimum(1,(ln/SR-t)/.10)
  sig=(amp*env*sig).astype(np.float32);stereo[pos:pos+ln,0]+=sig*math.sqrt((1-pan)/2);stereo[pos:pos+ln,1]+=sig*math.sqrt((1+pan)/2)
 for bar in range(math.ceil(seconds/(4*beat))):
  t=bar*4*beat; chord=chords[bar%len(chords)]
  note(t,beat*1.9,chord[0]-12,.13,-.18,'pluck')
  note(t+2*beat,beat*1.55,chord[2]-12,.09,-.2,'pluck')
  for j in range(4):
   note(t+j*beat*.99,beat*1.25,chord[(j+(bar%3))%4]+(12 if j%2 else 0),.085,.22,'bell')
  for j in ([.5,1.5,2.75,3.5] if index==0 else [0.6,2.25] if index==1 else [.75,1.75,3.25]):
   m=chord[int(rng.integers(0,4))]+12+(12 if rng.random()<.12 else 0);note(t+j*beat,beat*(.6+float(rng.random())*.7),m,.08+.02*float(rng.random()),-.32,'bell')
 fade=np.minimum(1,np.arange(n)/SR/.55)*np.minimum(1,(n-np.arange(n))/SR/.75);stereo*=fade[:,None];stereo*=.85/max(.85,np.abs(stereo).max());pcm=np.clip(stereo*32767,-32767,32767).astype('<i2')
 with wave.open(str(out),'wb') as w:w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes(pcm.tobytes())
def slate(m,index):
 im=Image.new('RGB',(1280,720),(10,15,29));d=ImageDraw.Draw(im);path='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';bold='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
 def text(x,y,s,size,color,weight=False):d.text((x,y),s,font=ImageFont.truetype(bold if weight else path,size),fill=color)
 d.rectangle((0,0,1280,9),fill=(237,43,47));d.rectangle((0,9,1280,14),fill=(255,197,44))
 text(65,56,'KAYALIOĞLUSPOR TV',30,'#ffce48',True);text(65,125,'ÇİZGİ FİLM KUŞAĞI',42,'white',True)
 text(65,239,m['title_tr'],54,'white',True);text(65,312,m['name']+'  •  '+str(m['year']),32,'#c4cbe1')
 text(65,428,m['creator'],31,'white');text(65,474,m['licence'],25,'#ffce48')
 text(65,517,m['licence_url'],25,'#dce1ee');text(65,560,'Wikimedia Commons • Görüntü korundu, yeni özgün müzik eklendi.',22,'#dce1ee');text(65,640,'Açık lisanslı / kamu malı film • Kaynak kredileri korunmuştur.',20,'#c4cbe1')
 im.save(f'{index}-slate.png')
paths=[]
for i,m in enumerate(F):
 source=P/(m['key']+'.webm');req=urllib.request.Request(m['url'],headers={'User-Agent':'Kayaliogluspor-TV open-animation 1.0'})
 with urllib.request.urlopen(req,timeout=120) as f:source.write_bytes(f.read())
 assert hashlib.sha256(source.read_bytes()).hexdigest()==m['originalSha256']
 q=probe(source);assert len(q['streams'])==1 and q['streams'][0]['codec_type']=='video'
 seconds=float(q['format']['duration']);frames=math.ceil(seconds*30);total=frames/30+6
 slate(m,i);score(total,i,P/f'{i}-score.wav')
 # No source audio; exact source aspect ratio, no altered content or crop.
 vf='[0:v]scale=1280:720,fps=30,setsar=1,format=yuv420p,trim=duration=6,setpts=PTS-STARTPTS[v0];[1:v]scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,fps=30,setsar=1,format=yuv420p,setpts=PTS-STARTPTS[v1];[v0][v1]concat=n=2:v=1:a=0[v]'
 out=f'{i}-film.mp4';run(['ffmpeg','-nostdin','-v','error','-xerror','-loop','1','-framerate','30','-t','6','-i',f'{i}-slate.png','-i',str(source),'-i',f'{i}-score.wav','-filter_complex',vf,'-map','[v]','-map','2:a','-af','loudnorm=I=-18:TP=-3:LRA=6','-t',f'{total:.6f}','-c:v','libx264','-preset','veryfast','-crf','23','-pix_fmt','yuv420p','-r','30','-g','60','-c:a','aac','-b:a','160k','-ar','48000','-ac','2','-movflags','+faststart','-y',out]);paths.append(out)
(P/'concat.txt').write_text(''.join('file '+x+'\n' for x in paths))
run(['ffmpeg','-nostdin','-v','error','-xerror','-f','concat','-safe','0','-i','concat.txt','-i','0-film.mp4','-i','1-film.mp4','-i','2-film.mp4','-filter_complex','[1:a]asetpts=PTS-STARTPTS[a1];[2:a]asetpts=PTS-STARTPTS[a2];[3:a]asetpts=PTS-STARTPTS[a3];[a1][a2][a3]concat=n=3:v=0:a=1,aresample=48000[a]','-map','0:v:0','-map','[a]','-c:v','copy','-c:a','aac','-b:a','160k','-ar','48000','-ac','2','-shortest','-movflags','+faststart','-y','programme.mp4'])
q=probe('programme.mp4');v,a=q['streams'];assert v['width']==1280 and v['height']==720 and a['codec_name']=='aac' and a['channels']==2 and a['sample_rate']=='48000'
d=sp.run(['ffmpeg','-v','info','-xerror','-i','programme.mp4','-map','0:v','-map','0:a','-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True,check=True).stderr.split('Summary:')[-1]
l=float(re.search(r'I:\s+(-?[\d.]+) LUFS',d).group(1));t=float(re.search(r'Peak:\s+(-?[\d.]+) dBFS',d).group(1));assert -22<=l<=-15 and t<=-2
qa={'duration':float(q['format']['duration']),'sha256':hashlib.sha256((P/'programme.mp4').read_bytes()).hexdigest(),'bytes':(P/'programme.mp4').stat().st_size,'streams':['h264 1280x720 30fps','aac 48000 stereo'],'lufs':l,'truePeakDBTP':t,'fullDecodePassed':True,'sourceCount':len(F),'sourceAudioUsed':False,'originalMusic':True}
(P/'qa.json').write_text(json.dumps(qa,indent=2));print(qa,flush=True)
rights={'title':'Çizgi Film Kuşağı • 3 kısa animasyon','sources':F,'audio':'Original procedurally composed soundtrack; no source audio, no pre-existing music or samples. Original credits retained; source and license shown on separate card for each film.','edits':'Padded/scaled to 1280x720, original image preserved; new original score; 6 sec identification and credit slate per film.'}
(P/'rights.json').write_text(json.dumps(rights,indent=2,ensure_ascii=False))
