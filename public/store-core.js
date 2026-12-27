// Versioned catalog seed; subsequent club admin saves own the records and may update or remove them.
export const CATALOG_VERSION=1;
export const LEGACY_ID='3c74429f-c2ab-45d1-b34f-71b3f00640bc';
export const SIZES=['XS','S','M','L','XL','XXL','3XL'];
export const SEED=[
 {id:'store-forma-sari-2026',title:'Sarı Desenli Forma Takımı',category:'Sarı Desenli',sizes:'M,L,XL',price:'1500',body:'Sarı desenli forma ve sarı şort. Alt ve üst birlikte satılır. Çorap ve krampon dahil değildir.',image:'https://kayaliogluspor.vercel.app/media/store-forma-sari-product.svg',website:''},
 {id:'store-forma-cubuklu-2026',title:'Sarı-Kırmızı Çubuklu Forma Takımı',category:'Sarı-Kırmızı Çubuklu',sizes:'M,L,XL',price:'1500',body:'Sarı-kırmızı çubuklu forma ve kırmızı şort. Alt ve üst birlikte satılır. Çorap ve krampon dahil değildir.',image:'https://kayaliogluspor.vercel.app/media/store-forma-cubuklu-product.svg',website:''}
];
export const normalizeSizes=value=>[...new Set(String(value||'').toUpperCase().split(/[\s,;]+/).filter(Boolean))];
export function validSizes(value){const sizes=normalizeSizes(value);if(sizes.some(s=>!SIZES.includes(s)))throw Error('Geçersiz beden. Örnek: M,L,XL');return sizes.join(',')}
export function productPrice(value){const text=String(value||'').trim();return /^\d{1,6}$/.test(text)&&Number(text)>0?Number(text):null}
export const formatPrice=n=>Number(n).toLocaleString('tr-TR',{maximumFractionDigits:0})+' ₺';
export function initializeStore(data){
 // Replace only the original model photograph; preserve any later admin upload.
 const oldTrainingPhoto='https://kayaliogluspor.vercel.app/api/club?action=image&id=241fd3bb5ad3812701d3c71ff64014f1151cf549fe9fe23ea9ddb18961ace055';
 const updates={ [LEGACY_ID]:[oldTrainingPhoto,'store-diadora-top-product.svg'], 'store-forma-sari-2026':['https://kayaliogluspor.vercel.app/media/store-forma-sari.webp','store-forma-sari-product.svg'], 'store-forma-cubuklu-2026':['https://kayaliogluspor.vercel.app/media/store-forma-cubuklu.webp','store-forma-cubuklu-product.svg'] };
 const rows=(Array.isArray(data?.store)?data.store:[]).map(r=>updates[r.id]&&updates[r.id][0]===r.image?{...r,image:'https://kayaliogluspor.vercel.app/media/'+updates[r.id][1]}:r);
 if(data?.storeCatalogVersion===CATALOG_VERSION)return {...data,store:rows};
 const current=rows.map(r=>r.id===LEGACY_ID?{...r,category:r.category||'Antrenman Ürünleri',sizes:r.sizes||'L'}:r);
 const ids=new Set(current.map(r=>r.id));
 return {...data,storeCatalogVersion:CATALOG_VERSION,store:[...current,...SEED.filter(r=>!ids.has(r.id)).map(r=>({...r}))]};
}
export function orderLines(input,catalog){
 let items=input?.items;
 if(items===undefined){items=[{productId:input?.productId??LEGACY_ID,size:input?.size,quantity:input?.quantity,expectedPrice:input?.expectedPrice}];}
 if(!Array.isArray(items)||!items.length||items.length>12)throw Error('Sepetinizi kontrol edin.');
 const cart=new Map();let count=0,total=0;
 for(const item of items){
  if(!item||typeof item.productId!=='string'||typeof item.size!=='string'||!Number.isInteger(item.quantity)||item.quantity<1||item.quantity>10)throw Error('Beden ve adet bilgilerini kontrol edin.');
  const row=catalog.find(r=>r.id===item.productId),unitPrice=productPrice(row?.price);
  if(!row||!unitPrice||!normalizeSizes(row.sizes).includes(item.size))throw Error('Ürün veya beden artık satışta değil.');
  if(item.expectedPrice!==undefined&&item.expectedPrice!==unitPrice)throw Error('Ürün fiyatı değişti. Sepetinizi yenileyin.');
  const key=row.id+':'+item.size;const old=cart.get(key);
  if(old){old.quantity+=item.quantity;old.total=old.quantity*unitPrice;if(old.quantity>10)throw Error('Bir beden için en fazla 10 adet seçin.')}
  else cart.set(key,{productId:row.id,product:row.title,size:item.size,quantity:item.quantity,unitPrice,total:item.quantity*unitPrice});
  count+=item.quantity;total+=item.quantity*unitPrice;if(count>20)throw Error('Sipariş başına en fazla 20 ürün seçin.');
 }
 return {items:[...cart.values()],total,quantity:count};
}

// The existing, club-designated bank account. Payment is always external and manually verified.
export const SHOP_BANK=Object.freeze({recipient:'Kayalıoğlu Spor Kulübü',iban:'TR900011100000000134326040'});
export const RECEIPT_MAX=2000000;
export const RECEIPT_TYPES=['image/jpeg','image/png','image/webp','application/pdf'];
