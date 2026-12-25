import {travelHandler} from '../lib/away-travel-core.js';
async function redis(...cmd){
 const url=process.env.UPSTASH_REDIS_REST_URL||process.env.KV_REST_API_URL,token=process.env.UPSTASH_REDIS_REST_TOKEN||process.env.KV_REST_API_TOKEN;
 if(!url||!token)throw Error('Storage unavailable');
 const r=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(cmd),signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error('Storage unavailable');const data=await r.json();if(data.error)throw Error('Storage unavailable');return data.result;
}
export default travelHandler({redis});
