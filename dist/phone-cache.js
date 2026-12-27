// Cache only the versioned mobile scene. A storage denial must never block entry.
(()=>{
 const prefix='solnyshko:'+new URL('.',location.href).pathname+':phone:';
 const version=prefix+'964';
 const state={hits:0,saved:0};
 let store;
 async function open(){
   if(!window.__homeVisual.phone||!window.isSecureContext)return null;
   try{
     if(!store)store=caches.open(version).catch(()=>null);
     return await store;
   }catch{return null}
 }
 async function load(url,options={},fresh=false){
   const cache=await open();
   if(cache&&!fresh){
     const hit=await cache.match(url).catch(()=>null);
     if(hit){state.hits++;return hit}
   }
   const response=await fetch(url,fresh?{...options,cache:'reload'}:options);
   if(cache&&response.status===200&&response.type==='basic'){
     // Use browser streams, without building another decoded GLB on the JS heap.
     try{cache.put(url,response.clone()).then(()=>state.saved++,()=>{})}catch{}
   }
   return response;
 }
 async function clean(){
   if(!await open())return;
   try{
     for(const name of await caches.keys()){
       if(name.startsWith(prefix)&&Number(name.slice(prefix.length))<964)await caches.delete(name);
     }
   }catch{}
 }
 window.phoneAssets={load,state,clean};
})();
