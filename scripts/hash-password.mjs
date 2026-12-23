import {randomBytes,scryptSync} from 'node:crypto';
const chunks=[];for await(const c of process.stdin)chunks.push(c);
const password=Buffer.concat(chunks).toString().replace(/\r?\n$/,'');
if(password.length<14||password.length>200){console.error('14–200 karakter uzunluğunda parola gerekli.');process.exit(1)}
const salt=randomBytes(16).toString('hex');console.log(salt+':'+scryptSync(password,salt,64).toString('hex'));
