// A 24-hour repeating programme made from verified, same-origin video assets.
// Programmes repeat; these are not 24 hours of unique footage or a remote live feed.
import {clockSlot} from './tv-schedule.js?v=221';
export const TV_PROGRAM_SOURCES='/media/ks-tv-program-sources.txt';
export const TV_LIBRARY=Object.freeze({
 world:{id:'world',title:'Dünya ve Türkiye Spor Haberleri',url:'/media/ks-tv-world.mp4',duration:44,edition:'29 Aralık 2026 • haber derlemesi'},
 manisa:{id:'manisa',title:'Manisa Amatör Ligler',url:'/media/ks-tv-manisa.mp4',duration:54,edition:'29 Aralık 2026 • 9 grup'},
 akhisar:{id:'akhisar',title:'Akhisar Grubu Haber Bülteni',url:'/media/cast-news-bulletin.mp4',duration:142,edition:'29 Aralık 2026 • kulüp yapımı'},
 tactics:{id:'tactics',title:'Futbolun Taktik Tahtası',url:'/media/ks-tv-tactics.mp4',duration:41,edition:'Eğitim • CC BY-SA 4.0'},
 fans:{id:'fans',title:'Tribünün Sesi',url:'/media/ks-tv-fans.mp4',duration:30,edition:'Arşiv • Uganda • CC0 görüntüler'},
 buvuma:{id:'buvuma',title:'Dünyadan Amatör Futbol: Buvuma – Busiro',url:'/media/ks-tv-buvuma.mp4',duration:151,edition:'11 Ağustos 2024 • CC BY-SA 4.0'}
});
const all=['world','manisa','akhisar','tactics','fans','buvuma'];
const focus=[
 ['world','manisa','akhisar'],['buvuma','world'],['manisa','akhisar'],['akhisar','fans'],
 ['world','buvuma'],['manisa','akhisar'],['world','manisa','akhisar'],['world','tactics'],
 ['manisa','akhisar'],['manisa','buvuma'],['manisa','akhisar'],['tactics','fans'],
 ['world','manisa','akhisar'],['world','tactics'],['buvuma','manisa'],['akhisar','fans'],
 ['world','buvuma'],['manisa','akhisar'],['world','manisa','akhisar'],['akhisar','tactics'],
 ['world','manisa','akhisar'],['tactics','buvuma'],['manisa','world'],['akhisar','fans']
];
export function programmeOrder(hour){const first=['world','manisa','akhisar'];const prioritized=focus[hour]||all;return [...new Set([...first,...prioritized,...all]),...prioritized]}
export function programmeAt(now=Date.now()){
 const slot=clockSlot(now),start=now-((slot.minute*60+slot.second)*1000+now%1000);
 const order=programmeOrder(slot.hour).map(id=>TV_LIBRARY[id]);const cycleLength=order.reduce((s,v)=>s+v.duration,0);
 const seconds=(now-start)/1000,cycle=Math.floor(seconds/cycleLength);let elapsed=seconds-cycle*cycleLength;
 for(let i=0;i<order.length;i++){const item=order[i];if(elapsed<item.duration)return {...item,offset:elapsed,key:start+':'+cycle+':'+i,programme:slot.title,next:order[(i+1)%order.length].title};elapsed-=item.duration}
 return {...order[0],offset:0,key:start+':0:0',programme:slot.title,next:order[1].title};
}
