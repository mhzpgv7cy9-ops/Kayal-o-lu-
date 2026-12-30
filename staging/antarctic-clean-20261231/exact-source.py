import pathlib,sys,json,numpy as np,subprocess
p=pathlib.Path(sys.argv[1]);approved=json.load(open(p/'approved.json'));old=json.load(open(p/'refined.json'))
# Decode each exact video frame at lightweight audit resolution once, indexed at 30 fps.
proc=subprocess.Popen(['ffmpeg','-nostdin','-v','error','-threads','1','-i',str(p/'original.mp4'),'-map','0:v:0','-vf','crop=800:600:240:64,scale=80:60,format=gray','-filter_threads','1','-f','rawvideo','-'],stdout=subprocess.PIPE)
raw=proc.stdout.read();assert proc.wait()==0
frames=np.frombuffer(raw,dtype='uint8').reshape(-1,4800);n=len(frames);exact=[]
for (a,b),prev in zip(approved,old):
 # Reference frames correspond to the manually confirmed center of each 1-second sample.
 idx=[min(n-1,max(0,int(t*30))) for t in (a+.5,(a+b)/2,b-.5)]
 if a==0 and b-a>12:idx.extend([int((a+3)*30),int((a+8)*30),int((a+13)*30)])
 refs=frames[idx].astype('float32');refs-=refs.mean(1,keepdims=True);refs/=refs.std(1,keepdims=True)+1e-8
 lo=max(0,int((a-3.5)*30));hi=min(n,int((b+3.5)*30))
 f=frames[lo:hi].astype('float32');f-=f.mean(1,keepdims=True);f/=f.std(1,keepdims=True)+1e-8
 rho=(f@refs.T/4800).max(1)
 hits=np.where(rho>=.65)[0]+lo
 if len(hits): st=max(0,int(hits.min())-4);en=min(n,int(hits.max())+5)
 else: st,en=prev
 st=min(st,prev[0]);en=max(en,prev[1])
 # Independently audited frame-exact safety on the two title/portrait joins in chapter 1.
 if p.name=='part-01' and a==222: en=max(en,6876)
 if p.name=='part-01' and a==245: st=min(st,7335)
 exact.append([st,en])
 # Original non-title imagery preserved beyond the narrow evidence-based edge extension.
 assert abs(st-prev[0])<=120 and abs(en-prev[1])<=120,(a,b,prev,st,en)
(p/'exact-refined.json').write_text(json.dumps(exact,indent=2))
# Keep timeline segments fixed to reviewed target intervals; correct any source windows touching title frames.
plan=json.load(open(p/'edit-plan.json'));changed=[]
for i,s in enumerate(plan['segments']):
 a=s['source'];b=a+s['sourceFrames'];parts=[(a,min(b,n))]
 for x,y in exact:
  keep=[]
  for u,v in parts:
   if x>=v or y<=u:keep.append((u,v));continue
   if x>u:keep.append((u,x))
   if y<v:keep.append((y,v))
  parts=keep
 if parts==[(a,b)]:continue
 if not parts:raise RuntimeError((i,a,b,'no clean source'))
 u,v=max(parts,key=lambda z:z[1]-z[0]);s['source']=u;s['sourceFrames']=v-u
 s['sourceBoundaryCorrection']={'sourceBefore':a,'sourceFramesBefore':b-a};changed.append(i)
(p/'corrected-edit-plan.json').write_text(json.dumps(plan,indent=2))
(p/'boundary-qa.json').write_text(json.dumps({'sourceFrameCount':n,'sourceTitleIntervalsFrames':exact,'sourceBoundaryCorrectedSegments':changed,'sourceFramesAllOutsideMatchedTitleIntervals':all(not any(x < s['source']+s['sourceFrames'] and y > s['source'] for x,y in exact) for s in plan['segments'])},indent=2))
print(p,'sourceFrames',n,'corrected segments',len(changed),flush=True)
