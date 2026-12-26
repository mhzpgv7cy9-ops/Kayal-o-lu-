from pathlib import Path
from PIL import Image,ImageOps
root=Path(__file__).resolve().parents[1]/'public'/'splash'
frame=Image.open(root/'tribun-poster.jpg').convert('RGB'); frame.thumbnail((480,1040),Image.Resampling.LANCZOS)
frame=frame.quantize(colors=96,method=Image.Quantize.MEDIANCUT,dither=Image.Dither.NONE)
for w,h,d in [(375,812,3),(390,844,3),(393,852,3),(402,874,3),(430,932,3),(440,956,3),(414,896,2),(414,896,3),(375,667,2),(414,736,3)]:
 W,H=w*d,h*d
 # Keep the entire supporter display visible while fitting variations in screen ratio.
 scaled=ImageOps.contain(frame,(W,H),Image.Resampling.NEAREST)
 im=Image.new('P',(W,H),0);im.putpalette(frame.getpalette());im=im.convert('RGB')
 im.paste('#180808',[0,0,W,H])
 im.paste(scaled.convert('RGB'),((W-scaled.width)//2,(H-scaled.height)//2))
 im.quantize(colors=128,method=Image.Quantize.MEDIANCUT,dither=Image.Dither.NONE).save(root/f'launch-{W}x{H}.png',optimize=True)
