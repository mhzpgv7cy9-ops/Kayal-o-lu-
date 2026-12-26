import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
test('installed application name is Kayalıoğluspor on Android and iOS',()=>{
 const manifest=JSON.parse(readFileSync(new URL('../public/manifest.webmanifest',import.meta.url),'utf8'));
 const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
 assert.equal(manifest.name,'Kayalıoğluspor');
 assert.equal(manifest.short_name,'Kayalıoğluspor');
 assert.match(html,/<meta name="apple-mobile-web-app-title" content="Kayalıoğluspor">/);
 assert.match(html,/<meta name="application-name" content="Kayalıoğluspor">/);
 assert.match(html,/<title>Kayalıoğluspor<\/title>/);
 assert.equal(manifest.display,'standalone');
 assert.equal(manifest.id,'/');
});
