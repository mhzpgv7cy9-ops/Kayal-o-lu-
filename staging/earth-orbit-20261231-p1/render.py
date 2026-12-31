"""45-minute editorial series: one episode, original raw photo-only NASA footage."""
import pathlib,os,subprocess,sys,json,hashlib,re,wave,concurrent.futures,math
P=pathlib.Path(__file__).resolve().parent;os.chdir(P)
D=json.loads((P/'part.json').read_text())
def sha(f):
 with open(f,'rb') as o:return hashlib.file_digest(o,'sha256').hexdigest()
def run(c,**kw):subprocess.run(list(map(str,c)),check=True,**kw)
def probe(f):return json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(f)]))
def dl(x):
 f=P/x['file']
 if not f.exists():run(['curl','-fsSL','--retry','2','--max-time','300',x['url'],'-o',str(f)+'.tmp']);pathlib.Path(str(f)+'.tmp').rename(f)
 assert f.stat().st_size==x['sizeBytes'] and sha(f)==x['sha256'],('source digest',x['file'])
 d=probe(f); assert len(d['streams'])==1 and d['streams'][0]['codec_type']=='video',('source not video-only',x['file'])
 v=d['streams'][0];assert int(v['nb_frames'])==x['declaredFrames'] and v['width']==1280 and v['height']==854 and v['avg_frame_rate']=='25/1'
 assert float(d['format']['duration'])>=x['start']+x['seconds']
 print('SOURCE VERIFIED',x['id'],x['file'],sha(f),flush=True)
 return f
def prepare():
 with concurrent.futures.ThreadPoolExecutor(max_workers=2) as e:list(e.map(dl,D['assets']))
 (P/'script.json').write_text(json.dumps([{'name':x['name'],'narration':x['narration']} for x in D['blocks']],ensure_ascii=False,indent=2)+'\n')
def video(x,i):
 font='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';bold='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
 # Preserve original aspect ratio and every source-frame pixel; same-image blurred side fill only.
 c1=P/f'credit{i}.txt';c1.write_text('Video courtesy of the Earth Science and Remote Sensing Unit, NASA Johnson Space Center  |  eol.jsc.nasa.gov')
 c2=P/f'caption{i}.txt';c2.write_text(f"{x['file'].replace('.mp4','')}  |  GERÇEK ARŞİV · HIZLANDIRILMIŞ FOTOĞRAF DİZİSİ")
 fc='[0:v]split=2[bg][fg];[bg]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,boxblur=18:8[background];[fg]scale=-2:720:flags=lanczos[foreground];[background][foreground]overlay=(W-w)/2:(H-h)/2:shortest=1,fps=30,setsar=1,format=yuv420p,drawbox=x=0:y=680:w=iw:h=40:color=black@0.58:t=fill,drawtext=fontfile='+font+':textfile='+str(c1)+':fontsize=14:fontcolor=white:x=18:y=683,drawtext=fontfile='+bold+':textfile='+str(c2)+':fontsize=16:fontcolor=white:x=18:y=701[v]'
 out=P/f'v{i}.mp4'
 run(['ffmpeg','-nostdin','-v','error','-y','-ss',str(x['start']),'-i',x['file'],'-filter_complex_threads','2','-filter_complex',fc,'-map','[v]','-an','-t',str(x['seconds']),'-frames:v',str(x['seconds']*30),'-c:v','libx264','-preset','veryfast','-crf','25','-maxrate','650k','-bufsize','1300k','-g','60','-keyint_min','30','-sc_threshold','0','-profile:v','main','-level','3.1','-pix_fmt','yuv420p','-threads','3','-movflags','+faststart',out])
 v=probe(out)['streams'][0];assert v['avg_frame_rate']=='30/1' and int(v['nb_frames'])==x['seconds']*30 and abs(float(v['duration'])-x['seconds'])<.02,(v['duration'],v['nb_frames'])
 return out
def wave_read(f):
 with wave.open(str(f),'rb') as w:assert w.getframerate()==48000 and w.getnchannels()==1 and w.getsampwidth()==2;return w.readframes(w.getnframes())
def audio():
 sr=48000;whole=bytearray(540*sr*2);stats=[]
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
 assert sum(x['seconds'] for x in D['assets'])==540
 files=[video(x,i) for i,x in enumerate(D['assets'])]
 (P/'concat.txt').write_text(''.join(f"file '{f.name}'\nduration {x['seconds']}\n" for f,x in zip(files,D['assets'])))
 out=P/'out';out.mkdir(exist_ok=True);target=out/D['output'];voice,voiceStats=audio()
 base=P/'master.wav'
 pre='highpass=f=55,lowpass=f=13000,acompressor=threshold=0.055:ratio=5:attack=8:release=110:makeup=1,aformat=channel_layouts=stereo'
 run(['ffmpeg','-nostdin','-v','error','-y','-i',voice,'-af',pre,'-c:a','pcm_s24le','-ar','48000','-ac','2',base])
 g=10**((-16.5-levels(base)['integratedLUFS'])/20)
 for lim in [.32,.27,.23,.19]:
  af=f'volume={g:.6f},aresample=192000,alimiter=limit={lim}:attack=5:release=80:level=false:latency=true,aresample=48000,apad=whole_dur=540,atrim=duration=540'
  run(['ffmpeg','-nostdin','-v','error','-y','-f','concat','-safe','0','-i','concat.txt','-i',base,'-map','0:v:0','-map','1:a:0','-t','540','-c:v','copy','-af',af,'-c:a','aac','-b:a','128k','-ar','48000','-ac','2','-movflags','+faststart',target])
  l=levels(target);print('FINAL LEVELS',l,flush=True)
  if -19.5<=l['integratedLUFS']<=-14.5 and l['truePeakDBTP']<=-1:break
  if l['integratedLUFS']< -19.5:g*=10**((-16.5-l['integratedLUFS'])/20)
 else:raise ValueError(f'loudness out of range {l}')
 run(['ffmpeg','-nostdin','-v','error','-xerror','-threads','2','-i',target,'-map','0:v:0','-map','0:a:0','-f','null','-'])
 p=probe(target);v,a=p['streams'];assert v['codec_name']=='h264' and v['width']==1280 and v['height']==720 and v['avg_frame_rate']=='30/1' and int(v['nb_frames'])==16200
 assert a['codec_name']=='aac' and a['sample_rate']=='48000' and a['channels']==2
 assert abs(float(v['duration'])-540)<.05 and abs(float(a['duration'])-540)<.05;assert target.stat().st_size<75000000
 meta={'title':D['title'],'part':D['part'],'file':target.name,'durationSeconds':float(p['format']['duration']),'sizeBytes':target.stat().st_size,'sha256':sha(target),'format':'H264 1280x720 30fps AAC48k stereo','fullDecodePassed':True,'frames':int(v['nb_frames']),'loudness':l,'sourceAudioUsed':False,'sourceAudioStreams':0,'voiceSeconds':round(sum(x['seconds'] for x in voiceStats),2),'visualSourceSeconds':540,'sourceCount':len(D['assets'])}
 rights={'license':'NASA public-domain raw astronaut photo sequence footage; official NASA EOL conditions permit reproduction and distribution with source acknowledgment, no implied endorsement.','rightsURL':'https://eol.jsc.nasa.gov/FAQ/','nasaPolicyURL':'https://www.nasa.gov/nasa-brand-center/images-and-media/','credit':'Video courtesy of the Earth Science and Remote Sensing Unit, NASA Johnson Space Center','sourceCatalog':'https://eol.jsc.nasa.gov/BeyondThePhotography/CrewEarthObservationsVideos/AutomaticallyGenerated/AutomaticallyGeneratedVideos.pl?year=latest','creditOnScreen':True,'assets':D['assets'],'factSources':D['factSources'],'audio':'Entirely original Turkish educational narrative; offline EMA single female synthetic voice, no music; all verified source files have no audio streams. NASA did not author or endorse the narration.','sequence':D['blocks'],'voiceStats':voiceStats,'visualTreatment':'Exact unaltered real photographic time-lapse intervals, original playback speed, proportional fit preserving entire original frame, same-source blurred side fill, source-only credit strip; no loops, no AI-generated visuals and no inferred exact location.'}
 (out/'qa.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n');(out/'rights.json').write_text(json.dumps(rights,ensure_ascii=False,indent=2)+'\n');(out/'manifest.sha256').write_text(meta['sha256']+'  '+target.name+'\n')
 # Pin visual samples from the rendered final at six evenly spaced positions, each native 16:9.
 for i,t in enumerate([30,120,210,300,390,480]):
  run(['ffmpeg','-nostdin','-v','error','-ss',str(t),'-i',target,'-frames:v','1','-vf','scale=640:360','-q:v','3','-y',out/f'preview{i}.jpg'])
 print('EARTH QA PASS',json.dumps(meta,ensure_ascii=False),flush=True)
if __name__=='__main__':main()
