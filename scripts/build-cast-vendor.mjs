import {mkdir,copyFile} from 'node:fs/promises';
const from=new URL('../node_modules/mediabunny/',import.meta.url);
const to=new URL('../public/vendor/cast/',import.meta.url);
await mkdir(to,{recursive:true});
for(const [source,dest] of [['dist/bundles/mediabunny.min.mjs','mediabunny.mjs'],['dist/bundles/mediabunny.worker.js','mediabunny.worker.js'],['LICENSE','MEDIABUNNY-LICENSE.txt']]){
 await copyFile(new URL(source,from),new URL(dest,to));
}
