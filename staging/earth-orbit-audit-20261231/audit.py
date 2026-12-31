"""Audit original photo-only NASA sequences, no music, no sound tracks."""
import concurrent.futures, pathlib, hashlib, json, subprocess, re
P=pathlib.Path(__file__).resolve().parent; D=json.loads((P/'assets.json').read_text()); tmp=pathlib.Path('/tmp/earth-audit');tmp.mkdir(exist_ok=True);out=P/'audit';out.mkdir(exist_ok=True)
def run(c): subprocess.run(list(map(str,c)),check=True)
def probe(f):return json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_name,codec_type,width,height,avg_frame_rate,nb_frames,duration:format=duration,size','-of','json',str(f)]))
def audit(x):
 f=tmp/x['file']; run(['curl','-fsSL','--retry','2','--max-time','300',x['url'],'-o',f])
 d=probe(f); assert len(d['streams'])==1 and d['streams'][0]['codec_type']=='video',('not raw video only',x['file'],d)
 v=d['streams'][0];dur=float(d['format']['duration'])
 assert abs(int(v['nb_frames'])-x['declaredFrames'])<=1,(x['file'],v)
 assert dur>60
 h=hashlib.file_digest(open(f,'rb'),'sha256').hexdigest()
 for i,k in enumerate([.05,.25,.45,.65,.85,.95]):
  p=out/(x['id']+f'_{i}.jpg')
  run(['ffmpeg','-nostdin','-v','error','-threads','1','-ss',str(dur*k),'-i',f,'-frames:v','1','-vf','scale=320:180:force_original_aspect_ratio=decrease,pad=320:180:(ow-iw)/2:(oh-ih)/2','-q:v','4','-y',p])
 # No full source decode needed at audit (all final selected intervals render and decode). Source metadata and digest pinned.
 meta=dict(x,sha256=h,sizeBytes=f.stat().st_size,durationSeconds=dur,video=v,audioStreams=0)
 f.unlink(); print('SOURCE VERIFIED',json.dumps(meta),flush=True)
 return meta
def tryone(x):
 try:return audit(x)
 except Exception as e:print('SOURCE REJECTED',x['id'],repr(e),flush=True);return None
with concurrent.futures.ThreadPoolExecutor(max_workers=3) as e: results=[x for x in e.map(tryone,D) if x is not None]
(out/'assets-verified.json').write_text(json.dumps(results,indent=2)+'\n')
print('TOTAL SOURCE SEC',sum(x['durationSeconds'] for x in results))
