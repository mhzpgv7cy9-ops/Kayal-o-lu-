// QR version 5-L, byte encoding, fixed valid mask 0. 106-byte capacity.
const SIZE=37,DATA=108,ECC=26;
function mul(a,b){let z=0;for(;b;b>>=1){if(b&1)z^=a;a<<=1;if(a&256)a^=285}return z}
function parity(bytes){let generator=[1];let root=1;for(let i=0;i<ECC;i++){const next=Array(generator.length+1).fill(0);for(let j=0;j<generator.length;j++){next[j]^=generator[j];next[j+1]^=mul(generator[j],root)}generator=next;root=mul(root,2)}const a=[...bytes,...Array(ECC).fill(0)];for(let i=0;i<bytes.length;i++){const k=a[i];for(let j=0;j<generator.length;j++)a[i+j]^=mul(generator[j],k)}return a.slice(-ECC)}
export function stampQrMatrix(text){
 const bytes=new TextEncoder().encode(text);if(bytes.length>106)throw Error('QR bağlantısı çok uzun.');
 const bits=[];const add=(v,n)=>{for(let i=n-1;i>=0;i--)bits.push((v>>i)&1)};
 add(4,4);add(bytes.length,8);for(const b of bytes)add(b,8);add(0,Math.min(4,DATA*8-bits.length));while(bits.length%8)bits.push(0);
 const words=[];for(let i=0;i<bits.length;i+=8)words.push(bits.slice(i,i+8).reduce((a,b)=>a*2+b,0));for(let i=0;words.length<DATA;i++)words.push(i%2?17:236);
 const all=[...words,...parity(words)],grid=Array.from({length:SIZE},()=>Array(SIZE).fill(null));
 const set=(x,y,v)=>{if(x>=0&&y>=0&&x<SIZE&&y<SIZE)grid[y][x]=v};
 const finder=(cx,cy)=>{for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){const d=Math.max(Math.abs(dx),Math.abs(dy));set(cx+dx,cy+dy,d!==2&&d!==4?1:0)}};
 finder(3,3);finder(SIZE-4,3);finder(3,SIZE-4);
 for(let i=8;i<SIZE-8;i++){set(i,6,i%2===0?1:0);set(6,i,i%2===0?1:0)}
 for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)set(30+dx,30+dy,Math.max(Math.abs(dx),Math.abs(dy))===1?0:1);
 const format=0x77c4,bit=i=>(format>>i)&1;
 for(let i=0;i<=5;i++)set(8,i,bit(i));set(8,7,bit(6));set(8,8,bit(7));set(7,8,bit(8));for(let i=9;i<15;i++)set(14-i,8,bit(i));
 for(let i=0;i<8;i++)set(SIZE-1-i,8,bit(i));for(let i=8;i<15;i++)set(8,SIZE-15+i,bit(i));set(8,SIZE-8,1);
 let pos=0,up=true;for(let x=SIZE-1;x>=1;x-=2){if(x===6)x--;for(let i=0;i<SIZE;i++){const y=up?SIZE-1-i:i;for(let j=0;j<2;j++){const xx=x-j;if(grid[y][xx]!==null)continue;const v=pos<all.length*8?(all[pos>>3]>>(7-pos%8))&1:0;set(xx,y,v^((xx+y)%2===0?1:0));pos++}}up=!up}
 return grid
}
export function makeStampQr(text,doc=document){const matrix=stampQrMatrix(text),svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 45 45');svg.setAttribute('role','img');svg.setAttribute('aria-label','Maç günü hatıra damgası QR kodu');svg.setAttribute('class','stamp-qr');const rect=doc.createElementNS('http://www.w3.org/2000/svg','rect');rect.setAttribute('width','45');rect.setAttribute('height','45');rect.setAttribute('fill','white');svg.append(rect);let d='';matrix.forEach((r,y)=>r.forEach((v,x)=>{if(v)d+='M'+(x+4)+' '+(y+4)+'h1v1h-1z'}));const path=doc.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('fill','black');path.setAttribute('d',d);svg.append(path);return svg}
