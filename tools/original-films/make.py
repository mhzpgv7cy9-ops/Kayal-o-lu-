from PIL import Image, ImageDraw, ImageFont
import math, numpy as np, subprocess, sys, hashlib, json, pathlib
P=pathlib.Path(__file__).parent
W,H=640,360
FPS=30
F='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
FB='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
def txt(d,s,y,size=16,color=(245,231,198),bold=False):
    f=ImageFont.truetype(FB if bold else F,size)
    d.text((W/2,y),s,font=f,fill=color,anchor='mm')
def grad(top,bottom):
    a=np.array(top)[None,None,:]+(np.array(bottom)-np.array(top))[None,None,:]*np.linspace(0,1,H)[:,None,None]
    return Image.fromarray(np.tile(a,(1,W,1)).astype('uint8'))
def fade(x): return max(0,min(1,x))
def smooth(x): x=fade(x);return x*x*(3-2*x)
def title(im,top,sub,t):
    d=ImageDraw.Draw(im)
    d.rectangle((0,0,W,H),fill=(12,19,29))
    d.line((W/2-36,117,W/2+36,117),fill=(211,167,83),width=2)
    txt(d,top,158,38,bold=True)
    txt(d,sub,197,13,color=(197,203,208))
    txt(d,'KAYALIOĞLUSPOR TV  ·  ÖZGÜN KISA FİLM',282,10,color=(160,169,181))
def credits(im,name):
    d=ImageDraw.Draw(im);d.rectangle((0,0,W,H),fill=(12,19,29))
    txt(d,'SON',118,35,bold=True)
    txt(d,name,170,18)
    txt(d,'Kayalıoğluspor TV için özgün animasyon',206,13)
    txt(d,'Dış film, müzik veya görüntü kullanılmamıştır.',232,11,color=(169,184,198))
def person(d,x,y,scale=1,step=0,color=(22,31,43)):
    x=float(x);y=float(y);s=scale
    d.ellipse((x-5*s,y-39*s,x+5*s,y-29*s),fill=color)
    d.line((x,y-29*s,x,y-14*s),fill=color,width=max(2,int(5*s)))
    d.line((x,y-24*s,x-9*s,y-14*s),fill=color,width=max(1,int(3*s)))
    d.line((x,y-24*s,x+8*s,y-18*s),fill=color,width=max(1,int(3*s)))
    a=math.sin(step)*5*s
    d.line((x,y-14*s,x-5*s+a,y),fill=color,width=max(1,int(3*s)))
    d.line((x,y-14*s,x+5*s-a,y),fill=color,width=max(1,int(3*s)))
def sea(t):
    im=grad((10,25,47),(78,100,119));d=ImageDraw.Draw(im)
    # fixed stars and layered sea
    rng=np.random.default_rng(81)
    for x,y,r in zip(rng.integers(0,W,46),rng.integers(8,145,46),rng.integers(1,3,46)):
        d.ellipse((int(x),int(y),int(x+r),int(y+r)),fill=(138,158,174))
    d.ellipse((455,38,507,90),fill=(230,216,168));d.ellipse((448,31,495,78),fill=(18,36,58))
    d.rectangle((0,188,W,H),fill=(15,45,65))
    for k in range(8):
        y=197+k*20
        for j in range(8):
            x=(j*95+int(17*math.sin(t*.6+k)+k*29))%W
            d.line((x,y,x+30+(j%3)*15,y),fill=(31+k*2,70+k,88+k),width=1)
    # island, tower
    d.polygon([(0,310),(50,282),(120,270),(183,281),(210,310),(247,360),(0,360)],fill=(19,29,38))
    d.polygon([(84,269),(97,106),(127,106),(139,269)],fill=(205,198,170))
    d.polygon([(90,184),(132,184),(135,207),(88,207)],fill=(137,70,62))
    d.rectangle((94,94,130,112),fill=(49,49,51));d.polygon([(89,94),(112,75),(135,94)],fill=(38,44,52))
    d.rectangle((101,97,123,108),fill=(112,103,69))
    # fog and boat movement
    boatx=550-290*smooth((t-7)/23)
    boaty=237+int(3*math.sin(t*2.0))
    d.polygon([(boatx-24,boaty),(boatx+24,boaty),(boatx+15,boaty+9),(boatx-15,boaty+9)],fill=(7,18,32))
    d.line((boatx,boaty,boatx,boaty-34),fill=(16,23,36),width=2)
    d.polygon([(boatx+2,boaty-31),(boatx+2,boaty-3),(boatx+24,boaty-3)],fill=(122,146,148))
    # lighthouse beam wakes up
    if t>13:
        strength=smooth((t-13)/4)
        overlay=Image.new('RGBA',(W,H));od=ImageDraw.Draw(overlay)
        cy=102+28*math.sin((t-14)*.55)
        od.polygon([(115,102),(640,cy-48),(640,cy+82)],fill=(252,207,112,int(44*strength)))
        im=Image.alpha_composite(im.convert('RGBA'),overlay).convert('RGB');d=ImageDraw.Draw(im)
        d.ellipse((104,95,122,111),fill=(255,226,154))
        if t>24:d.ellipse((boatx-2,boaty-37,boatx+3,boaty-32),fill=(255,225,132))
    d.rectangle((0,0,W,23),fill=(8,15,24));d.rectangle((0,337,W,H),fill=(8,15,24))
    if 6<t<12:txt(d,'Sis, kıyının yolunu gizledi.',319,16)
    elif 15<t<21:txt(d,'Bir ışık, karanlığı bölmeye yetti.',319,16)
    elif 26<t<32:txt(d,'Kıyı göründü. Umut geri döndü.',319,16)
    return im
def field(t):
    im=grad((36,59,90),(237,163,108));d=ImageDraw.Draw(im)
    d.ellipse((470,55,536,121),fill=(255,219,153))
    d.polygon([(0,198),(90,110),(156,170),(240,95),(340,172),(427,133),(520,184),(640,130),(640,242),(0,242)],fill=(88,102,115))
    d.polygon([(0,220),(140,180),(250,213),(380,172),(495,217),(640,175),(640,360),(0,360)],fill=(47,94,84))
    d.polygon([(0,252),(640,219),(640,360),(0,360)],fill=(38,76,65))
    # pitch receding in perspective
    d.polygon([(178,229),(461,229),(620,334),(28,334)],outline=(196,214,169),width=2)
    d.line((320,230,320,334),fill=(196,214,169),width=1)
    d.ellipse((257,259,383,301),outline=(196,214,169),width=2)
    d.line((431,242,431,208,472,208,472,242),fill=(235,224,190),width=3)
    for y in range(212,243,6):d.line((433,y,470,y),fill=(122,148,127),width=1)
    # child approaches, kicks, friendship
    p=115+117*smooth((t-5)/11)
    person(d,p,285,1.4,t*6 if 5<t<16 else 0,(22,31,43))
    if t<15:
        bx=245;by=280
    else:
        u=smooth((t-15)/8);bx=245+183*u;by=280-42*math.sin(math.pi*u)-37*u
    d.ellipse((bx-8,by-8,bx+8,by+8),fill=(241,239,217),outline=(23,31,37),width=1)
    d.polygon([(bx,by-4),(bx+4,by-1),(bx+2,by+5),(bx-4,by+2),(bx-4,by-2)],fill=(40,44,43))
    q=490-54*smooth((t-22)/7)
    person(d,q,258,1.15,t*5 if 22<t<29 else 0,(51,29,37))
    if t>25:
        for i in range(3):
            person(d,515+i*24-55*smooth((t-25)/7),278+i*4,.8,t*4,(51,29,37))
    d.rectangle((0,0,W,23),fill=(12,16,25));d.rectangle((0,337,W,H),fill=(12,16,25))
    if 6<t<12:txt(d,'Bir top. Boş bir saha. Bir hayal.',319,16)
    elif 15<t<21:txt(d,'İlk pas, ilk adım oldu.',319,16)
    elif 26<t<32:txt(d,'Oyun, paylaştıkça büyüdü.',319,16)
    return im
def make(name,subtitle,fn,filename):
    dur=38
    cmd=['ffmpeg','-y','-hide_banner','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-f','lavfi','-i','anullsrc=r=48000:cl=stereo','-map','0:v','-map','1:a','-vf','scale=1280:720:flags=lanczos,setsar=1','-c:v','libx264','-preset','veryfast','-crf','23','-pix_fmt','yuv420p','-g','60','-c:a','aac','-b:a','128k','-t',str(dur),'-movflags','+faststart',str(P/filename)]
    p=subprocess.Popen(cmd,stdin=subprocess.PIPE)
    for n in range(dur*FPS):
        t=n/FPS
        if t<4: im=Image.new('RGB',(W,H));title(im,name,subtitle,t)
        elif t>=33: im=Image.new('RGB',(W,H));credits(im,name)
        else: im=fn(t)
        # subtle fade at beginning and end; no strobe
        level=min(smooth(t/.7),smooth((dur-t)/.7))
        if level<1:im=Image.blend(Image.new('RGB',(W,H),(0,0,0)),im,level)
        p.stdin.write(im.tobytes())
    p.stdin.close()
    if p.wait():raise RuntimeError('encode failed')
    f=P/filename
    print(filename,f.stat().st_size,hashlib.sha256(f.read_bytes()).hexdigest(),flush=True)
make('SON IŞIK','Bir kıyı hikâyesi',sea,'son-isik.mp4')
make('İLK PAS','Bir futbol hikâyesi',field,'ilk-pas.mp4')
