from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import json,math,subprocess,wave,hashlib
ROOT=Path(__file__).resolve().parent
D=json.loads(Path('feed.json').read_text()); H=D['headlines']
logo=Image.open(ROOT/'logo.png').convert('RGBA'); logo.thumbnail((88,88))
F='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'; B='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
def font(n,b=False):return ImageFont.truetype(B if b else F,n)
def wrap(draw,s,f,w):
    out=[];line=''
    for word in s.split():
        if line and draw.textlength(line+' '+word,font=f)>w:out.append(line);line=word
        else:line=(line+' '+word).strip()
    return out+[line]
def textblock(dr,text,x,y,f,w,color,spacing=8):
    for line in wrap(dr,text,f,w):dr.text((x,y),line,font=f,fill=color);y+=f.size+spacing
    return y
def run(*a):subprocess.run(['ffmpeg','-nostdin','-hide_banner','-loglevel','error','-y',*map(str,a)],check=True)
def card(i,h):
    img=Image.new('RGB',(1280,720),'#141b27');dr=ImageDraw.Draw(img)
    dr.rectangle((0,0,1280,96),fill='#871a35');dr.rectangle((0,96,1280,102),fill='#ffcf2b')
    img.paste(logo,(1170,5),logo)
    dr.text((40,24),'KAYALIOĞLUSPOR TV  /  SPOR GÜNDEMİ',font=font(27,True),fill='#fff')
    dr.text((42,63),D['edition'][0:10]+'  •  '+D['edition'][11:16]+' TSİ  •  DOĞRULANMIŞ GÜNDEM DOSYASI',font=font(15),fill='#ffdf8a')
    dr.rounded_rectangle((40,123,245,160),radius=6,fill='#f5cb38');dr.text((51,128),h['category'],font=font(20,True),fill='#412030')
    y=textblock(dr,h['title'],40,180,font(40,True),750,'#ffdb5e',6)
    y=textblock(dr,h['body'],42,max(297,y+28),font(29),735,'#f5f6fa',12)
    # Original graphic, not photographic evidence of the reported event.
    dr.rounded_rectangle((819,154,1240,570),radius=12,fill='#202d3d',outline='#34475e',width=3)
    # For the news-only rundown, use original sport-specific pictograms and
    # a source/date panel. Never show old scores attached to a different story.
    low=(h["title"]+" "+h["source"]).lower()
    if "nba" in low or "basketbol" in low or "tbf" in low:
        dr.ellipse((939,227,1118,406),fill="#c77a2f",outline="#ffe27a",width=5)
        dr.line((1029,228,1029,406),fill="#392e2b",width=4)
        dr.line((940,317,1118,317),fill="#392e2b",width=4)
        dr.arc((971,228,1088,406),90,270,fill="#392e2b",width=4);dr.arc((971,228,1088,406),270,90,fill="#392e2b",width=4)
        sport="BASKETBOL"
    elif "voleybol" in low or "sultanlar" in low or "tvf" in low:
        dr.ellipse((939,227,1118,406),outline="#ffce39",width=6)
        dr.arc((947,245,1110,390),25,250,fill="#f8e8a0",width=8);dr.arc((963,227,1094,406),90,270,fill="#70b7ff",width=8)
        sport="VOLEYBOL"
    else:
        dr.rounded_rectangle((849,205,1210,438),radius=20,fill="#124b3b",outline="#e7f7ed",width=4)
        dr.line((1029,210,1029,433),fill="#e7f7ed",width=3);dr.ellipse((989,281,1069,361),outline="#e7f7ed",width=3)
        dr.rectangle((853,274,920,371),outline="#e7f7ed",width=3);dr.rectangle((1139,274,1206,371),outline="#e7f7ed",width=3)
        sport="FUTBOL"
    dr.text((1029,485),sport,font=font(29,True),fill="#ffcf2b",anchor="mm")
    dr.text((1029,530),"ÖZGÜN BİLGİ GRAFİĞİ",font=font(17),fill="#fff",anchor="mm")
    dr.rectangle((0,640,1280,720),fill='#263649');dr.text((42,653),'KAYNAK: '+h['source'],font=font(20,True),fill='#ffda66')
    dr.text((42,686),'ÖZGÜN BİLGİ GRAFİĞİ  •  YAPAY ZEKÂ İLE SESLENDİRİLMİŞTİR',font=font(17),fill='#fff')
    dr.text((1232,685),f'{i+1} / {len(H)}',font=font(19,True),fill='#fff',anchor='ra')
    img.save(f'card-{i}.png')
for i,h in enumerate(H):
    card(i,h)
    with wave.open(f'news-{i}.wav') as wav: dur=math.ceil((wav.getnframes()/wav.getframerate()+.45)*30)/30
    args=['-loop','1','-framerate','30','-i',f'card-{i}.png','-i',f'news-{i}.wav']
    if i==len(H)-1 and h['category']=='SPOR' and Path('doc.mp4').exists() and hashlib.sha256(Path('doc.mp4').read_bytes()).hexdigest()==D.get('documentary',{}).get('sha256'):
        args+=['-stream_loop','-1','-i','doc.mp4','-filter_complex_threads','1','-filter_complex','[2:v]scale=390:220:force_original_aspect_ratio=decrease,pad=390:220:(ow-iw)/2:(oh-ih)/2[vid];[0:v][vid]overlay=835:231:shortest=1[out]','-map','[out]']
    else:args+=['-map','0:v:0']
    args+=['-map','1:a:0','-af','highpass=f=65,lowpass=f=10000,loudnorm=I=-18:TP=-3:LRA=9,aresample=48000,apad','-t',str(dur),'-r','30','-c:v','libx264','-preset','veryfast','-threads','2','-pix_fmt','yuv420p','-g','60','-b:v','1350k','-maxrate','1800k','-bufsize','3600k','-c:a','aac','-b:a','128k','-ar','48000','-ac','2','-movflags','+faststart',f'part-{i}.mp4']
    run(*args)
Path('parts.txt').write_text(''.join(f"file 'part-{i}.mp4'\n" for i in range(len(H))))
run('-f','concat','-safe','1','-i','parts.txt','-c','copy','-movflags','+faststart','tv-programme.mp4')
