"""Original score/data cards, not screenshots of official graphics or events."""
from PIL import Image,ImageDraw,ImageFont
import json,pathlib
P=pathlib.Path('local')
cards=json.loads((P/'cards.json').read_text())
W,H=1200,520
reg='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
bold='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
def fit(d,s,limit,size=43,minsize=22,strong=True):
    for n in range(size,minsize-1,-1):
        f=ImageFont.truetype(bold if strong else reg,n)
        if d.textlength(s,font=f)<=limit:return f
    raise ValueError('oversize graphic text: '+s)
for key,c in cards.items():
    im=Image.new('RGB',(W,H),'#141923');d=ImageDraw.Draw(im)
    # Restrained broadcast design, own graphics; no source photography or logos.
    d.rectangle((0,0,W,8),fill='#efc749');d.rectangle((0,8,W,120),fill='#5a1524')
    d.text((28,21),c['title'],font=fit(d,c['title'],1144,44),fill='#ffffff')
    d.text((30,76),c['subtitle'],font=fit(d,c['subtitle'],1140,25,strong=False),fill='#ffe298')
    rows=c['rows']; gap=340//len(rows)
    for i,row in enumerate(rows):
        y=137+i*gap;h=gap-9
        d.rounded_rectangle((25,y,W-25,y+h),radius=10,fill='#243044' if i%2==0 else '#202a39',outline='#7c5a2d',width=1)
        d.rectangle((25,y,34,y+h),fill='#efc749')
        f=fit(d,row,W-105,min(38,max(26,h-9)),22)
        bb=d.textbbox((0,0),row,font=f);d.text((49,y+(h-(bb[3]-bb[1]))/2-bb[1]),row,font=f,fill='#f7f7f7')
    d.text((28,490),'2026 YIL SONU DOSYASI  •  KAYALIOĞLUSPOR TV',font=ImageFont.truetype(reg,18),fill='#f5ce60')
    p=P/'media'/f'{key}.png';p.parent.mkdir(exist_ok=True)
    im.save(p)
    with Image.open(p) as chk: assert chk.size==(W,H)
print('ORIGINAL_DECK_QA',len(cards),flush=True)
