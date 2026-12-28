import {mkdir,copyFile} from 'node:fs/promises';
const from=new URL('../node_modules/mediabunny/',import.meta.url);
const to=new URL('../public/vendor/cast/',import.meta.url);
await mkdir(to,{recursive:true});
for(const [source,dest] of [['dist/bundles/mediabunny.min.mjs','mediabunny.mjs'],['dist/bundles/mediabunny.worker.js','mediabunny.worker.js'],['LICENSE','MEDIABUNNY-LICENSE.txt']]){
 await copyFile(new URL(source,from),new URL(dest,to));
}

// Esame OCR runs completely on the user's device. Build pinned, same-origin assets
// so no external CDN, cookie, or large legacy language download is required.
const ocr=new URL('../public/vendor/ocr/',import.meta.url);
await mkdir(ocr,{recursive:true});
for(const [path,name] of [
 ['tesseract.js/dist/tesseract.min.js','tesseract.min.js'],
 ['tesseract.js/dist/tesseract.min.js.LICENSE.txt','TESSERACT-LICENSE.txt'],
 ['tesseract.js/LICENSE.md','TESSERACT-APACHE-LICENSE.txt'],
 ['tesseract.js/dist/worker.min.js','worker.min.js'],
 ['tesseract.js/dist/worker.min.js.LICENSE.txt','WORKER-LICENSE.txt'],
 ['tesseract.js-core/tesseract-core-lstm.wasm.js','tesseract-core-lstm.wasm.js'],
 ['tesseract.js-core/tesseract-core-simd-lstm.wasm.js','tesseract-core-simd-lstm.wasm.js'],
 ['tesseract.js-core/LICENSE','TESSERACT-CORE-LICENSE.txt'],
 ['@tesseract.js-data/tur/4.0.0_best_int/tur.traineddata.gz','tur.traineddata.gz'],
 ['@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz','eng.traineddata.gz'],
 ['heic-to/dist/csp/heic-to.min.js','heic-to.mjs'],
 ['heic-to/LICENSE','HEIC-TO-LICENSE.txt'],
]){
 await copyFile(new URL('../node_modules/'+path,import.meta.url),new URL(name,ocr));
}
