"""Original editorial nature-sports documentary using verified public-domain NPS stock video only."""
import pathlib,os,subprocess,sys,json,hashlib,re,wave,concurrent.futures,math
P=pathlib.Path(__file__).resolve().parent;os.chdir(P)
D=json.loads((P/'part.json').read_text()); total=D['duration']
def sha(f):
 with open(f,'rb') as o:return hashlib.file_digest(o,'sha256').hexdigest()
def run(c,**kw):subprocess.run(list(map(str,c)),check=True,**kw)
def probe(f):return json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(f)]))
def dl(x):
 f=P/x['file']
 if not f.exists():
  # Official NPS B-roll archive declares all clips public domain. Retain ONLY the video stream from the original HTTPS source; never use source audio.
  for attempt in range(2):
   try:
    run(['ffmpeg','-nostdin','-v','error','-rw_timeout','60000000','-i',x['url'],'-map','0:v:0','-an','-c:v','copy','-y',str(f)+'.tmp.mp4'])
    pathlib.Path(str(f)+'.tmp.mp4').rename(f);break
   except subprocess.CalledProcessError:
    if attempt:raise
 p=probe(f);assert len(p['streams'])==1 and p['streams'][0]['codec_type']=='video'
 expected=x['probe']['streams'][0];v=p['streams'][0]
 assert v['codec_name']==expected['codec_name'] and v['width']==expected['width'] and v['height']==expected['height']
 assert float(p['format']['duration'])>=x['start']+x['seconds']-.04
 x['videoOnlyExtractSha256']=sha(f);x['videoOnlyExtractBytes']=f.stat().st_size
 print('VIDEO-ONLY SOURCE VERIFIED',x['id'],f.name,sha(f),flush=True)
 return f
def prepare():
 unique={}
 for x in D['assets']:unique.setdefault(x['file'],x)
 with concurrent.futures.ThreadPoolExecutor(max_workers=2) as e:list(e.map(dl,unique.values()))
 for x in D['assets']:
  x.update(videoOnlyExtractSha256=unique[x['file']]['videoOnlyExtractSha256'],videoOnlyExtractBytes=unique[x['file']]['videoOnlyExtractBytes'])
 (P/'script.json').write_text(json.dumps([{'name':x['name'],'narration':x['narration']} for x in D['blocks']],ensure_ascii=False,indent=2)+'\n')
def video(x,i):
 font='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';bold='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
 # Proportional fit preserves the entire original frame; clean central picture, no added graphics.
 fc='[0:v]split=2[bg][fg];[bg]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,boxblur=18:8[background];[fg]scale=1280:720:force_original_aspect_ratio=decrease:force_divisible_by=2:flags=lanczos[foreground];[background][foreground]overlay=(W-w)/2:(H-h)/2:shortest=1,fps=30,setsar=1,format=yuv420p[v]'
 out=P/f'v{i}.mp4'
 run(['ffmpeg','-nostdin','-v','error','-y','-ss',str(x['start']),'-i',x['file'],'-filter_complex_threads','2','-filter_complex',fc,'-map','[v]','-an','-t',str(x['seconds']),'-frames:v',str(x['seconds']*30),'-c:v','libx264','-preset','veryfast','-crf','25','-maxrate','650k','-bufsize','1300k','-g','60','-keyint_min','30','-sc_threshold','0','-profile:v','main','-level','3.1','-pix_fmt','yuv420p','-threads','3','-movflags','+faststart',out])
 v=probe(out)['streams'][0];assert v['avg_frame_rate']=='30/1' and int(v['nb_frames'])==x['seconds']*30 and abs(float(v['duration'])-x['seconds'])<.02,(v['duration'],v['nb_frames'])
 return out
def credit():
 # Only separate end credit; not a graphic over the natural picture.
 f=P/'rights-credit.txt';f.write_text(D['creditText'])
 out=P/'credit.mp4';af='drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf:textfile='+str(f)+':fontcolor=white:fontsize=25:line_spacing=17:x=(w-text_w)/2:y=(h-text_h)/2,format=yuv420p,setsar=1'
 run(['ffmpeg','-nostdin','-v','error','-y','-f','lavfi','-i','color=c=0x101820:s=1280x720:r=30','-t',str(D['creditSeconds']),'-vf',af,'-an','-c:v','libx264','-preset','veryfast','-crf','25','-maxrate','650k','-bufsize','1300k','-g','60','-keyint_min','30','-sc_threshold','0','-profile:v','main','-level','3.1','-threads','3','-pix_fmt','yuv420p','-movflags','+faststart',out])
 assert int(probe(out)['streams'][0]['nb_frames'])==D['creditSeconds']*30
 return out
def wave_read(f):
 with wave.open(str(f),'rb') as w:assert w.getframerate()==48000 and w.getnchannels()==1 and w.getsampwidth()==2;return w.readframes(w.getnframes())
def audio():
 sr=48000;whole=bytearray(total*sr*2);stats=[]
 for i,b in enumerate(D['blocks']):
  f=P/'voices'/(b['name']+'.wav');a=wave_read(f);d=len(a)/(sr*2);speed=max(1,d/57.5);assert speed<=1.18,(b['name'],d,speed)
  if speed>1:
   tmp=P/(b['name']+'-paced.wav');run(['ffmpeg','-nostdin','-v','error','-y','-i',f,'-af',f'atempo={speed:.6f}','-ac','1','-ar','48000','-c:a','pcm_s16le',tmp]);a=wave_read(tmp)
  d2=len(a)/(sr*2);assert d2<=58.5,(b['name'],d2)
  start=int((60*i+.5)*sr)*2;end=start+len(a);assert end<60*(i+1)*sr*2;whole[start:end]=a
  stats.append({'name':b['name'],'seconds':d2,'tempo':speed,'originalVoiceSha256':sha(f)})
 out=P/'joined.wav'
 with wave.open(str(out),'wb') as w:w.setnchannels(1);w.setsampwidth(2);w.setframerate(sr);w.writeframes(whole)
 return out,stats
def levels(f):
 r=subprocess.run(['ffmpeg','-nostdin','-hide_banner','-nostats','-i',str(f),'-map','0:a:0','-af','ebur128=peak=true','-f','null','-'],text=True,check=True,capture_output=True).stderr
 t=r[r.rfind('Summary:'):]
 return {'integratedLUFS':float(re.search(r'^\s*I:\s*(-?\d+\.\d+) LUFS',t,re.M).group(1)),'truePeakDBTP':float(re.search(r'^\s*Peak:\s*(-?\d+\.\d+) dBFS',t,re.M).group(1))}
def main():
 prepare()
 if '--prepare' in sys.argv:return
 assert sum(x['seconds'] for x in D['assets'])+D['creditSeconds']==total
 files=[video(x,i) for i,x in enumerate(D['assets'])]; files.append(credit())
 (P/'concat.txt').write_text(''.join(f"file '{f.name}'\n" for f in files))
 out=P/'out';out.mkdir(exist_ok=True);target=out/D['output'];voice,voiceStats=audio()
 base=P/'master.wav'
 pre='highpass=f=55,lowpass=f=13000,acompressor=threshold=0.055:ratio=5:attack=8:release=110:makeup=1,aformat=channel_layouts=stereo'
 run(['ffmpeg','-nostdin','-v','error','-y','-i',voice,'-af',pre,'-c:a','pcm_s24le','-ar','48000','-ac','2',base])
 g=10**((-16.5-levels(base)['integratedLUFS'])/20)
 for lim in [.32,.27,.23,.19]:
  af=f'volume={g:.6f},aresample=192000,alimiter=limit={lim}:attack=5:release=80:level=false:latency=true,aresample=48000,apad=whole_dur={total},atrim=duration={total}'
  run(['ffmpeg','-nostdin','-v','error','-y','-f','concat','-safe','0','-i','concat.txt','-i',base,'-map','0:v:0','-map','1:a:0','-t',str(total),'-c:v','copy','-af',af,'-c:a','aac','-b:a','128k','-ar','48000','-ac','2','-movflags','+faststart',target])
  l=levels(target);print('FINAL LEVELS',l,flush=True)
  if -19.5<=l['integratedLUFS']<=-14.5 and l['truePeakDBTP']<=-1:break
  if l['integratedLUFS']< -19.5:g*=10**((-16.5-l['integratedLUFS'])/20)
 else:raise ValueError(f'loudness out of range {l}')
 run(['ffmpeg','-nostdin','-v','error','-xerror','-threads','2','-i',target,'-map','0:v:0','-map','0:a:0','-f','null','-'])
 p=probe(target);v,a=p['streams'];assert v['codec_name']=='h264' and v['width']==1280 and v['height']==720 and v['avg_frame_rate']=='30/1' and int(v['nb_frames'])==total*30
 assert a['codec_name']=='aac' and a['sample_rate']=='48000' and a['channels']==2
 assert abs(float(v['duration'])-total)<.05 and abs(float(a['duration'])-total)<.05;assert target.stat().st_size<80000000
 meta={'title':D['title'],'part':D['part'],'file':target.name,'durationSeconds':float(p['format']['duration']),'sizeBytes':target.stat().st_size,'sha256':sha(target),'format':'H264 1280x720 30fps AAC48k stereo','fullDecodePassed':True,'frames':int(v['nb_frames']),'loudness':l,'sourceAudioUsed':False,'sourceAudioRetained':False,'voiceSeconds':round(sum(x['seconds'] for x in voiceStats),2),'visualSourceSeconds':sum(x['seconds'] for x in D['assets']),'creditSeconds':D['creditSeconds'],'sourceCount':len(D['assets'])}
 rights={'license':'National Park Service public-domain B-roll, explicit full-use grant on each linked source archive page; no implied NPS endorsement.','creditOnSeparateEndCard':True,'rightsURL':D['rightsURL'],'assets':D['assets'],'factSources':D['facts'],'sequence':D['blocks'],'voiceStats':voiceStats,'audio':'Original Turkish educational narration rendered offline with same female EMA voice; source video stream only copied from explicit public-domain B-roll URLs, all source audio discarded and none retained; no music.','visualTreatment':'Real B-roll footage; exact distinct intervals at archived speed; proportional full-image fit and same-image soft side fill where applicable; no added decorative text, only separate 6-second credit.'}
 (out/'qa.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n');(out/'rights.json').write_text(json.dumps(rights,ensure_ascii=False,indent=2)+'\n');(out/'manifest.sha256').write_text(meta['sha256']+'  '+target.name+'\n')
 # Pin visual samples from the rendered final at six evenly spaced positions, each native 16:9.
 for i,t in enumerate([int((i+.5)*total/6) for i in range(6)]):
  run(['ffmpeg','-nostdin','-v','error','-ss',str(t),'-i',target,'-frames:v','1','-vf','scale=640:360','-q:v','3','-y',out/f'preview{i}.jpg'])
 print('OUTDOOR QA PASS',json.dumps(meta,ensure_ascii=False),flush=True)
if __name__=='__main__':main()
