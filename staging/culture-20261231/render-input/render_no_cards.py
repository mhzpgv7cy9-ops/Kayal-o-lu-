import json,subprocess,hashlib,sys,time,math,os
from pathlib import Path
import numpy as np
B=Path(__file__).resolve().parent; led=json.loads((B/'Kultur-Sanat-31-Aralik-Senaryo-Kaynak.json').read_text());C=B/'nocards'
def sha(p):
 h=hashlib.sha256()
 with p.open('rb') as f:
  for b in iter(lambda:f.read(1048576),b''):h.update(b)
 return h.hexdigest()
def probe(p):return json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(p)]))
def audio_hash(p):
 return subprocess.check_output(['ffmpeg','-nostdin','-v','error','-i',str(p),'-map','0:a:0','-c','copy','-f','hash','-hash','sha256','-']).decode().strip()
def run(*a,**kw):return subprocess.run(a,check=True,**kw)
for n in map(int,sys.argv[1:] or ['2','1','3']):
 c=led['chapters'][n-1];d=c['duration'];N=d*30;old=B/f'chapter{n}-ready.m4a';src=B/(c['stem']+'.ogv');assert sha(src)==c['source']['sha256'];assert old.is_file()
 audio_expected={1:'SHA256=13a579747b61fe493c88904adf3b9a052d10631849f7e53c2b61f04231c2a64d',3:'SHA256=f95bf47e8778ae4e2cdbbfe05fd884f356ca2dee323682652905911143b9dfc7'};assert audio_hash(old)==audio_expected[n]
 prior_mp4={1:'df6f065a3d08bafb8bcb0b5bf6898181f30cd155e43e75929c374f0c521950c1',3:'b88d9950367d731cc67b4e15af040829413ae72de5d06d98c6aa4d51d475c32a'}
 cfg=C/f'cards-{n:02d}.json'
 while not cfg.exists():time.sleep(10)
 edit=json.loads(cfg.read_text());assert edit['duration']==d
 cards=edit['cards'];card_mask=np.zeros(N,bool)
 for i,z in enumerate(cards):
  a,b=z['a'],z['b'];assert 0<=a<b<=N and (i==0 or a>=cards[i-1]['b']);card_mask[a:b]=True
 for z in cards:
  if z['mode']=='motion':
   assert z['sourceA']>=0 and z['sourceB']<=N and z['sourceB']-z['sourceA']>=z['b']-z['a'] and not card_mask[z['sourceA']:z['sourceB']].any()
  else:assert not card_mask[z['sourceFrame']]
 out=C/f'culture-final-part-{n:02d}.mp4';v=C/f'culture-nocards-video-{n:02d}.mp4';r=C/f'raw-{n:02d}.gray'
 if not (v.exists() and (C/f'video-{n:02d}.done').exists()):
  st=next(s for s in probe(src)['streams'] if s['codec_type']=='video');w,h=st['width'],st['height']
  # Decode the exact source once, sequentially, at native source size. The grayscale preservation
  # removes seek/chroma artifacts without changing archival image luminance. No modern audio.
  if not r.exists() or r.stat().st_size!=N*w*h:
   print('RAW_START',n,w,h,N,flush=True)
   run('ffmpeg','-nostdin','-hide_banner','-v','error','-y','-threads','1','-i',str(src),'-map','0:v:0','-an','-vf','fps=30,format=gray','-t',str(d),'-pix_fmt','gray','-f','rawvideo',str(r))
   assert r.stat().st_size==N*w*h,(r.stat().st_size,N*w*h)
  print('SOURCE_RAW_PASS',n,r.stat().st_size,len(cards),flush=True)
  data=np.memmap(r,dtype=np.uint8,mode='r',shape=(N,h,w));byframe=np.full(N,-1,dtype=np.int16)
  for j,z in enumerate(cards):byframe[z['a']:z['b']]=j
  # The fill uses a small blurred copy behind the intact unscaled-ratio center, so no black side bars.
  vf='split=2[bg][fg];[bg]scale=160:90:force_original_aspect_ratio=increase,crop=160:90,boxblur=6:2,eq=contrast=0.66:brightness=-0.10,scale=1280:720[fill];[fg]scale=1280:720:force_original_aspect_ratio=decrease:force_divisible_by=2[front];[fill][front]overlay=(W-w)/2:(H-h)/2,setsar=1[out]'
  cmd=['ffmpeg','-nostdin','-v','error','-y','-f','rawvideo','-pix_fmt','gray','-s',f'{w}x{h}','-r','30','-i','-','-filter_complex_threads','1','-filter_complex',vf,'-map','[out]','-an','-c:v','libx264','-threads','2','-preset','veryfast','-pix_fmt','yuv420p','-g','60','-keyint_min','60','-sc_threshold','0','-crf','22','-maxrate','600k','-bufsize','1200k','-movflags','+faststart',str(v)]
  ff=subprocess.Popen(cmd,stdin=subprocess.PIPE)
  print('NOCARDS_VIDEO_START',n,d,flush=True)
  for i in range(N):
   j=byframe[i]
   if j<0:frame=data[i]
   else:
    z=cards[j];a,b=z['a'],z['b'];k=i-a
    idx=z['sourceA']+k if z['mode']=='motion' else z['sourceFrame'];assert not card_mask[idx]
    frame=data[idx].astype(np.float32)
    # Crossfade with actual adjacent image frames only; never blend any card text.
    if a>0 and k<6:
     alpha=(k+1)/7;frame=(1-alpha)*data[a-1]+alpha*frame
    if b<N and b-1-i<6:
     alpha=(b-i)/7;frame=alpha*frame+(1-alpha)*data[b]
    frame=np.rint(frame).astype(np.uint8)
   ff.stdin.write(frame.tobytes())
  ff.stdin.close();assert ff.wait()==0;del data;r.unlink();p=probe(v);assert abs(float(p['format']['duration'])-d)<.1 and int(p['streams'][0]['nb_frames'])==N
  (C/f'video-{n:02d}.done').touch();print('NOCARDS_VIDEO_PASS',n,v.stat().st_size,d,sha(v),flush=True)
 run('ffmpeg','-nostdin','-v','error','-y','-i',str(v),'-i',str(old),'-map','0:v:0','-map','1:a:0','-c','copy','-t',str(d),'-movflags','+faststart',str(out))
 o=probe(out);vs,au=o['streams'];assert vs['codec_name']=='h264' and vs['width']==1280 and vs['height']==720 and vs['avg_frame_rate']=='30/1';assert au['codec_name']=='aac' and au['sample_rate']=='48000' and au['channels']==2;assert abs(float(o['format']['duration'])-d)<.1 and out.stat().st_size<90000000
 assert audio_hash(out)==audio_hash(old),(audio_hash(out),audio_hash(old))
 run('ffmpeg','-nostdin','-v','error','-xerror','-threads','1','-i',str(out),'-map','0:v','-map','0:a','-f','null','-')
 qa={'title':c['title'],'durationSeconds':d,'actualDuration':float(o['format']['duration']),'frames':int(vs['nb_frames']),'bytes':out.stat().st_size,'sha256':sha(out),'source':c['source'],'audioPreservedFrom':prior_mp4[n],'extractedAudioInputSHA256':sha(old),'audioPacketSHA256':audio_hash(out),'fullDecodePassed':True,'format':'1280x720 H264 30fps AAC 48k stereo','edits':'Clean archive footage only, removed all added titles/borders/logo and all visually verified full-frame source intertitle cards. Replaced card frames only with nearby actual frame or recorded motion from same source, gentle 6-frame crossfade; no events fabricated. Intact original 4:3 center with low contrast blurred fill from same image, no distortion. Original source-embedded scene labels retained. Exact existing Turkish narration and original ambience AAC packets copied without re-encoding; outside TV graphics untouched.', 'cardReview':edit,'path':str(out)}
 (C/f'chapter{n}-qa.json').write_text(json.dumps(qa,ensure_ascii=False,indent=2))
 print('NOCARDS_QA_PASS',n,d,qa['bytes'],qa['sha256'],qa['audioPacketSHA256'],flush=True)
 p=C/'stage'/f'part-{n:02d}';p.mkdir(exist_ok=True);meta={k:qa[k] for k in ('bytes','sha256','durationSeconds','actualDuration','frames')};meta['chunks']=[];lines=[];t=hashlib.sha256()
 with out.open('rb') as f:
  for i,b in enumerate(iter(lambda:f.read(6240000),b'')):
   name=f'chunk-{i:02d}.bin';(p/name).write_bytes(b);h=hashlib.sha256(b).hexdigest();t.update(b);lines.append(f'{h}  {name}');meta['chunks'].append({'name':name,'bytes':len(b),'gitBlobSha':hashlib.sha1(f'blob {len(b)}\0'.encode()+b).hexdigest()})
 assert t.hexdigest()==qa['sha256']
 (p/'upload-meta.json').write_text(json.dumps(meta,indent=2));(p/'manifest.sha256').write_text(qa['sha256']+'  programme.mp4\n');(p/'chunks.sha256').write_text('\n'.join(lines)+'\n')
 (p/'rights.json').write_text(json.dumps({'programme':c['title'],'source':c['source'],'rights':c['source']['rights'],'facts':c['source']['facts'],'sourceRangeSeconds':[0,d],'edits':qa['edits'],'cardReview':edit,'audioRights':'Original Turkish EMA female synthetic narration, original locally composed ambient bed. No third-party music.','audioPacketSHA256':qa['audioPacketSHA256'],'fullDecodePassed':True,'programmeLedger':'Kultur-Sanat-31-Aralik-Senaryo-Kaynak.json'},ensure_ascii=False,indent=2))
 (p/'probe.json').write_text(json.dumps({'streams':[{k:v for k,v in z.items() if k in ('codec_name','codec_type','width','height','r_frame_rate','avg_frame_rate','sample_rate','channels','nb_frames')} for z in o['streams']],'format':{k:o['format'][k] for k in ('duration','size')}},indent=2))
 h=hashlib.sha256()
 for line in lines:
  s,name=line.split('  ');b=(p/name).read_bytes();assert hashlib.sha256(b).hexdigest()==s;h.update(b)
 assert h.hexdigest()==qa['sha256'];print('NOCARDS_STAGE_PASS',n,len(meta['chunks']),flush=True)
