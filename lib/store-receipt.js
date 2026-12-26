import {RECEIPT_MAX,RECEIPT_TYPES} from '../public/store-core.js';
export const RECEIPT_TTL=90*86400;
export const validOrderRef=id=>typeof id==='string'&&/^KS-[A-F0-9]{32}$/.test(id);
export function validateReceipt(input){
 const {type,base64}=input||{};
 if(!RECEIPT_TYPES.includes(type)||typeof base64!=='string'||base64.length>4*Math.ceil(RECEIPT_MAX/3)||!/^[A-Za-z0-9+/]+={0,2}$/.test(base64))throw Error('Dekont PDF, JPG, PNG veya WebP ve en fazla 2 MB olmalıdır.');
 const b=Buffer.from(base64,'base64');
 if(b.length<8||b.length>RECEIPT_MAX||b.toString('base64')!==base64)throw Error('Dekont dosyası geçersiz.');
 const valid=type==='image/jpeg'?b[0]===255&&b[1]===216&&b[2]===255:type==='image/png'?b.subarray(0,8).toString('hex')==='89504e470d0a1a0a':type==='image/webp'?b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP':b.toString('ascii',0,5)==='%PDF-';
 if(!valid)throw Error('Dosya türü dekontla eşleşmiyor.');
 return {type,base64};
}
