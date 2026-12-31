"""Optional illustrated edition: keep original Turkish audio packet stream bit-identical."""
import hashlib, pathlib, json, subprocess, shutil, os, re, sys
P=pathlib.Path(__file__).resolve().parent;os.chdir(P);D=json.loads((P/'photos.json').read_text());src=pathlib.Path(sys.argv[1]);src_rights=pathlib.Path(sys.argv[2]);src_qa=D['source']['qa']
def sha(f):
 with open(f,'rb') as o:return hashlib.file_digest(o,'sha256').hexdigest()
def run(c,**kw):subprocess.run(list(map(str,c)),check=True,**kw)
def ffprobe(f):return json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(f)]))
def audio_hash(f):return subprocess.check_output(['ffmpeg','-nostdin','-v','error','-i',str(f),'-map','0:a:0','-c','copy','-f','hash','-hash','sha256','-'],text=True).strip()
assert src.stat().st_size==src_qa['sizeBytes'] and sha(src)==src_qa['sha256']
font='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';bold='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
for i,x in enumerate(D['photos']):
 f=P/(x['id']+'.jpg');run(['curl','-fsSL','--max-time','180',x['url'],'-o',f])
 assert f.stat().st_size==x['sizeBytes'] and sha(f)==x['sha256'],x['id']
 v=ffprobe(f)['streams'][0];assert v['width']==x['width'] and v['height']==x['height']
 c1=P/f'pcredit{i}.txt';c1.write_text('Image courtesy of the Earth Science and Remote Sensing Unit, NASA Johnson Space Center  |  eol.jsc.nasa.gov')
 c2=P/f'pcaption{i}.txt';c2.write_text(f"ARŞİV FOTOĞRAFI  •  {x['label']}  |  {x['capture']}  |  {x['mission']}-E-{x['frame']}")
 fc='[0:v]split=2[bg][fg];[bg]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,boxblur=18:8[background];[fg]scale=1280:720:force_original_aspect_ratio=decrease[foreground];[background][foreground]overlay=(W-w)/2:(H-h)/2:shortest=1,setsar=1,format=yuv420p,drawbox=x=0:y=670:w=iw:h=50:color=black@0.66:t=fill,drawtext=fontfile='+font+':textfile='+str(c1)+':fontsize=15:fontcolor=white:x=18:y=674,drawtext=fontfile='+bold+':textfile='+str(c2)+':fontsize=19:fontcolor=white:x=18:y=695[v]'
 run(['ffmpeg','-nostdin','-v','error','-y','-i',f,'-filter_complex_threads','2','-filter_complex',fc,'-map','[v]','-frames:v','1','-threads','2',P/f'photo{i}.png'])
out=P/'out';out.mkdir(exist_ok=True);target=out/'yeryuzu-yorungeden-p3-yeryuzu-fotograflari.mp4'
args=['ffmpeg','-nostdin','-v','error','-y','-i',src]
for i,x in enumerate(D['photos']):args+=['-i',P/f'photo{i}.png']
parts=[];last='0:v'
for i,x in enumerate(D['photos']):
 end=x['start']+x['seconds'];label=f'v{i}';parts.append(f"[{last}][{i+1}:v]overlay=eof_action=repeat:repeatlast=1:enable='gte(t,{x['start']})*lt(t,{end})'[{label}]");last=label
args+=['-filter_complex_threads','2','-filter_complex',';'.join(parts),'-map',f'[{last}]','-map','0:a:0','-frames:v','16200','-t','540','-c:v','libx264','-preset','veryfast','-crf','23','-maxrate','800k','-bufsize','1600k','-g','60','-keyint_min','30','-sc_threshold','0','-profile:v','main','-level','3.1','-pix_fmt','yuv420p','-threads','3','-c:a','copy','-movflags','+faststart',target]
run(args)
assert audio_hash(target)==audio_hash(src),(audio_hash(target),audio_hash(src))
run(['ffmpeg','-nostdin','-v','error','-xerror','-threads','2','-i',target,'-map','0:v:0','-map','0:a:0','-f','null','-'])
p=ffprobe(target);v,a=p['streams'];assert v['width']==1280 and v['height']==720 and v['avg_frame_rate']=='30/1' and int(v['nb_frames'])==16200 and float(v['duration'])==540
assert a['sample_rate']=='48000' and a['channels']==2 and float(a['duration'])==540
assert target.stat().st_size<75000000
q=dict(src_qa,file=target.name,sizeBytes=target.stat().st_size,sha256=sha(target),audioPacketHash=audio_hash(target),sourceAudioPacketHash=audio_hash(src),edition='Illustrated archive photographs; five distinct 24-second historical photographs matched to educational narration; original audio untouched',visualSourceSeconds=420,archivalPhotoSeconds=120,sourceCount=src_qa['sourceCount']+5)
rr=json.loads(src_rights.read_text());rr['originalEdition']={'sha256':src_qa['sha256'],'commit':D['source']['sha']};rr['archivalPhotos']=D['photos'];rr['factSources']+=list(x['factPage'] for x in D['photos']);rr['visualTreatment']='420 seconds of original unmodified 2026 photo-time-lapse motion footage, plus five distinct 24-second unannotated NASA original archival photographs (120 seconds total) dated and labelled. Original narration and timing preserved exactly, entire source frame proportionally fitted.'
(out/'qa.json').write_text(json.dumps(q,ensure_ascii=False,indent=2)+'\n');(out/'rights.json').write_text(json.dumps(rr,ensure_ascii=False,indent=2)+'\n');(out/'manifest.sha256').write_text(q['sha256']+'  '+target.name+'\n')
for i,x in enumerate(D['photos']):run(['ffmpeg','-nostdin','-v','error','-ss',str(x['start']+12),'-i',target,'-frames:v','1','-vf','scale=640:360','-q:v','3','-y',out/f'preview{i}.jpg'])
print('ILLUSTRATED QA PASS',json.dumps(q,ensure_ascii=False),flush=True)
