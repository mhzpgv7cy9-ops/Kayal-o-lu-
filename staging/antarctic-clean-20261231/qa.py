import pathlib,sys,hashlib,json,subprocess
p=pathlib.Path(sys.argv[1]);src=p/'original.mp4';dst=p/'programme.mp4'
def sha(f):
 h=hashlib.sha256()
 with open(f,'rb') as i:
  for b in iter(lambda:i.read(1024*1024),b''):h.update(b)
 return h.hexdigest()
def audio(f):
 proc=subprocess.Popen(['ffmpeg','-nostdin','-v','error','-i',str(f),'-map','0:a:0','-c','copy','-f','adts','-'],stdout=subprocess.PIPE)
 h=hashlib.sha256()
 for b in iter(lambda:proc.stdout.read(1024*1024),b''):h.update(b)
 assert proc.wait()==0;return h.hexdigest()
def probe(f):return json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(f)]))
a,b=probe(src),probe(dst);plan=json.load(open(p/'edit-plan.json'))
video=next(s for s in b['streams'] if s['codec_type']=='video');audio_orig=audio(src);audio_new=audio(dst)
assert audio_orig==audio_new
assert video['width']==1280 and video['height']==720 and video['codec_name']=='h264' and video['r_frame_rate']=='30/1' and video['pix_fmt']=='yuv420p'
assert int(video['nb_frames'])==plan['durationSeconds']*30,(video['nb_frames'],plan['durationSeconds'])
assert abs(float(b['format']['duration'])-float(a['format']['duration']))<.045
assert dst.stat().st_size<95_000_000
subprocess.run(['ffmpeg','-nostdin','-v','error','-xerror','-threads','1','-i',str(dst),'-map','0:v:0','-map','0:a:0','-f','null','-'],check=True)
boundary=json.load(open(p/'boundary-qa.json'));assert boundary['sourceFramesAllOutsideMatchedTitleIntervals']
q={'boundaryQA':boundary,'sourceSha256':sha(src),'sha256':sha(dst),'bytes':dst.stat().st_size,'durationSeconds':float(b['format']['duration']),'frameCount':int(video['nb_frames']),'resolution':'1280x720','fps':30,'audioPacketSHA256':audio_new,'originalAudioPacketSHA256':audio_orig,'audioPacketIdentity':True,'fullDecodePassed':True,'titleCardEdits':sum(s['kind']=='original_intertitle_replaced' for s in plan['segments']),'visualAudit':'All candidate title-card contact sheets and remaining scene-audit contact sheets inspected. Dark scenic footage retained; original map labels preserved. No unrelated imagery.'}
rights=json.load(open(p/'original-rights.json'));rights['originalEditorialEdits']=rights.pop('edits',None)
rights['source']['notes']=rights['source']['notes'].replace('Clear credits and original silent-film attribution on every frame.','Creator and public-domain source credits retained in this ledger; user-requested on-screen credit overlays removed in this edition.')
rights['edits']='This new version preserves the original editorial Turkish soundtrack exactly (AAC packets unchanged). The original programme overlay was cropped, not stretched. Native 4:3 image 960x720 centered in 1280x720; each side uses blurred low-contrast fill drawn from the same archive frame. Original English intertitles only were replaced with directly adjacent real expedition footage, using brief temporal slowdown of the same adjacent footage if duration required. Historic maps and scene details preserved, no synthetic reenactments or unrelated footage. Original archival film credit Herbert G. Ponting, public-domain source.'
rights['cleanEdition']={'sourceProgrammeSha256':q['sourceSha256'],'sourceProgrammeBytes':src.stat().st_size,'crop':'800x600+240+64','centralImage':'960x720','output':'1280x720','sideFill':'same frame, blurred, reduced contrast','editPlan':plan,'qualityAssurance':q}
rights['fullDecodePassed']=True
(p/'rights.json').write_text(json.dumps(rights,ensure_ascii=False,indent=2));(p/'qa.json').write_text(json.dumps(q,indent=2));print(p,q,flush=True)
