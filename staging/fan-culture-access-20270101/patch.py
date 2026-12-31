import os,sys,pathlib,json,urllib.request,subprocess,hashlib,re,math
from PIL import Image,ImageDraw,ImageFont
P=pathlib.Path('.');base='https://raw.githubusercontent.com/mhzpgv7cy9-ops/Kayal-o-lu-/'+sys.argv[1]+'/staging/fan-culture-20270101/part-05/'
for n in ('programme.mp4','qa.json','rights.json','shot-manifest.json','script-tr.md'):
 with urllib.request.urlopen(base+n,timeout=180) as f:(P/('old-'+n)).write_bytes(f.read())
qa=json.loads((P/'old-qa.json').read_text());rights=json.loads((P/'old-rights.json').read_text());rows=json.loads((P/'old-shot-manifest.json').read_text())
assert hashlib.sha256((P/'old-programme.mp4').read_bytes()).hexdigest()==qa['sha256']
def run(args,**kw):return subprocess.run(args,check=True,**kw)
def ff(args,**kw):return run(['ffmpeg','-nostdin','-v','error','-y']+args,**kw)
start=0;donor=None;replace_idx=None;begin=end=None
for i,row in enumerate(rows):
 if row['id']=='05-06' and donor is None:donor=start+row['frames']//2
 if row['scene']==3 and row['id']=='05-01':replace_idx=i;begin=start;end=start+row['frames']
 start+=row['frames']
assert donor is not None and begin is not None and end>begin and start==qa['frames']
ff(['-i','old-programme.mp4','-vf',f"select=eq(n\\,{donor})",'-frames:v','1','donor.png'])
filter=f"[0:v]split=2[a][b];[a]trim=end_frame={begin},setpts=PTS-STARTPTS[first];[b]trim=start_frame={end},setpts=PTS-STARTPTS[last];[1:v]trim=end_frame={end-begin},setpts=PTS-STARTPTS,format=yuv420p[insert];[first][insert][last]concat=n=3:v=1:a=0[v]"
ff(['-i','old-programme.mp4','-loop','1','-framerate','30','-i','donor.png','-filter_complex_threads','2','-filter_complex',filter,'-map','[v]','-map','0:a:0','-fps_mode','cfr','-r','30','-frames:v',str(qa['frames']),'-c:v','libx264','-preset','veryfast','-threads','4','-crf','21','-maxrate','850k','-bufsize','1700k','-pix_fmt','yuv420p','-g','60','-keyint_min','60','-sc_threshold','0','-video_track_timescale','90000','-c:a','copy','-movflags','+faststart','programme.mp4'])
def audiohash(n):
 return run(['ffmpeg','-nostdin','-v','error','-i',n,'-map','0:a','-c','copy','-f','hash','-hash','sha256','-'],capture_output=True,text=True).stdout.strip()
a1=audiohash('old-programme.mp4');a2=audiohash('programme.mp4');assert a1==a2
run(['ffmpeg','-nostdin','-v','error','-xerror','-threads','2','-i','programme.mp4','-map','0:v','-map','0:a','-f','null','-'])
pr=json.loads(run(['ffprobe','-v','error','-show_streams','-show_format','-of','json','programme.mp4'],capture_output=True,text=True).stdout);v,a=pr['streams'];assert int(v['nb_frames'])==qa['frames'] and v['width']==1280 and v['height']==720 and v['avg_frame_rate']=='30/1' and v['codec_name']=='h264';assert a['codec_name']=='aac' and a['sample_rate']=='48000' and a['channels']==2
assert abs(float(a['duration'])-float(v['duration']))<.1 and (P/'programme.mp4').stat().st_size<95_000_000
rows[replace_idx]['id']='05-06';rows[replace_idx]['reason']='Editorial alignment: actual Japan National Stadium wheelchair view during explicit spoken reference, intact original CC BY 4.0 attribution.'
rights['editorialRevision']='Licensed 05-06 real Japan National Stadium wheelchair area appears at spoken reference, unchanged source credit. Previous original audio bitstream preserved. No added media or music.'
qa.update({'bytes':(P/'programme.mp4').stat().st_size,'sha256':hashlib.sha256((P/'programme.mp4').read_bytes()).hexdigest(),'audioPacketHashUnchanged':a1,'preciseJapanPhotoFrameRange':[begin,end],'fullDecodePassed':True})
(P/'qa.json').write_text(json.dumps(qa,ensure_ascii=False,indent=2));(P/'rights.json').write_text(json.dumps(rights,ensure_ascii=False,indent=2));(P/'shot-manifest.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2));(P/'probe.json').write_text(json.dumps(pr,indent=2));(P/'script-tr.md').write_bytes((P/'old-script-tr.md').read_bytes())
idx=0;nums=[]
for r in rows:nums.append(idx+r['frames']//2);idx+=r['frames']
ff(['-i','programme.mp4','-vf','select='+ '+'.join(f'eq(n\\,{n})' for n in nums),'-fps_mode','vfr','mid-%03d.jpg'])
ss=Image.new('RGB',(1280,math.ceil(len(nums)/5)*163),(14,20,28));d=ImageDraw.Draw(ss)
for i,r in enumerate(rows):
 im=Image.open(f'mid-{i+1:03}.jpg').resize((256,144));x=i%5*256;y=i//5*163;ss.paste(im,(x,y));d.text((x+4,y+146),r['id']+' scene '+str(r['scene']),font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',12),fill='white')
ss.save('contact.jpg',quality=86);print('ACCESSIBILITY_EXACT_ALIGNMENT_QA',qa)
