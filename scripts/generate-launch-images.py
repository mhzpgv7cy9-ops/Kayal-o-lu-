from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from math import sqrt
root=Path(__file__).resolve().parents[1]/'public'
logo=Image.open(root/'club-logo.png').convert('RGBA')
fontdir=Path('/usr/share/fonts/truetype/dejavu')
for w,h,d in [(375,812,3),(390,844,3),(393,852,3),(402,874,3),(430,932,3),(440,956,3),(414,896,2),(414,896,3),(375,667,2),(414,736,3)]:
 W,H=w*d,h*d
 # Compose a simple native still matching the in-app opening animation.
 im=Image.new('RGB',(W,H),'#101114');draw=ImageDraw.Draw(im)
 cx,cy=W//2,int(H*.43)
 radius=int(W*.43)
 for i in range(40,0,-1):
  r=int(radius*i/40); k=(1-i/40)**.85
  c=(int(16+44*k),int(17+6*k),int(20+10*k))
  draw.ellipse((cx-r,cy-r,cx+r,cy+r),fill=c)
 side=int(min(168,max(126,w*.35))*d);top=int(H*.43)-side//2
 r=side//2+12*d
 draw.ellipse((cx-r,cy-r,cx+r,cy+r),outline='#9e712c',width=max(1,d))
 resized=logo.resize((side,side),Image.Resampling.LANCZOS)
 im.paste(resized,(cx-side//2,top),resized)
 draw=ImageDraw.Draw(im)
 def text(s,y,px,fill,bold=False):
  f=ImageFont.truetype(str(fontdir/('DejaVuSans-Bold.ttf' if bold else 'DejaVuSans.ttf')),int(px*d))
  draw.text((cx,y),s,font=f,fill=fill,anchor='mt')
 y=top+side+24*d
 text('KAYALIOĞLUSPOR',y,19,'#ffffff',True)
 text('1956',y+34*d,13,'#ffcd27',True)
 text('OMUZ OMUZA',y+62*d,10,'#d8b8a5',True)
 # preserve crest colors at maximum PNG palette quality for iOS compatibility
 im.quantize(colors=256,method=Image.Quantize.MEDIANCUT,dither=Image.Dither.NONE).save(root/'splash'/f'launch-{W}x{H}.png',optimize=True)
