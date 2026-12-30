// Deployment origin is an operator-set HTTPS origin, never a request header.
export const LEGACY_CLUB_ORIGIN='https://kayaliogluspor.vercel.app';
export function configuredClubOrigin(env=process.env){
 const value=String(env.CLUB_PUBLIC_ORIGIN||'').trim();
 if(!value)return LEGACY_CLUB_ORIGIN;
 try{
  const u=new URL(value);
  if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.pathname!=='/'||!u.hostname)return '';
  const local=env.MIGRATION_LOCAL_TEST==='1'&&/^(?:localhost|127\.0\.0\.1)$/.test(u.hostname);
  if(!local&&(u.port||!u.hostname.includes('.')||/(?:^|\.)(?:local|localhost|internal|test)$/.test(u.hostname)||/^\d+\.\d+\.\d+\.\d+$/.test(u.hostname)))return '';
  return u.origin;
 }catch{return ''}
}
// Only club-owned asset paths are projected to the new host. Other providers,
// signed paths, arbitrary links and prose are unchanged. No database mutation.
export function migrateClubAsset(value,origin){
 if(typeof value!=='string'||!origin||origin===LEGACY_CLUB_ORIGIN||!value.startsWith(LEGACY_CLUB_ORIGIN+'/'))return value;
 let u;try{u=new URL(value)}catch{return value}
 if(u.origin!==LEGACY_CLUB_ORIGIN||u.username||u.password||u.hash)return value;
 const staticAsset=/^\/(?:media|crests|downloads|splash)\/[A-Za-z0-9_./-]+$/.test(u.pathname)&&!u.pathname.includes('..')&&!u.search;
 const clubAsset=u.pathname==='/api/club'&&u.searchParams.size===2&&['image','audio'].includes(u.searchParams.get('action'))&&/^[a-f0-9]{64}$/.test(u.searchParams.get('id')||'');
 const flag=/^\/(?:club-logo|club-icon-192|club-icon-512)\.png$/.test(u.pathname)&&!u.search;
 return staticAsset||clubAsset||flag?origin+u.pathname+u.search:value
}
export function projectClubAssets(value,origin){
 if(typeof value==='string'){
  // Magazine pageImages is a canonical newline-separated URL list, not free text.
  // Only project it when every line is an exact HTTPS URL.
  if(value.includes('\n')){const lines=value.split('\n');if(lines.length<=32&&lines.every(line=>/^https:\/\/[^\s]+$/.test(line)))return lines.map(line=>migrateClubAsset(line,origin)).join('\n')}
  return migrateClubAsset(value,origin)
 }
 if(Array.isArray(value))return value.map(v=>projectClubAssets(v,origin));
 if(value&&typeof value==='object'&&Object.getPrototypeOf(value)===Object.prototype)return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,projectClubAssets(v,origin)]));
 return value
}
