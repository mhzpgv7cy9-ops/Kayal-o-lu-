// Shared by the page and service worker. No network, user data or server storage.
(function(root){
 const MAX_AGE=30*86400000;
 function reduce(rows,action,now=Date.now()){
  rows=Array.isArray(rows)?rows.filter(r=>r&&typeof r.id==='string'&&Number.isFinite(r.at)&&r.at>=now-MAX_AGE):[];
  if(action.type==='receive'&&typeof action.id==='string'&&action.id.length>0&&action.id.length<=128&&!rows.some(r=>r.id===action.id)){
   rows.push({id:action.id,at:now,read:false});
  }else if(action.type==='read'){
   rows=rows.map(r=>r.id===action.id?{...r,read:true}:r);
  }else if(action.type==='readThrough'){
   rows=rows.map(r=>r.at<=action.at?{...r,read:true}:r);
  }
  return rows;
 }
 const count=rows=>rows.filter(r=>!r.read).length;
 let dbPromise;
 function db(){
  if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
   const request=root.indexedDB.open('ks-notice-badge',1);
   request.onupgradeneeded=()=>request.result.createObjectStore('state');
   request.onsuccess=()=>resolve(request.result);
   request.onerror=()=>reject(request.error);
  }).catch(e=>{dbPromise=null;throw e});
  return dbPromise;
 }
 async function update(action={type:'count'}){
  const database=await db();
  return new Promise((resolve,reject)=>{
   const tx=database.transaction('state','readwrite'),store=tx.objectStore('state');
   const req=store.get('receipts');let result=0;
   req.onsuccess=()=>{const rows=reduce(req.result,action);result=count(rows);store.put(rows,'receipts')};
   tx.oncomplete=()=>resolve(result);
   tx.onerror=tx.onabort=()=>reject(tx.error||Error('Bildirim sayacı okunamadı'));
  });
 }
 async function native(n,nav=root.navigator){
  try{if(n>0&&typeof nav?.setAppBadge==='function')await nav.setAppBadge(n);else if(n===0&&typeof nav?.clearAppBadge==='function')await nav.clearAppBadge();else if(n===0&&typeof nav?.setAppBadge==='function')await nav.setAppBadge(0)}catch{}
 }
 // Only public push contents; private order notices never enter this local history.
 function publicSnapshot(row){
  if(!row||row.page==='admin'||typeof row.id!=='string'||!/^[a-zA-Z0-9-]{1,128}$/.test(row.id)||typeof row.title!=='string'||typeof row.body!=='string')return null;
  return {id:row.id,title:row.title.slice(0,100),body:row.body.slice(0,700),page:['matches','news','tv','home'].includes(row.page)?row.page:'home',matchId:typeof row.matchId==='string'&&/^[a-zA-Z0-9-]{1,80}$/.test(row.matchId)?row.matchId:undefined,created:Number.isFinite(row.created)?row.created:Date.now()};
 }
 async function snapshots(row){
  const database=await db();
  return new Promise((resolve,reject)=>{
   const tx=database.transaction('state',row?'readwrite':'readonly'),store=tx.objectStore('state'),req=store.get('public-notices');let result=[];
   req.onsuccess=()=>{result=(Array.isArray(req.result)?req.result:[]).map(publicSnapshot).filter(r=>r&&r.created>=Date.now()-MAX_AGE);
    if(row){const clean=publicSnapshot(row);if(clean){result=[clean,...result.filter(r=>r.id!==clean.id)].sort((a,b)=>b.created-a.created).slice(0,200);store.put(result,'public-notices')}}
   };
   tx.oncomplete=()=>resolve(result);tx.onerror=tx.onabort=()=>reject(tx.error||Error('Bildirim kaydı okunamadı'));
  });
 }
 // A notification tap can wake an existing iOS PWA without navigating it or
 // delivering a message. Share a short-lived, one-time routing intent via IDB.
 // Store only the opaque notice ID, tap token and timestamp, never title/body.
 const OPEN_TTL=10*60*1000;
 function normalizeOpen(row,now=Date.now()){
  if(!row||typeof row.id!=='string'||!/^([a-zA-Z0-9-]{1,128})$/.test(row.id)||typeof row.token!=='string'||!/^([a-zA-Z0-9-]{1,128})$/.test(row.token)||!Number.isFinite(row.at)||row.at<now-OPEN_TTL||row.at>now+30000)return null;
  return {id:row.id,token:row.token,at:row.at};
 }
 function reduceOpen(previous,action={},now=Date.now()){
  const old=normalizeOpen(previous,now);
  if(action.type==='save'){const next=normalizeOpen(action.intent,now);return next&&(!old||next.at>=old.at)?next:old}
  if(action.type==='ack'&&old?.token===action.token)return null;
  return old;
 }
 async function pendingOpen(action={type:'read'}){
  const database=await db();
  return new Promise((resolve,reject)=>{
   const tx=database.transaction('state','readwrite'),store=tx.objectStore('state'),req=store.get('notice-open');let result=null;
   req.onsuccess=()=>{result=reduceOpen(req.result,action);if(result)store.put(result,'notice-open');else store.delete('notice-open')};
   tx.oncomplete=()=>resolve(result);tx.onerror=tx.onabort=()=>reject(tx.error||Error('Bildirim yönlendirmesi okunamadı'));
  });
 }
 root.KSNoticeBadge={reduce,count,update,native,publicSnapshot,snapshots,normalizeOpen,reduceOpen,pendingOpen};
})(globalThis);
