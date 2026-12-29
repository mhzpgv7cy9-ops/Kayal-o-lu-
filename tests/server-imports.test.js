import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync,existsSync} from 'node:fs';import {fileURLToPath} from 'node:url';import {resolve,dirname} from 'node:path';
test('all transitive relative club-function imports are literal traceable file paths (no query or fragment)',()=>{
 const root=fileURLToPath(new URL('..',import.meta.url)),seen=new Set();
 function visit(p){if(seen.has(p))return;seen.add(p);const text=readFileSync(p,'utf8');for(const match of text.matchAll(/^\s*import\s+(?:[^;\n]+?\s+from\s+)?['"]([^'"]+)['"]/gm)){const id=match[1];if(!id.startsWith('.'))continue;assert.doesNotMatch(id,/[?#]/,'server import must not use cache-busting query: '+p+' '+id);const target=resolve(dirname(p),id);assert.ok(existsSync(target),target);visit(target)}}
 visit(resolve(root,'api/club.js'));for(const p of ['lib/model.js','public/appearance.js','public/team-crests.js','public/weather-forecast.js','public/smart-matchday.js','public/academy.js','public/magazine-reader.js'])assert.ok(seen.has(resolve(root,p)),p);
 const config=JSON.parse(readFileSync(resolve(root,'vercel.json'),'utf8'));assert.equal(config.functions['api/club.js'].includeFiles,'public/*.js');assert.deepEqual(config.git.deploymentEnabled,{'*':false,main:true});
});
test('PWA caches bare shared server-compatible modules and versioned browser imports',()=>{const sw=readFileSync(new URL('../public/sw.js',import.meta.url),'utf8');for(const p of ['/team-crests.js','/smart-matchday.js']){assert.ok(sw.includes("'"+p+"'"));assert.ok(sw.includes("'"+p+"?v=162'"))}assert.match(sw,/ks-shell-v208/)});

test('offline homepage cache includes exact URLs of every static app import including legacy aliases',()=>{
 const sw=readFileSync(new URL('../public/sw.js',import.meta.url),'utf8'),seen=new Set();
 function visit(url){if(seen.has(url))return;seen.add(url);assert.ok(sw.includes("'"+url+"'"),url+' not cached');const src=readFileSync(new URL('../public'+url.split('?')[0],import.meta.url),'utf8');for(const m of src.matchAll(/(?:from\s*|import\s*)['"](\.\/[^'"]+)['"]/g))visit('/'+m[1].slice(2))}
 visit('/app.js?v=208');
});
