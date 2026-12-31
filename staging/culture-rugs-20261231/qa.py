import pathlib,subprocess,json,hashlib,re,math
p=pathlib.Path('programme.mp4');q=pathlib.Path('.')
def run(c,**kw):return subprocess.run(c,check=True,**kw)
run(['ffmpeg','-nostdin','-v','error','-xerror','-threads','2','-i',str(p),'-map','0:v','-map','0:a','-f','null','-'])
probe=json.loads(run(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(p)],capture_output=True,text=True).stdout)
(q/'probe.json').write_text(json.dumps(probe,indent=2));v,a=probe['streams']
assert v['codec_name']=='h264' and v['width']==1280 and v['height']==720 and v['avg_frame_rate']=='30/1'
assert a['codec_name']=='aac' and a['sample_rate']=='48000' and a['channels']==2
duration=float(probe['format']['duration']);assert abs(duration-1155)<.06,duration
assert abs(float(v['duration'])-float(a['duration']))<.09
n=int(v['nb_frames']);shots=json.loads((q/'shot-manifest.json').read_text());assert n==34650==sum(x['frames'] for x in shots)
assert p.stat().st_size<98_000_000,p.stat().st_size
rights=json.loads((q/'media-rights.json').read_text());assert len(rights)==len(set(x['imageId'] for x in shots if 'imageId' in x))
for r in rights:
 assert r['isPublicDomain'] and r['license']=='CC0 1.0'
 assert hashlib.sha256(pathlib.Path(r['preparedFile']).read_bytes()).hexdigest()==r['preparedSha256']
master=json.loads((q/'master.json').read_text());assert -20<master['integratedLufs']<-12 and master['truePeakDbfs']<=-1.
timing=json.loads((q/'timing.json').read_text());assert .83<=timing['tempo']<=1.13
h=hashlib.sha256(p.read_bytes()).hexdigest()
meta={'id':'culture-anatolian-carpets-20261231','title':'İlmek İlmek Anadolu: Halıların Dili','durationSeconds':round(duration,3),'frames':n,'bytes':p.stat().st_size,'sha256':h,'fullDecodePassed':True,'format':'1280x720 H264 30fps AAC 48k stereo','integratedLufs':master['integratedLufs'],'truePeakDbfs':master['truePeakDbfs'],'authenticCC0Artworks':len(rights),'distinctImageHashes':len(set(x['rawSha256'] for x in rights)),'passages':len(shots)-1,'timing':timing,'noMusic':True}
(q/'qa.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2));(q/'manifest.sha256').write_text(h+'  programme.mp4\n');print('RUG_QA_PASS',json.dumps(meta,ensure_ascii=False))
