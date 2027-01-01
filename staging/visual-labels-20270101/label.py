import pathlib,json,hashlib,subprocess,sys,urllib.request as u,re
p=pathlib.Path(sys.argv[1]);p.mkdir(parents=True,exist_ok=True);sec=sys.argv[2]
data=json.loads(pathlib.Path(sys.argv[3]).read_text())[sec];b=data['url']
for f in ['programme.mp4','qa.json','rights.json','feed.json','motion-audit.json','script.md']:
 u.urlretrieve(b+f,p/('original.mp4' if f=='programme.mp4' else f))
q=json.loads((p/'qa.json').read_text());assert hashlib.sha256((p/'original.mp4').read_bytes()).hexdigest()==data['sha']==q['sha256']
motion=json.loads((p/'motion-audit.json').read_text());n=0;intervals={}
for a in motion:
 ph=a.get('audit',{}).get('photo')
 if a.get('audit',{}).get('visual')=='photo':
  label='TEMSİLİ GÖRSEL' if ph in data['representative'] else 'ARŞİV'
  intervals.setdefault(label,[]).append([n,n+a['frames']-1,ph])
 n+=a['frames']
assert n==q['frames']
filters=[]
for label,segments in intervals.items():
 enable='+'.join(f'between(n,{x},{y})' for x,y,_ in segments)
 filters.append("drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf:text='"+label+"':x=w-tw-42:y=23:fontsize=26:fontcolor=white:box=1:boxcolor=black@0.87:boxborderw=9:enable='"+enable+"'")
output=p/'programme.mp4'
subprocess.run(['ffmpeg','-nostdin','-v','error','-y','-i',str(p/'original.mp4'),'-vf',','.join(filters),'-map','0:v','-map','0:a','-c:v','libx264','-preset','veryfast','-crf','18','-pix_fmt','yuv420p','-g','60','-bf','0','-threads','3','-c:a','copy','-movflags','+faststart',str(output)],check=True)
meta=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(output)]))
v=next(s for s in meta['streams'] if s['codec_type']=='video');assert int(v['nb_frames'])==n
result=subprocess.run(['ffmpeg','-hide_banner','-xerror','-i',str(output),'-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True,check=True).stderr.split('Summary:')[-1]
l=float(re.search(r'I:\s+(-?[\d.]+) LUFS',result).group(1));tp=float(re.search(r'Peak:\s+(-?[\d.]+) dBFS',result).group(1));assert -20<=l<=-15 and tp<=-2
# Audio packets unchanged; verify extracted AAC hash.
def ah(path):
 return subprocess.check_output(['ffmpeg','-v','error','-i',str(path),'-vn','-c:a','copy','-f','hash','-hash','sha256','-']).decode().strip()
assert ah(output)==ah(p/'original.mp4')
q.update(sha256=hashlib.sha256(output.read_bytes()).hexdigest(),bytes=output.stat().st_size,duration=float(meta['format']['duration']),frames=n,lufs=l,truePeakDBTP=tp,fullDecodePassed=True,visualLabels=intervals,originalSHA=data['sha'],audioPreserved=True)
(p/'qa.json').write_text(json.dumps(q,ensure_ascii=False,indent=2))
rights=json.loads((p/'rights.json').read_text());rights['visualLabels']=intervals;rights['priorVersion']=b+'programme.mp4';(p/'rights.json').write_text(json.dumps(rights,ensure_ascii=False,indent=2))
(p/'original.mp4').unlink()
print(q)
