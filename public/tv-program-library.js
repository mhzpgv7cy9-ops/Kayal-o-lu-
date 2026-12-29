// A 24-hour repeating programme made from verified, same-origin video assets.
// Programmes repeat; these are not 24 hours of unique footage or a remote live feed.
import {clockSlot} from './tv-schedule.js?v=224';
export const TV_PROGRAM_SOURCES='/media/ks-tv-program-sources.txt';
export const TV_LIBRARY=Object.freeze({
 world:{id:'world',title:'Dünya ve Türkiye Spor Haberleri',url:'/media/ks-tv-world.mp4',duration:44,edition:'29 Aralık 2026 • haber derlemesi'},
 manisa:{id:'manisa',title:'Manisa Amatör Ligler',url:'/media/ks-tv-manisa.mp4',duration:54,edition:'29 Aralık 2026 • 9 grup'},
 akhisar:{id:'akhisar',title:'Akhisar Grubu Haber Bülteni',url:'/media/cast-news-bulletin.mp4',duration:142,edition:'29 Aralık 2026 • kulüp yapımı'},
 tactics:{id:'tactics',title:'Futbolun Taktik Tahtası',url:'/media/ks-tv-tactics.mp4',duration:41,edition:'Eğitim • CC BY-SA 4.0'},
 fans:{id:'fans',title:'Tribünün Sesi',url:'/media/ks-tv-fans.mp4',duration:30,edition:'Arşiv • Uganda • CC0 görüntüler'},
 buvuma:{id:'buvuma',title:'Dünyadan Amatör Futbol: Buvuma – Busiro',url:'/media/ks-tv-buvuma.mp4',duration:151,edition:'11 Ağustos 2024 • CC BY-SA 4.0'},
 'sal-a':{id:'sal-a',title:'Süper Amatör Lig • A Grubu',url:'/media/ks-tv-sal-a.mp4',duration:31,edition:'30 Aralık 2026 • arşiv / bilgi'},
 'sal-b':{id:'sal-b',title:'Süper Amatör Lig • B Grubu',url:'/media/ks-tv-sal-b.mp4',duration:30,edition:'30 Aralık 2026 • arşiv / bilgi'},
 'sal-c':{id:'sal-c',title:'Süper Amatör Lig • C Grubu',url:'/media/ks-tv-sal-c.mp4',duration:36,edition:'30 Aralık 2026 • arşiv / bilgi'},
 'birinci-akhisar':{id:'birinci-akhisar',title:'1. Amatör • Akhisar',url:'/media/ks-tv-birinci-akhisar.mp4',duration:34,edition:'30 Aralık 2026 • arşiv / bilgi'},
 'birinci-alasehir':{id:'birinci-alasehir',title:'1. Amatör • Alaşehir',url:'/media/ks-tv-birinci-alasehir.mp4',duration:33,edition:'30 Aralık 2026 • arşiv / bilgi'},
 'birinci-merkeza':{id:'birinci-merkeza',title:'1. Amatör • Merkez A',url:'/media/ks-tv-birinci-merkeza.mp4',duration:34,edition:'30 Aralık 2026 • arşiv / bilgi'},
 'birinci-merkezb':{id:'birinci-merkezb',title:'1. Amatör • Merkez B',url:'/media/ks-tv-birinci-merkezb.mp4',duration:32,edition:'30 Aralık 2026 • arşiv / bilgi'},
 'birinci-salihli':{id:'birinci-salihli',title:'1. Amatör • Salihli',url:'/media/ks-tv-birinci-salihli.mp4',duration:32,edition:'30 Aralık 2026 • arşiv / bilgi'},
 'birinci-turgutlu':{id:'birinci-turgutlu',title:'1. Amatör • Turgutlu',url:'/media/ks-tv-birinci-turgutlu.mp4',duration:35,edition:'30 Aralık 2026 • arşiv / bilgi'},
 'coach':{id:'coach',title:'Teknik direktörün değerlendirmesi',url:'/media/ks-tv-coach.mp4',duration:40,edition:'30 Aralık 2026 • arşiv / bilgi'},
 'fourgoals':{id:'fourgoals',title:'Dört gollü galibiyet',url:'/media/ks-tv-fourgoals.mp4',duration:39,edition:'30 Aralık 2026 • arşiv / bilgi'},
 'awayrun':{id:'awayrun',title:'Deplasmanda üç galibiyet',url:'/media/ks-tv-awayrun.mp4',duration:36,edition:'30 Aralık 2026 • arşiv / bilgi'},
 'karabulut':{id:'karabulut',title:'Sıradaki maç: Karabulut',url:'/media/ks-tv-karabulut.mp4',duration:37,edition:'30 Aralık 2026 • arşiv / bilgi'},
 'superkupa':{id:'superkupa',title:'Süper Kupa takvimi',url:'/media/ks-tv-superkupa.mp4',duration:36,edition:'30 Aralık 2026 • arşiv / bilgi'},
 'transfer':{id:'transfer',title:'Ara transfer dönemi',url:'/media/ks-tv-transfer.mp4',duration:40,edition:'30 Aralık 2026 • arşiv / bilgi'},
 'basketbol':{id:'basketbol',title:'Kadınlar Türkiye Kupası',url:'/media/ks-tv-basketbol.mp4',duration:39,edition:'30 Aralık 2026 • arşiv / bilgi'},
 'globe':{id:'globe',title:'Dünya futbol ödülleri',url:'/media/ks-tv-globe.mp4',duration:38,edition:'30 Aralık 2026 • arşiv / bilgi'},
 'ofsayt':{id:'ofsayt',title:'Futbolun kuralları: Ofsayt',url:'/media/ks-tv-ofsayt.mp4',duration:40,edition:'30 Aralık 2026 • arşiv / bilgi'}
});
const all=Object.keys(TV_LIBRARY);
const focus=["world","globe","sal-a","sal-b","sal-c","birinci-akhisar","birinci-alasehir","birinci-merkeza","birinci-merkezb","birinci-salihli","birinci-turgutlu","ofsayt","basketbol","transfer","buvuma","coach","fans","awayrun","fourgoals","karabulut","akhisar","tactics","superkupa","manisa"];
export function programmeOrder(hour){const featured=focus[hour]||"world";return [...new Set([featured,"world","manisa","akhisar",...all])] }
export function programmeAt(now=Date.now()){
 const slot=clockSlot(now),start=now-((slot.minute*60+slot.second)*1000+now%1000);
 const order=programmeOrder(slot.hour).map(id=>TV_LIBRARY[id]);const cycleLength=order.reduce((s,v)=>s+v.duration,0);
 const seconds=(now-start)/1000,cycle=Math.floor(seconds/cycleLength);let elapsed=seconds-cycle*cycleLength;
 for(let i=0;i<order.length;i++){const item=order[i];if(elapsed<item.duration)return {...item,offset:elapsed,key:start+':'+cycle+':'+i,programme:slot.title,next:order[(i+1)%order.length].title};elapsed-=item.duration}
 return {...order[0],offset:0,key:start+':0:0',programme:slot.title,next:order[1].title};
}
