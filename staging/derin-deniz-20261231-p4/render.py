"""Create one eight-minute original Turkish educational documentary from two raw NOAA ROV clips."""
import pathlib,os,subprocess,sys,json,hashlib,re,wave,concurrent.futures,math
P=pathlib.Path(__file__).resolve().parent;os.chdir(P)
D=json.loads((P/'part.json').read_text())
def sha(f):
 h=hashlib.sha256()
 with open(f,'rb') as a:
  for b in iter(lambda:a.read(2**20),b''):h.update(b)
 return h.hexdigest()
def run(c,**kw):subprocess.run(list(map(str,c)),check=True,**kw)
def probe(f):return json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(f)]))
def dl(x):
 f=P/x['file']
 if not f.exists():
  run(['curl','-fsSL','--retry','2','--max-time','240',x['url'],'-o',str(f)+'.tmp'])
  pathlib.Path(str(f)+'.tmp').rename(f)
 assert f.stat().st_size==x['sizeBytes'] and sha(f)==x['sha256'],x['file']
 d=probe(f);v=next(v for v in d['streams'] if v['codec_type']=='video')
 assert v['width']==640 and v['height']==360 and float(d['format']['duration'])>=280
 print('VERIFIED PUBLIC DOMAIN RAW CLIP',x['file'],sha(f),flush=True)
def prepare():
 with concurrent.futures.ThreadPoolExecutor(max_workers=2) as e:list(e.map(dl,D['assets']))
 (P/'script.json').write_text(json.dumps([{'name':x['name'],'narration':x['narration']} for x in D['blocks']],ensure_ascii=False,indent=2)+'\n')
def video(x,index):
 font='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';bold='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
 # Original 16:9 frame is proportionally scaled and never cropped.
 filt=['scale=1120:630:force_original_aspect_ratio=decrease','pad=1280:720:(ow-iw)/2:42:color=0x111820','setsar=1','fps=30','drawbox=x=0:y=0:w=iw:h=40:color=0x102437:t=fill','drawbox=x=0:y=40:w=iw:h=2:color=0x53c9d2:t=fill','drawbox=x=0:y=672:w=iw:h=48:color=0x102437:t=fill']
 def txt(id,t,sz,xx,yy,col='white',b=False,enable=None):
  p=P/(id+'.txt');p.write_text(t)
  v=f"drawtext=fontfile={bold if b else font}:textfile={p}:fontsize={sz}:fontcolor={col}:x='{xx}':y='{yy}'"
  if enable:v+=f":enable='{enable}'"
  filt.append(v)
 txt('head','DERİN DENİZ  |  BİLİM VE DOĞA',22,28,8,'0x87e1e6',True)
 txt('part',f'BELGESEL  •  BÖLÜM {D["part"]}/4',22,'w-tw-28',8,'white',True)
 for k,b in enumerate(D['blocks'][index*4:index*4+4]):
  txt(f'ch{index}{k}',b['title'],24,26,674,'white',True,f'between(t,{60*k},{60*(k+1)-.001})')
 txt(f'cred{index}',f'NOAA Ocean Exploration · Windows to the Deep 2021 · Dalış {x["dive"]} · {x["dateTR"]} · Gerçek arşiv kaydı / Kamu malı',16,26,701,'0xc0d1db')
 out=P/f'v{index}.mp4'
 run(['ffmpeg','-nostdin','-v','error','-y','-ss',str(x['startSeconds']),'-i',x['file'],'-map','0:v:0','-an','-t','240','-frames:v','7200','-vf',','.join(filt)+',format=yuv420p','-c:v','libx264','-preset','veryfast','-crf','25','-maxrate','480k','-bufsize','1100k','-g','60','-keyint_min','30','-sc_threshold','0','-profile:v','main','-level','3.1','-pix_fmt','yuv420p','-threads','3','-movflags','+faststart',out])
 v=probe(out)['streams'][0];assert v['avg_frame_rate']=='30/1' and int(v['nb_frames'])==7200 and float(v['duration'])==240,(v['duration'],v['nb_frames'],v['avg_frame_rate'])
 return out
def wave_read(f):
 with wave.open(str(f),'rb') as w:
  assert w.getframerate()==48000 and w.getnchannels()==1 and w.getsampwidth()==2
  return w.readframes(w.getnframes())
def audio():
 sr=48000;whole=bytearray(480*sr*2);stats=[]
 for i,b in enumerate(D['blocks']):
  f=P/'voices'/(b['name']+'.wav');a=wave_read(f);d=len(a)/(sr*2);speed=max(1,d/58.2)
  assert speed<=1.2,(b['name'],d,speed)
  if speed>1:
   tmp=P/(b['name']+'-paced.wav')
   run(['ffmpeg','-nostdin','-v','error','-y','-i',f,'-af',f'atempo={speed:.6f}','-ac','1','-ar','48000','-c:a','pcm_s16le',tmp])
   a=wave_read(tmp)
  d2=len(a)/(sr*2)
  assert d2<=59,(b['name'],d2)
  start=int((60*i+.5)*sr)*2;end=start+len(a);assert end<60*(i+1)*sr*2
  whole[start:end]=a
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
 files=[video(x,i) for i,x in enumerate(D['assets'])]
 (P/'concat.txt').write_text("file 'v0.mp4'\nduration 240\nfile 'v1.mp4'\nduration 240\n")
 out=P/'out';out.mkdir(exist_ok=True)
 voice,voiceStats=audio();target=out/D['output']
 # Fixed two-pass gain, no dynamic loudnorm. First compress and measure an actual stereo PCM signal.
 base=P/'master.wav'
 pre='highpass=f=55,lowpass=f=13000,acompressor=threshold=0.055:ratio=5:attack=8:release=110:makeup=1,aformat=channel_layouts=stereo'
 run(['ffmpeg','-nostdin','-v','error','-y','-i',voice,'-af',pre,'-c:a','pcm_s24le','-ar','48000','-ac','2',base])
 g=10**((-16.5-levels(base)['integratedLUFS'])/20)
 for lim in [.32,.27,.23,.19]:
  af=f'volume={g:.6f},aresample=192000,alimiter=limit={lim}:attack=5:release=80:level=false:latency=true,aresample=48000,apad=whole_dur=480,atrim=duration=480'
  run(['ffmpeg','-nostdin','-v','error','-y','-f','concat','-safe','0','-i','concat.txt','-i',base,'-map','0:v:0','-map','1:a:0','-t','480','-c:v','copy','-af',af,'-c:a','aac','-b:a','128k','-ar','48000','-ac','2','-movflags','+faststart',target])
  l=levels(target);print('FINAL LEVELS',l,flush=True)
  if -19.5<=l['integratedLUFS']<=-14.5 and l['truePeakDBTP']<=-1:break
  if l['integratedLUFS']< -19.5:g*=10**((-16.5-l['integratedLUFS'])/20)
 else:raise ValueError(f'loudness out of range {l}')
 run(['ffmpeg','-nostdin','-v','error','-xerror','-threads','2','-i',target,'-map','0:v:0','-map','0:a:0','-f','null','-'])
 p=probe(target);v,a=p['streams']
 assert v['codec_name']=='h264' and v['width']==1280 and v['height']==720 and v['avg_frame_rate']=='30/1' and int(v['nb_frames'])==14400,v
 assert a['codec_name']=='aac' and a['sample_rate']=='48000' and a['channels']==2
 assert abs(float(v['duration'])-480)<.05 and abs(float(a['duration'])-480)<.05
 assert target.stat().st_size<75000000
 meta={'title':D['title'],'part':D['part'],'file':target.name,'durationSeconds':float(p['format']['duration']),'sizeBytes':target.stat().st_size,'sha256':sha(target),'format':'H264 1280x720 30fps AAC 48k stereo','fullDecodePassed':True,'frames':int(v['nb_frames']),'loudness':l,'sourceAudioUsed':False,'voiceSeconds':round(sum(x['seconds'] for x in voiceStats),2),'visualSourceSeconds':480,'sourceCount':2}
 rights={'license':'Public domain; NOAA Ocean Exploration, Windows to the Deep 2021. NOAA official permission for all expedition video with credit.','rightsURL':'https://oceanexplorer.noaa.gov/expedition-ex2107-media-resources/','sourceCitation':'NOAA Ocean Exploration, Windows to the Deep 2021 (EX2107).','creditOnScreen':True,'assets':D['assets'],'factSources':D['factSources'],'audio':'Original Turkish narrative and offline EMA single female synthetic voice only, no source audio or music. Narrative pauses preserve time to observe the genuine raw underwater footage.','sequence':D['blocks'],'voiceStats':voiceStats,'visualTreatment':'Original unedited-recording camera footage; 20–260 s selected from each unique source. Proportional scale, documentary captions; no identification of specific organisms in individual frames unless verified.'}
 (out/'qa.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n');(out/'rights.json').write_text(json.dumps(rights,ensure_ascii=False,indent=2)+'\n');(out/'manifest.sha256').write_text(meta['sha256']+'  '+target.name+'\n')

 # Separate condensed 385-second slot edition; omit a coherent optional chapter,
 # retain complete speech, and trim only remaining quiet footage tails.
 slots=[0,1,3,4,5,6,7]; n=11550
 mins={i:math.ceil((voiceStats[i]['seconds']+.9)*30) for i in slots}
 assert sum(mins.values())<=n<=len(slots)*1800,mins
 lengths=mins.copy()
 while sum(lengths.values())<n:
  for i in slots:
   if lengths[i]<1800 and sum(lengths.values())<n:lengths[i]+=1
 filters=['[0:v]split=7'+''.join(f'[v{i}]' for i in slots),'[1:a]asplit=7'+''.join(f'[a{i}]' for i in slots)]
 for i in slots:
  f=i*1800; e=f+lengths[i]
  filters.extend([f'[v{i}]trim=start_frame={f}:end_frame={e},setpts=PTS-STARTPTS[vx{i}]',f'[a{i}]atrim=start_sample={f*1600}:end_sample={e*1600},asetpts=PTS-STARTPTS[ax{i}]'])
 filters.append(''.join(f'[vx{i}][ax{i}]' for i in slots)+'concat=n=7:v=1:a=1[v][rawaud]')
 filters.append('[rawaud]aresample=48000,apad=whole_dur=385,atrim=duration=385[ac]')
 fp=P/'short-filter.txt';fp.write_text(';'.join(filters))
 shortv=P/'shortv.mp4';shortpcm=P/'shortpcm.wav'
 run(['ffmpeg','-nostdin','-v','error','-y','-i',target,'-i',base,'-filter_complex_script',fp,'-map','[v]','-t','385','-frames:v','11550','-c:v','libx264','-preset','veryfast','-crf','25','-maxrate','480k','-bufsize','1100k','-g','60','-keyint_min','30','-sc_threshold','0','-profile:v','main','-level','3.1','-pix_fmt','yuv420p','-threads','3',shortv,'-map','[ac]','-t','385','-c:a','pcm_s24le','-ar','48000','-ac','2',shortpcm])
 shorts=out/'short';shorts.mkdir(exist_ok=True);st=shorts/'derin-deniz-p4-385s.mp4'
 g=10**((-16.5-levels(shortpcm)['integratedLUFS'])/20)
 for lim in [.32,.27,.23,.19]:
  af=f'volume={g:.6f},aresample=192000,alimiter=limit={lim}:attack=5:release=80:level=false:latency=true,aresample=48000,apad=whole_dur=385,atrim=duration=385'
  run(['ffmpeg','-nostdin','-v','error','-y','-i',shortv,'-i',shortpcm,'-map','0:v','-map','1:a','-t','385','-c:v','copy','-af',af,'-c:a','aac','-b:a','128k','-ar','48000','-ac','2','-movflags','+faststart',st])
  sl=levels(st);print('SHORT LEVELS',sl,flush=True)
  if -19.5<=sl['integratedLUFS']<=-14.5 and sl['truePeakDBTP']<=-1:break
  if sl['integratedLUFS']< -19.5:g*=10**((-16.5-sl['integratedLUFS'])/20)
 else:raise ValueError(f'short loudness out of range {sl}')
 run(['ffmpeg','-nostdin','-v','error','-xerror','-threads','2','-i',st,'-map','0:v','-map','0:a','-f','null','-'])
 ps=probe(st);vs,as_=ps['streams']
 assert int(vs['nb_frames'])==11550 and vs['avg_frame_rate']=='30/1' and vs['width']==1280 and vs['height']==720,vs
 assert abs(float(vs['duration'])-385)<.05 and abs(float(as_['duration'])-385)<.05
 assert as_['codec_name']=='aac' and as_['sample_rate']=='48000' and as_['channels']==2
 q=dict(meta,file=st.name,sizeBytes=st.stat().st_size,sha256=sha(st),durationSeconds=float(ps['format']['duration']),frames=11550,loudness=sl,voiceSeconds=round(sum(voiceStats[i]['seconds'] for i in slots),2),visualSourceSeconds=385,edition='385 second condensed',retainedSlots=slots,retainedFrames=lengths)
 rr=dict(rights,edition='385 second condensed; one optional standalone subchapter omitted and quiet footage tails trimmed, no speech shortened',sequence=[D['blocks'][i] for i in slots],voiceStats=[voiceStats[i] for i in slots],retainedFrames=lengths)
 (shorts/'qa.json').write_text(json.dumps(q,ensure_ascii=False,indent=2)+'\n');(shorts/'rights.json').write_text(json.dumps(rr,ensure_ascii=False,indent=2)+'\n');(shorts/'manifest.sha256').write_text(q['sha256']+'  '+st.name+'\n')
 print('SHORT QA PASS',json.dumps(q,ensure_ascii=False),flush=True)
 print('OCEAN QA PASS',json.dumps(meta,ensure_ascii=False),flush=True)
if __name__=='__main__':main()
