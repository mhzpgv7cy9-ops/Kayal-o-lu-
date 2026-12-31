from pathlib import Path
import subprocess as sp, json, math, sys, os
W=Path(__file__).parent
header="""[Script Info]
ScriptType: v4.00+
PlayResX: 1280
PlayResY: 720
ScaledBorderAndShadow: yes
WrapStyle: 0
[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Translation,DejaVu Sans,25,&H00FFFFFF,&H000000FF,&H60000000,&H80000000,0,0,0,0,100,100,0,0,3,2,0,2,45,45,28,1
Style: Credit,DejaVu Sans,21,&H00FFFFFF,&H000000FF,&H60000000,&H80000000,0,0,0,0,100,100,0,0,3,2,0,8,55,55,22,1
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
def ts(t):
 x=round(t*100); return f"{x//360000}:{(x//6000)%60:02}:{(x//100)%60:02}.{x%100:02}"
def write_ass(f,subs):
 text=header
 for a,b,style,t in subs:
  text+=f"Dialogue: 0,{ts(a)},{ts(b)},{style},,0,0,0,,{t}\n"
 f.write_text(text)
def render(name,out,start,end,subs):
 # Proper source scene dimensions and same-scene side fill; no stretch or crop
 # of central original film. Frame boundaries quantized at 30Hz.
 dur=end-start; output_dur=math.ceil(dur-1e-5)
 ass=W/(out+'.ass');write_ass(ass,[(max(0,a-start),min(dur,b-start),st,t) for a,b,st,t in subs if a<end and b>start])
 filtergraph=(
 f"[0:v]fps=30,trim=duration={dur:.6f},setpts=PTS-STARTPTS,setsar=1,split[fg0][bg0];"
 "[bg0]scale=320:180:force_original_aspect_ratio=increase,crop=320:180,boxblur=12:2,scale=1280:720,setsar=1[bg];"
 "[fg0]scale=1280:720:force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1[fg];"
 f"[bg][fg]overlay=(W-w)/2:(H-h)/2,subtitles='{ass.name}',tpad=stop_mode=clone:stop_duration=1,format=yuv420p[v]")
 cmd=['ffmpeg','-nostdin','-hide_banner','-v','warning','-y','-threads','2','-ss',f'{start:.6f}','-i',name+'.webm','-ss',f'{start:.6f}','-i',name+'-original-score.wav',
 '-filter_complex_threads','1','-filter_complex',filtergraph,'-map','[v]','-map','1:a:0','-t',f'{output_dur:.6f}','-c:v','libx264','-preset','veryfast','-profile:v','baseline','-level:v','3.1','-threads','2','-crf','23','-maxrate','950k','-bufsize','1900k','-g','60','-keyint_min','60','-sc_threshold','0','-bf','0','-pix_fmt','yuv420p','-r','30','-c:a','aac','-b:a','128k','-ar','48000','-ac','2','-af',f'atrim=duration={dur:.6f},volume=27dB,alimiter=limit=0.80:level=false,apad','-movflags','+faststart','output/'+out+'.mp4']
 log=open(out+'.encode.log','w');sp.check_call(cmd,stdout=log,stderr=log);log.close();print(out,'rendered',dur,flush=True)
d=json.loads(Path('source-ledger.json').read_text())
credit=r'Max Linder • Kamu malı / Wikimedia Commons\NÖzgün müzik: Kayalıoğluspor TV yapımı'
def end(name):return round(float(d[name]['duration'])*30)/30
if sys.argv[1]=='debuts':
 render('debuts','max-sinemada-ilk-adimlar-1910',0,end('debuts'),[(1,5,'Translation',"Max'in Sinemadaki İlk Adımları"),(.4,5.4,'Credit',credit),(442.8,446.5,'Translation','SON')])
elif sys.argv[1]=='nuit':
 render('nuit','huzursuz-bir-gece-1911',0,end('nuit'),[(.4,5.0,'Translation','Huzursuz Bir Gece (1911)'),(.4,5.4,'Credit',credit)])
elif sys.argv[1]=='entente':
 plan=json.loads(Path('entente-plan.json').read_text())
 for i,(a,b) in enumerate([(0,plan['split']),(plan['split'],end('entente'))],1):
  render('entente',f'dostca-anlasma-1912-{i}',a,b,plan['subs'])
