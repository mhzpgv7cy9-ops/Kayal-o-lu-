// Local club artwork; no third-party requests are made on supporters' devices.
const paths=Object.freeze({
 kayalioglu:'/club-logo.png',
 karabulut:'/crests/karabulut.png',
 karakurt:'/crests/karakurt.png',
 akhisar1922:'/crests/akhisar1922.png',
 kirkagacaltay:'/crests/kirkagac-altay.png',
 turgutalp:'/crests/turgutalp.png',
 golmarmara:'/crests/golmarmara.png'
});
const aliases=Object.freeze({
 karakurtkasabasi:'karakurt',
 kirkagacaltaygordes:'kirkagacaltay',
 kirkagacaltaysporgordes:'kirkagacaltay'
});
export function crestFor(name){
 const normalized=String(name??'').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').replace(/[^a-z0-9]/g,'');
 const key=normalized.replace(/(?:genclikvespor|genclikspor|genclik|gnc|spor|sk)?kulubu$/,'').replace(/(?:genclikvespor|genclikspor|genclik|gnc|spor|sk)$/,'');
 return Object.hasOwn(paths,key)?paths[key]:Object.hasOwn(aliases,key)?paths[aliases[key]]:null;
}
