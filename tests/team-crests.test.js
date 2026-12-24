import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {crestFor} from '../public/team-crests.js';
const teams={
 'Kayalıoğluspor':'/club-logo.png',
 'KAYALIOĞLU':'/club-logo.png',
 'Karabulutspor':'/crests/karabulut.png',
 'Karakurt Gençlikspor':'/crests/karakurt.png',
 'KARAKURT GNÇ.':'/crests/karakurt.png',
 'Akhisar 1922 Spor':'/crests/akhisar1922.png',
 'AKHİSAR 1922':'/crests/akhisar1922.png',
 'Kırkağaç Altay':'/crests/kirkagac-altay.png',
 'Kırkağaç Altay (Gördes)':'/crests/kirkagac-altay.png',
 'Turgutalp Gençlikspor':'/crests/turgutalp.png',
 'TURGUTALP GNÇ.':'/crests/turgutalp.png',
 'Gölmarmaraspor':'/crests/golmarmara.png'
};
test('exact club names and official list abbreviations resolve to distinct local crests',()=>{
 for(const [name,path] of Object.entries(teams))assert.equal(crestFor(name),path,name);
 for(const path of new Set(Object.values(teams)))if(path.startsWith('/crests/')){
  const bytes=fs.readFileSync(new URL('../public'+path,import.meta.url));assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 }
});
test('unrecognized teams remain as their text names; no guessed or unsafe crest',()=>{
 for(const name of ['Akhisarspor','Altay','Gördesspor','Unknown team','../admin','constructor','__proto__'])assert.equal(crestFor(name),null,name);
});
