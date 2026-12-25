import {canonicalTeamKey} from './team-crests.js?v=97';
const media=(src,caption)=>Object.freeze({src:'/media/'+src,caption});
export const CLUB_MEDIA=Object.freeze({
 white:media('takim-beyaz.webp','Kulüp arşivi • Beyaz formalı takımımız'),
 black:media('takim-siyah.webp','Kulüp arşivi • Siyah formalı takımımız'),
 soma:media('soma-mucadele.webp','13 Aralık 2026 • Soma deplasmanı • Fotoğraf: Soma’da Spor / Cevdet Yıldırım'),
 result:media('golmarmara-ozet.webp','19 Aralık 2026 • Kayalıoğluspor TV maç özeti grafiği'),
 crest:Object.freeze({src:'/club-logo.png',caption:'Kayalıoğluspor arması'})
});
export const archiveMedia=[CLUB_MEDIA.black,CLUB_MEDIA.white,CLUB_MEDIA.soma,CLUB_MEDIA.result];
const newsKeys={'press-2026-0':'result','press-2026-1':'black','press-2026-2':'soma','press-2026-3':'black','press-2026-4':'white','press-2026-5':'black','press-2026-6':'white','press-2026-7':'black','press-2026-8':'crest','press-2026-goerdes':'white','press-2026-karabulut':'black'};
function supplied(row){try{const url=new URL(row.image);if(url.protocol==='https:'&&!url.username&&!url.password)return {src:row.image,caption:row.imageCaption||''}}catch{}return null}
export function newsMedia(row){return supplied(row)||CLUB_MEDIA[newsKeys[row.id]]||CLUB_MEDIA.white}
export function matchMedia(row){
 const custom=supplied(row);if(custom)return custom;
 const date=String(row.date||'').slice(0,10),teams=[canonicalTeamKey(row.home),canonicalTeamKey(row.away)];
 if(!teams.includes('kayalioglu'))return null;
 if(date==='2026-12-13'&&teams.includes('turgutalp'))return CLUB_MEDIA.soma;
 if(date==='2026-12-19'&&teams.includes('golmarmara'))return CLUB_MEDIA.result;
 if(date==='2026-12-06'&&teams.includes('kirkagacaltay'))return CLUB_MEDIA.white;
 return null;
}
