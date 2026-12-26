import {normalizeSizes,productPrice,formatPrice,orderLines,SHOP_BANK,RECEIPT_MAX,RECEIPT_TYPES} from './store-core.js?v=133';
export function createStorefront({E,button,link,photo,submitOrder,onPayment,notify=()=>{},getProducts,isOnline=()=>true,onPending=()=>{}}){
 const cart=new Map();let category='',query='',sort='featured',busy=false;
 const rows=()=>getProducts()||[];
 const clean=s=>String(s||'').toLocaleLowerCase('tr-TR');
 const count=()=>[...cart.values()].reduce((n,r)=>n+r.quantity,0);
 const total=()=>[...cart.values()].reduce((n,r)=>n+r.quantity*r.expectedPrice,0);
 const cartItems=()=>[...cart.values()];
 let displayCartButton;
 const updateCount=()=>{if(displayCartButton)displayCartButton.textContent='Sepetim ('+count()+') · '+formatPrice(total())};
 function add(product,size){
  const price=productPrice(product.price);if(!normalizeSizes(product.sizes).includes(size)||!price)return notify('Lütfen beden seçin.');
  if(count()>=20)return notify('Sepet en fazla 20 ürün içerebilir.');
  const key=product.id+':'+size,prior=cart.get(key);if(prior?.quantity>=10)return notify('Bu beden için en fazla 10 adet seçin.');
  cart.set(key,{productId:product.id,size,quantity:(prior?.quantity||0)+1,expectedPrice:price});updateCount();notify('Ürün sepete eklendi.');
 }
 function dialog(title,body){const d=E('dialog','store-cart-dialog',E('div','store-dialog-head',E('h2','',title),button('Kapat ×',()=>{if(!busy)d.close()},'outline')),body);d.addEventListener('cancel',e=>{if(busy)e.preventDefault()});d.addEventListener('close',()=>d.remove());document.body.append(d);d.showModal();return d}
 function showCart(){
  const content=E('div','store-cart-body'),d=dialog('Sepetim ve ödeme',content);
  const reference='KS-'+Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('').toUpperCase();
  const receipt=E('input','store-receipt-input');receipt.type='file';receipt.accept=RECEIPT_TYPES.join(',');receipt.required=true;
  const copy=async(value)=>{try{await navigator.clipboard.writeText(value);notify('Kopyalandı.')}catch{prompt('Kopyalayın',value)}};
  const bankLine=(label,value)=>E('div','store-bank-line',E('div','',E('small','meta',label),E('strong','',value)),button('Kopyala',()=>copy(value),'outline'));
  const bank=E('section','store-bank-card',E('h3','','Havale / EFT bilgileri'),bankLine('Alıcı',SHOP_BANK.recipient),bankLine('IBAN',SHOP_BANK.iban),bankLine('Havale açıklaması',reference),E('p','meta','Ödeme yapmadan önce kulüpten stok ve teslimat teyidi alın. Ürün toplamını banka uygulamanızdan gönderin; varsa gönderim ücretini kulüple netleştirin.'),button('Stok ve teslimat için kulübe ulaş',()=>window.open('https://wa.me/905555858397','_blank','noopener'),'outline'));
  const proof=E('div','store-receipt-box',E('label','','Ödeme dekontu (PDF / JPG / PNG / WebP, en fazla 2 MB)',receipt),E('p','meta','Dekont yalnızca yetkili yöneticinin erişimine açılır ve 90 gün saklanır. Gereksiz kişisel bilgileri kapatın. Yüklemek ödemenin onaylandığı anlamına gelmez.'));
  const name=E('input',''),phone=E('input',''),address=E('textarea','');name.placeholder='Ad soyad';name.autocomplete='name';name.required=true;phone.placeholder='Telefon numarası';phone.type='tel';phone.autocomplete='tel';phone.required=true;address.placeholder='Mahalle, sokak, bina, daire, ilçe ve il';address.autocomplete='street-address';address.required=true;
  const render=()=>{
   const products=rows(),list=cartItems().map(item=>{const r=products.find(p=>p.id===item.productId);const key=item.productId+':'+item.size;const decrease=()=>{if(busy)return;if(item.quantity===1)cart.delete(key);else item.quantity--;updateCount();render()};const increase=()=>{if(busy)return;if(item.quantity>=10||count()>=20)return notify('Adet sınırına ulaştınız.');item.quantity++;updateCount();render()};return E('div','store-cart-line',E('div','store-cart-info',E('strong','',r?.title||'Artık satışta olmayan ürün'),E('small','','Beden: '+item.size),E('strong','',formatPrice(item.expectedPrice*item.quantity))),E('div','store-quantity',button('−',decrease,'outline'),E('span','',item.quantity),button('+',increase,'outline'),button('Sil',()=>{if(busy)return;cart.delete(key);updateCount();render()},'outline')))});
   if(!list.length){content.replaceChildren(E('p','','Sepetiniz şu anda boş.'),button('Alışverişe devam et',()=>d.close()));return}
   const status=E('p','meta','');status.setAttribute('role','status');
   const submit=E('button','store-checkout-submit','Dekontu yükle ve siparişi gönder');submit.type='submit';submit.disabled=busy||!isOnline();
   const form=E('form','store-checkout-form',E('h3','','Teslimat bilgileri'),E('label','','Ad soyad',name),E('label','','Telefon',phone),E('label','','Açık teslimat adresi',address),E('p','meta','Bilgileriniz yalnızca sipariş ve teslimat için kulüp yöneticisine iletilir.'),proof,submit,status);
   form.addEventListener('submit',async e=>{e.preventDefault();if(busy||!isOnline())return;let lines;try{lines=orderLines({items:cartItems()},rows())}catch(err){status.textContent=err.message;return}if(!name.value.trim()||!phone.value.trim()||!address.value.trim()){status.textContent='Teslimat bilgilerini doldurun.';return}const file=receipt.files?.[0];if(!file||!RECEIPT_TYPES.includes(file.type)||file.size>RECEIPT_MAX){status.textContent='Lütfen 2 MB veya daha küçük geçerli bir dekont yükleyin.';return}
    busy=true;onPending(true);submit.disabled=true;status.textContent='Dekont ve sipariş kaydediliyor…';try{const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(Error('Dekont okunamadı.'));reader.readAsDataURL(file)});const result=await submitOrder({reference,receipt:{type:file.type,base64:data},items:cartItems().map(i=>({...i})),name:name.value,phone:phone.value,address:address.value});cart.clear();updateCount();name.value=phone.value=address.value='';d.close();onPayment(result,lines.quantity)}catch(err){status.textContent=err.message}finally{busy=false;onPending(false);submit.disabled=false}});
   content.replaceChildren(E('div','store-cart-list',...list),E('div','store-total',E('span','','Ürün toplamı'),E('strong','',formatPrice(total()))),bank,form)
  };render();
 }
 function productCard(r){
  const price=productPrice(r.price),sizes=normalizeSizes(r.sizes);let selected='';
  const choices=E('div','store-size-options');const message=E('p','store-size-message','');message.setAttribute('role','status');
  const optionButtons=sizes.map(size=>{const b=button(size,()=>{selected=size;for(const x of optionButtons){x.classList.toggle('selected',x===b);x.setAttribute('aria-pressed',String(x===b))}message.textContent='';},'store-size');b.setAttribute('aria-pressed','false');b.setAttribute('aria-label',r.title+' beden '+size);return b});
  choices.append(...optionButtons);
  const buy=button('Sepete ekle',()=>{if(!selected){message.textContent='Önce beden seçin.';return}add(r,selected);message.textContent=selected+' beden • Sepete eklendi';},'store-add');buy.setAttribute('aria-label',r.title+' sepete ekle');buy.disabled=!isOnline();
  const description=E('details','store-description',E('summary','','Ürün detayları'),E('p','',r.body||''));
  return E('article','store-product card',E('div','store-category-tag',r.category||'Kulüp Ürünleri'),photo(r.image,r.title),E('div','store-product-body',E('h2','',r.title),description,E('div','store-price',E('strong','',price?formatPrice(price):(r.price||'Fiyat açıklanmadı')),E('span','meta',r.id.startsWith('store-forma-')?'Forma + şort • takım fiyatı':'Ürün fiyatı')),sizes.length&&price?E('div','store-size-block',E('span','','Beden seçin'),choices,message,buy):E('p','meta','Şu anda uygulamadan siparişe açık değil.'),r.website?link('Ürün / iletişim',r.website):null))
 }
 function view(){
  const products=rows(),categories=[...new Set(products.map(r=>r.category||'Kulüp Ürünleri'))];if(category&&!categories.includes(category))category='';
  const list=E('div','store-product-grid'),filters=E('div','store-categories'),search=E('input','store-search'),sorter=E('select','store-sort');search.type='search';search.placeholder='Ürün ara…';search.setAttribute('aria-label','Mağaza1956 ürün ara');search.value=query;sorter.setAttribute('aria-label','Ürünleri sırala');
  for(const [v,t] of [['featured','Öne çıkanlar'],['low','Fiyat artan'],['high','Fiyat azalan']]){const o=E('option','',t);o.value=v;sorter.append(o)}sorter.value=sort;
  const label=E('p','store-result-count');
  const renderList=()=>{let visible=products.filter(p=>(!category||(p.category||'Kulüp Ürünleri')===category)&&(!query||clean(p.title+' '+p.body+' '+p.category).includes(clean(query))));if(sort==='low'||sort==='high')visible.sort((a,b)=>sort==='high'?(productPrice(b.price)||0)-(productPrice(a.price)||0):(productPrice(a.price)??Infinity)-(productPrice(b.price)??Infinity));else visible.sort((a,b)=>Number(b.id.startsWith('store-forma-'))-Number(a.id.startsWith('store-forma-')));
   label.textContent=visible.length+' ürün';list.replaceChildren(...visible.map(productCard));if(!visible.length)list.append(E('p','','Aramanıza uygun ürün bulunamadı.'))};
  const renderFilters=()=>filters.replaceChildren(...['',...categories].map(c=>{const b=button(c||'Tüm ürünler',()=>{category=c;renderFilters();renderList()},'store-filter'+(category===c?' selected':''));b.setAttribute('aria-pressed',String(category===c));return b}));
  search.addEventListener('input',()=>{query=search.value;renderList()});sorter.addEventListener('change',()=>{sort=sorter.value;renderList()});
  displayCartButton=button('',showCart,'store-cart-button');displayCartButton.setAttribute('aria-label','Alışveriş sepetim');updateCount();renderFilters();renderList();
  const logo=E('img','magaza-store-logo');logo.src='/media/magaza1956-logo.webp';logo.alt='Mağaza1956';return E('div','storefront',E('section','store-hero magaza-store-hero',E('div','',E('p','store-eyebrow','RESMÎ KULÜP MAĞAZASI'),E('h1','',logo),E('p','','1956’dan beri aynı renkler.')),displayCartButton),E('div','store-benefits',E('span','','● Resmî kulüp ürünleri'),E('span','','● Havale / EFT'),E('span','','● Stok ve teslimat teyidi')),E('section','store-catalog',filters,E('div','store-tools',search,sorter),label,list))
 }
 return {view,showCart};
}
