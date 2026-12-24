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
  try{if(n>0&&typeof nav?.setAppBadge==='function')await nav.setAppBadge(n);else if(n===0&&typeof nav?.clearAppBadge==='function')await nav.clearAppBadge()}catch{}
 }
 root.KSNoticeBadge={reduce,count,update,native};
})(globalThis);
