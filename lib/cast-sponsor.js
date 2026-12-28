// Dedicated high-resolution broadcast-logo upload, not a public sponsor listing.
export const CAST_SPONSOR_MAX=2_000_000;
export const CAST_SPONSOR_TTL=86400;
export function validateCastSponsor(body){
 const {type,base64}=body||{};
 if(!['image/png','image/jpeg','image/webp'].includes(type)||typeof base64!=='string'||base64.length>Math.ceil(CAST_SPONSOR_MAX/3)*4||!(/^[A-Za-z0-9+/]+={0,2}$/).test(base64)||base64.length%4!==0)throw Error('PNG, JPG veya WebP; en fazla 2 MB yayın görseli yükleyin.');
 const b=Buffer.from(base64,'base64');
 if(b.length<16||b.length>CAST_SPONSOR_MAX)throw Error('Yayın görseli çok büyük veya geçersiz.');
 const valid=type==='image/jpeg'?b[0]===255&&b[1]===216&&b[2]===255&&b[b.length-2]===255&&b[b.length-1]===217:type==='image/png'?b.subarray(0,8).toString('hex')==='89504e470d0a1a0a'&&b.subarray(12,16).toString('ascii')==='IHDR':b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP';
 if(!valid)throw Error('Görsel dosyasını doğrulayamadım.');
 return {type,base64};
}

// Permanent admin-only broadcast archive; separate from the public club sponsor list.
export const CAST_ARCHIVE_LIMIT=30;
export const CAST_ARCHIVE_KEY='ks:cast:sponsors:archive:v1';
export const CAST_ARCHIVE_HIDDEN='ks:cast:sponsors:hidden:v1';
export function sponsorArchiveName(value){return String(value||'Sponsor logosu').normalize('NFC').replace(/[<>\x00-\x1f\x7f]/g,'').trim().slice(0,100)||'Sponsor logosu'}
export function sponsorArchiveRows(values){return (Array.isArray(values)?values:[]).flatMap(v=>{try{const r=JSON.parse(v);return /^[a-f0-9]{64}$/.test(r.id)&&typeof r.name==='string'?[{id:r.id,name:sponsorArchiveName(r.name),sourceId:typeof r.sourceId==='string'?r.sourceId:'',created:Number(r.created)||0}]:[]}catch{return []}}).sort((a,b)=>a.created-b.created).slice(0,CAST_ARCHIVE_LIMIT)}
