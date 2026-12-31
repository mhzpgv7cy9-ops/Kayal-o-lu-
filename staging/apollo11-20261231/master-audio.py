"""Independent final audio remaster for Apollo 11. Preserves exactly all encoded video packets."""
import pathlib,sys,subprocess,json,hashlib,re
ROOT=pathlib.Path(__file__).resolve().parent
OLD_COMMIT='6d901f3e5eb571da8b8bcde1b39767997cc64f49'
INPUTS=[
 ('apollo11-part1.mp4','423d57e91f4c471bc961a3b75fa1892afe583b0d53a26284c764dfc1d83bdbb7',63355066,2.8),
 ('apollo11-part2.mp4','25810a0ccbfe5664e3f9bde3def2dc8bd3435ad18a9c99d8fdf39a10f5176a28',45880331,2.7),
 ('apollo11-part3.mp4','1bec43e35c7568eb9ef2f850de7b826ff9497cddf84a31ff0ea8a94baa9b6087',38538631,2.6)
]
def run(c):
 subprocess.run(c,check=True)
def sha256(f):
 h=hashlib.sha256()
 with open(f,'rb') as fin:
  for b in iter(lambda:fin.read(2**20),b''):h.update(b)
 return h.hexdigest()
def probe(f):
 return json.loads(subprocess.check_output(['ffprobe','-v','error','-count_packets','-show_streams','-show_format','-of','json',str(f)]))
def packet_hash(f):
 return subprocess.check_output(['ffmpeg','-nostdin','-v','error','-i',str(f),'-map','0:v:0','-c:v','copy','-f','hash','-hash','sha256','-'],text=True).strip().split('=',1)[1]
def analyze(f):
 r=subprocess.run(['ffmpeg','-nostdin','-hide_banner','-nostats','-i',str(f),'-map','0:a:0','-vn','-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True,check=True)
 t=r.stderr[r.stderr.rfind('Summary:'):]
 def num(pattern):return float(re.search(pattern,t,re.M).group(1))
 return {'integratedLUFS':num(r'^\s*I:\s*(-?\d+\.\d+) LUFS'),'loudnessRangeLU':num(r'^\s*LRA:\s*(-?\d+\.\d+) LU'),'truePeakDBTP':num(r'^\s*Peak:\s*(-?\d+\.\d+) dBFS')}
def sample_levels(f):
 r=subprocess.run(['ffmpeg','-nostdin','-hide_banner','-nostats','-i',str(f),'-map','0:a:0','-af','volumedetect','-f','null','-'],capture_output=True,text=True,check=True)
 return {k:float(re.search(k+r': (-?[0-9.]+) dB',r.stderr).group(1)) for k in ['mean_volume','max_volume']}
def main(root=ROOT):
 out=root/'mastered';out.mkdir(exist_ok=True)
 qa=json.loads((root/'qa.json').read_text());rights=json.loads((root/'rights.json').read_text())
 old={x['file']:x for x in qa['parts']}
 new=[]
 for name,sha,size,gain in INPUTS:
  i=root/name;o=out/name
  assert i.stat().st_size==size and sha256(i)==sha,name
  d=probe(i);v,a=d['streams'];vh=packet_hash(i)
  assert v['codec_name']=='h264' and v['width']==1280 and v['height']==720 and v['avg_frame_rate']=='30/1'
  assert a['codec_name']=='aac' and a['sample_rate']=='48000' and a['channels']==2
  ad=float(a['duration'])
  # 4x oversampling and latency-compensated limiting. Recheck the decoder's
  # true peak including AAC intersample overshoot; lower only limiter threshold if needed.
  for limit in [.68,.62,.56]:
   tmp=o.with_suffix('.tmp.mp4')
   f=f'aresample=192000,volume={gain:.1f}dB,alimiter=limit={limit}:attack=5:release=80:level=false:latency=true,aresample=48000,apad=whole_dur={ad:.6f},atrim=duration={ad:.6f}'
   run(['ffmpeg','-hide_banner','-loglevel','error','-nostdin','-y','-i',str(i),'-map','0:v:0','-map','0:a:0','-c:v','copy','-af',f,'-c:a','aac','-b:a','128k','-ar','48000','-ac','2','-movflags','+faststart',str(tmp)])
   levels=analyze(tmp);print(name,limit,levels,flush=True)
   if levels['truePeakDBTP']<=-1.0 and -17.0<=levels['integratedLUFS']<=-15.0:
    tmp.replace(o);break
   tmp.unlink()
  else:raise AssertionError(f'{name}: unable to meet loudness and true peak target')
  p=probe(o);v2,a2=p['streams'];vh2=packet_hash(o)
  assert vh==vh2,(name,vh,vh2)
  for field in ['codec_name','width','height','avg_frame_rate','r_frame_rate','nb_frames','nb_read_packets','duration_ts','time_base']:
   assert v[field]==v2[field],(name,field,v[field],v2[field])
  assert a2['codec_name']=='aac' and a2['sample_rate']=='48000' and a2['channels']==2
  assert abs(float(a2['duration'])-ad)<=.001,(name,ad,a2['duration'])
  assert abs(float(p['format']['duration'])-float(d['format']['duration']))<=.001
  run(['ffmpeg','-nostdin','-v','error','-xerror','-threads','2','-i',str(o),'-map','0:v:0','-map','0:a:0','-f','null','-'])
  q={**old[name],'sizeBytes':o.stat().st_size,'sha256':sha256(o),'durationSeconds':float(p['format']['duration']), 'frames':int(v2['nb_frames']), 'videoPackets':int(v2['nb_read_packets']),'videoPacketSha256':vh2,'inputSha256':sha,'videoStreamCopyIdentical':True,'audioDurationSeconds':float(a2['duration']),'videoDurationSeconds':float(v2['duration']),'audioLevels':sample_levels(o),'loudness':levels,'audioRemaster':{'gainDB':gain,'oversampleHz':192000,'limiterLinear':limit,'aacKbps':128},'fullDecodePassed':True}
  assert o.stat().st_size<95000000
  new.append(q)
  print('MASTER QA PASS',json.dumps(q,ensure_ascii=False),flush=True)
 total=sum(x['durationSeconds'] for x in new)
 assert abs(total-qa['totalSeconds'])<=.003
 (out/'qa.json').write_text(json.dumps({'totalSeconds':total,'inputCommit':OLD_COMMIT,'masteredOnlyAudio':True,'parts':new},ensure_ascii=False,indent=2)+'\n')
 rights['audioRemaster']='Voice-only audio mastered to approx -16 LUFS with 4x oversampled lookahead limiter; decoded AAC true peak <= -1 dBTP, video packet SHA256 and timing unchanged, source audio excluded; no music or third-party soundtrack.'
 rights['previousStagingCommit']=OLD_COMMIT
 (out/'rights.json').write_text(json.dumps(rights,ensure_ascii=False,indent=2)+'\n')
 (out/'manifest.sha256').write_text(''.join(x['sha256']+'  '+x['file']+'\n' for x in new))
 print('MASTER COMPLETE',total,flush=True)
if __name__=='__main__':
 main(pathlib.Path(sys.argv[1]).resolve() if len(sys.argv)>1 else ROOT)
