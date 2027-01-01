import hashlib,urllib.request,subprocess as sp,json,pathlib as p,re
base='https://raw.githubusercontent.com/mhzpgv7cy9-ops/Kayal-o-lu-/7c31aea6101d1cad39d620c392701d807d9a0152/staging/cartoon-20270101/'
for f in ('programme.mp4','rights.json'):
 with urllib.request.urlopen(base+f,timeout=120) as s:p.Path(f).write_bytes(s.read())
assert hashlib.sha256(p.Path('programme.mp4').read_bytes()).hexdigest()=='35c79bfdda7818a8945ad130fa47d26022af2460573cda01ecc564bad6fa1edd'
def run(a):sp.run(a,check=True)
def probe(f):return json.loads(sp.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',f]))
out=[]
for i,(start,count) in enumerate([(0,2880),(2880,6388),(9268,3125)],1):
 # Exact CFR frame boundaries; no loss of content. Each film retains opening title and credits.
 path=f'part-{i:02}.mp4'; dur=count/30
 run(['ffmpeg','-nostdin','-v','error','-xerror','-ss',str(start/30),'-i','programme.mp4','-t',f'{dur:.7f}','-map','0:v','-map','0:a','-c:v','libx264','-preset','fast','-crf','26','-maxrate','650k','-bufsize','1300k','-r','30','-g','60','-keyint_min','60','-sc_threshold','0','-pix_fmt','yuv420p','-c:a','aac','-b:a','128k','-ar','48000','-ac','2','-movflags','+faststart','-threads','2','-y',path])
 q=probe(path); v,a=q['streams']; assert v['codec_name']=='h264' and v['width']==1280 and v['height']==720 and v['r_frame_rate']=='30/1' and a['codec_name']=='aac' and a['sample_rate']=='48000' and a['channels']==2
 assert abs(int(v['nb_frames'])-count)<=1,(v['nb_frames'],count)
 z=sp.run(['ffmpeg','-v','info','-xerror','-threads','2','-i',path,'-map','0:v','-map','0:a','-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True,check=True).stderr.rsplit('Summary:',1)[-1]
 l=float(re.search(r'I:\s+(-?[\d.]+) LUFS',z).group(1));t=float(re.search(r'Peak:\s+(-?[\d.]+) dBFS',z).group(1));assert -22<=l<=-15 and t<=-2
 out.append(dict(file=path,bytes=p.Path(path).stat().st_size,sha256=hashlib.sha256(p.Path(path).read_bytes()).hexdigest(),duration=float(q['format']['duration']),frames=int(v['nb_frames']),lufs=l,truePeakDBTP=t,fullDecodePassed=True))
assert sum(r['bytes'] for r in out)<41354850
p.Path('qa.json').write_text(json.dumps(out,indent=2))
rights=json.loads(p.Path('rights.json').read_text());rights['edits']+=' Split into three separate films, low-bandwidth 720p30 encoding. Existing original soundtrack and credits retained.';rights['originalProgrammeSHA256']='35c79bfdda7818a8945ad130fa47d26022af2460573cda01ecc564bad6fa1edd';p.Path('rights.json').write_text(json.dumps(rights,indent=2,ensure_ascii=False));print(out)
