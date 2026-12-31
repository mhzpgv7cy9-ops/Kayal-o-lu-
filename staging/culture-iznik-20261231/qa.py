import pathlib,subprocess,json,hashlib,re,math
q=pathlib.Path('.');p=q/'programme.mp4'
def run(c,**kw):return subprocess.run(c,check=True,**kw)
run(['ffmpeg','-nostdin','-v','error','-xerror','-threads','2','-i',str(p),'-map','0:v','-map','0:a','-f','null','-'])
probe=json.loads(run(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(p)],capture_output=True,text=True).stdout)
(q/'probe.json').write_text(json.dumps(probe,indent=2));v,a=probe['streams']
print('Probe:',v['codec_name'],v['width'],v['height'],v['avg_frame_rate'],v['nb_frames'],v['duration'],a['duration'],flush=True)
assert v['codec_name']=='h264' and v['width']==1280 and v['height']==720 and v['avg_frame_rate']=='30/1'
assert a['codec_name']=='aac' and a['sample_rate']=='48000' and a['channels']==2
duration=float(probe['format']['duration']);assert 850<duration<1800,duration
assert p.stat().st_size<98000000,p.stat().st_size
frames=int(v['nb_frames']);shots=json.loads((q/'shot-manifest.json').read_text());assert frames==sum(x['frames'] for x in shots)
assert abs(float(v['duration'])-float(a['duration']))<.09
vol=run(['ffmpeg','-nostdin','-v','info','-i',str(p),'-map','0:a','-af','volumedetect','-f','null','-'],capture_output=True,text=True).stderr
(q/'audio-levels.log').write_text(vol)
levels={k:float(re.search(k+r': (-?[0-9.]+) dB',vol).group(1)) for k in ['mean_volume','max_volume']}
assert levels['mean_volume']>-30 and levels['max_volume']<=0
loud=run(['ffmpeg','-nostdin','-v','info','-i',str(p),'-map','0:a','-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr
loud_summary=loud[loud.rfind('Summary:'):]
(q/'loudness.log').write_text(loud_summary)
lufs=float(re.search(r'I:\s*(-?[0-9.]+) LUFS',loud_summary).group(1));assert -20<lufs<-12
h=hashlib.sha256(p.read_bytes()).hexdigest();ids=set(x['imageId'] for x in shots if 'imageId' in x)
meta={'id':'culture-iznik-20261231','title':'İznik Çinisinin İzinde','durationSeconds':round(duration,3),'frames':frames,'bytes':p.stat().st_size,'sha256':h,'fullDecodePassed':True,'format':'1280x720 H264 30fps AAC 48k stereo','levels':levels,'integratedLufs':lufs,'authenticCC0Artworks':len(ids),'passages':len(shots)-1,'noMusic':True}
(q/'qa.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2));(q/'manifest.sha256').write_text(h+'  programme.mp4\n')
print('IZNIK_QA_PASS',json.dumps(meta,ensure_ascii=False))
