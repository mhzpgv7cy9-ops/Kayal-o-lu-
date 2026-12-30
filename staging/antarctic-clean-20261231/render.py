import json,sys,pathlib,subprocess,hashlib,os
p=pathlib.Path(sys.argv[1]);duration={'part-01':1107,'part-02':1170,'part-03':1195}[p.name];N=duration*30
plan=json.load(open(p/'corrected-edit-plan.json'));segments=plan['segments']
assert sum(x['end']-x['start'] for x in segments)==N
(p/'edit-plan.json').write_text(json.dumps(plan,indent=2))
outdir=p/'segments';outdir.mkdir(exist_ok=True)
for i,s in enumerate(segments):
 dst=outdir/f'{i:03}.mp4';n=s['end']-s['start']
 if dst.exists() and dst.stat().st_size>1000:continue
 rate=(n+3)/s['sourceFrames'] if s['sourceFrames']<n or s['end']==N else 1
 base=f"[0:v]trim=end_frame={s['sourceFrames']},setpts={rate:.9f}*(PTS-STARTPTS),fps=30,crop=800:600:240:64,split=2[fg][bg];[bg]scale=320:240,crop=320:180:0:30,gblur=sigma=6,scale=1280:720,eq=contrast=0.7:brightness=-0.05[blur];[fg]scale=960:720:flags=bilinear[centre];[blur][centre]overlay=160:0,setsar=1[out]"
 tmp=outdir/f'{i:03}.render3.tmp.mp4'
 subprocess.run(['ffmpeg','-nostdin','-hide_banner','-loglevel','error','-y','-threads','1','-ss',f"{s['source']/30:.6f}",'-i',str(p/'original.mp4'),'-filter_complex_threads','1','-filter_complex',base,'-map','[out]','-an','-frames:v',str(n),'-r','30','-pix_fmt','yuv420p','-c:v','libx264','-preset','veryfast','-threads','1','-crf','24','-maxrate','430k','-bufsize','860k',str(tmp)],check=True)
 probe=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=nb_frames','-of','json',str(tmp)]))
 assert int(probe['streams'][0]['nb_frames'])==n,(i,n,probe)
 tmp.rename(dst)
 if i%5==0:print(p, 'segment',i+1,'/',len(segments),flush=True)
lst=outdir/'concat.txt';lst.write_text(''.join(f"file '{i:03}.mp4'\n" for i in range(len(segments))))
subprocess.run(['ffmpeg','-nostdin','-hide_banner','-loglevel','error','-y','-f','concat','-safe','0','-i',str(lst),'-i',str(p/'original.mp4'),'-map','0:v:0','-map','1:a:0','-c','copy','-movflags','+faststart',str(p/'programme.mp4')],check=True)
print(p,'COMPLETE', (p/'programme.mp4').stat().st_size,flush=True)
