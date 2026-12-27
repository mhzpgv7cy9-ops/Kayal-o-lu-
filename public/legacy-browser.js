// iOS 15.x Safari (including iPhone 7): newer client-only conveniences
// must not stop the app from loading. Never replace working native APIs.
(function(root){
 const Signal=root.AbortSignal;
 if(Signal&&typeof Signal.timeout!=='function'&&typeof root.AbortController==='function'){
  Object.defineProperty(Signal,'timeout',{configurable:true,writable:true,value:function(ms){
   const n=Number(ms);
   if(!Number.isFinite(n)||n<0)throw new RangeError('Invalid timeout');
   const controller=new root.AbortController();
   root.setTimeout(function(){controller.abort();},Math.min(n,2147483647));
   return controller.signal;
  }});
 }
 const crypto=root.crypto;
 if(crypto&&typeof crypto.randomUUID!=='function'&&typeof crypto.getRandomValues==='function'){
  Object.defineProperty(crypto,'randomUUID',{configurable:true,writable:true,value:function(){
   const bytes=crypto.getRandomValues(new Uint8Array(16));
   bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
   const h=Array.from(bytes,function(b){return b.toString(16).padStart(2,'0');}).join('');
   return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
  }});
 }
 if(typeof Object.hasOwn!=='function')Object.defineProperty(Object,'hasOwn',{configurable:true,writable:true,value:function(o,k){return Object.prototype.hasOwnProperty.call(o,k);}});
 if(typeof Array.prototype.at!=='function')Object.defineProperty(Array.prototype,'at',{configurable:true,writable:true,value:function(index){
  if(this===null||this===undefined)throw new TypeError('Invalid array');
  const n=Math.trunc(Number(index)||0),i=n<0?this.length+n:n;
  return i>=0&&i<this.length?this[i]:undefined;
 }});
})(typeof globalThis==='object'?globalThis:self);
