// Shared TV news crawl: no per-frame DOM editing or network requests.
export const CAST_NEWS_MAX=8,CAST_NEWS_LENGTH=180,CAST_NEWS_SPEED=92;
export const CAST_NEWS_LOGO='/media/ks-tv-broadcast-logo-transparent.svg';
export function parseCastNews(value){
 const lines=String(value||'').split(/\r?\n/).map(s=>s.normalize('NFC').trim()).filter(Boolean);
 if(lines.length>CAST_NEWS_MAX)throw Error('En fazla '+CAST_NEWS_MAX+' haber ekleyin.');
 if(lines.some(s=>s.length>CAST_NEWS_LENGTH||/[<>\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/u.test(s)))throw Error('Her haber en fazla '+CAST_NEWS_LENGTH+' karakter, yalnızca düz metin olmalı.');
 return lines;
}
export function castNewsState(items,startedAt=Date.now()){return {items:Array.isArray(items)?items.slice(0,CAST_NEWS_MAX):[],startedAt:items?.length?Math.max(1,Number(startedAt)||Date.now()):0}}
export function castNewsOffset(startedAt,cycleWidth,now=Date.now()){
 return cycleWidth>0?(Math.max(0,now-startedAt)*CAST_NEWS_SPEED/1000)%cycleWidth:0;
}
const font='700 22px system-ui, sans-serif',measureCache=new Map();
function measured(ctx,items){
 const key=JSON.stringify(items);let widths=measureCache.get(key);
 if(!widths){ctx.font=font;widths=items.map(s=>Math.ceil(ctx.measureText(s).width)+82);if(measureCache.size>=16)measureCache.clear();measureCache.set(key,widths)}
 return widths;
}
export function drawCastNews(ctx,state,logo,now=Date.now(),layout=null){
 if(!state?.items?.length)return false;
 const {x=32,y=640,w=1000,h=44,label=115,tag='HABER'}=layout||{};
 ctx.save();ctx.fillStyle='rgba(13,19,32,.90)';ctx.fillRect(x,y,w,h);
 ctx.fillStyle='#ae1737';ctx.fillRect(x,y,label,h);ctx.fillStyle='#fff';ctx.font='800 19px system-ui, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(tag,x+label/2,y+h/2);
 ctx.beginPath();ctx.rect(x+label,y,w-label,h);ctx.clip();ctx.font=font;ctx.textAlign='left';ctx.textBaseline='middle';
 const widths=measured(ctx,state.items),cycle=widths.reduce((a,b)=>a+b,0),offset=castNewsOffset(state.startedAt,cycle,now);
 for(let pos=x+label-offset;pos<x+w;){
  for(let i=0;i<state.items.length;i++){
   const textWidth=widths[i]-82;
   if(pos+widths[i]>x+label&&pos<x+w){ctx.fillStyle='#fff';ctx.fillText(state.items[i],pos+8,y+h/2);
    const iw=logo?.naturalWidth||logo?.width,ih=logo?.naturalHeight||logo?.height;
    if(iw&&ih){const s=Math.min(58/iw,34/ih);ctx.drawImage(logo,pos+textWidth+42-iw*s/2,y+h/2-ih*s/2,iw*s,ih*s)}
    else{ctx.fillStyle='#ffce27';ctx.fillText('TV',pos+textWidth+26,y+h/2)}
   }pos+=widths[i];
  }
 }
 ctx.restore();return true;
}
