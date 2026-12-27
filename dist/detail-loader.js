/* V5.5 local geometry details: load each complete pack atomically, retaining original if a pack cannot be verified. */
(() => {
 'use strict';
 const report={loaded:[],failed:[],roots:0,removed:0,bytes:0};
 const safeName=/^Detail_(Living|KitchenBath|BedHall|Architecture)_[A-Za-z0-9_.-]+$/;
 const safePath=/^details\/(living|kitchen_bath|bed_hall|architecture|living58|kitchen58|bed58|curtain58)\/detail\.glb$/;
 const indexes=new WeakMap();
 function getUnique(root,name){
   let map=indexes.get(root);
   if(!map){map=new Map();root.traverse(o=>{for(const k of new Set([o.name,o.userData?.name]))if(k)map.set(k,map.has(k)?null:o)});indexes.set(root,map)}
   return map.get(name);
 }
 async function checkedBytes(pack){
  if(!safePath.test(pack.path)||!Number.isInteger(pack.bytes)||pack.bytes<=20||pack.bytes>12_000_000)throw Error('Размер/путь пакета');
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),60000);
  try{if(window.__homeGeometry)return await window.__homeGeometry.fetchModel(pack.path,pack,controller.signal);const r=await fetch('./'+pack.path,{signal:controller.signal,credentials:'same-origin'});if(!r.ok)throw Error('Не удалось загрузить пакет');const b=await r.arrayBuffer();
   if(b.byteLength!==pack.bytes)throw Error('Размер не совпал');
   const head=new DataView(b);if(head.getUint32(0,true)!==0x46546c67||head.getUint32(4,true)!==2||head.getUint32(8,true)!==b.byteLength)throw Error('Неверный GLB');
   if(window.crypto?.subtle&&pack.sha256){const h=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');if(h!==pack.sha256)throw Error('Контрольная сумма')};
   return b
  }finally{clearTimeout(timer)}
 }
 async function apply(zt,loader){
  let manifest;try{const r=await fetch('./details/manifest.json',{credentials:'same-origin'});if(!r.ok)return;manifest=await r.json()}catch(e){return}
  if(manifest.version!==1||!Array.isArray(manifest.packs)||manifest.packs.length>8)return;
  // Parallel network/decode, then deterministic atomic commits in room order.
  const parallel=Number(navigator.deviceMemory||4)<4?1:3;
  for(let offset=0;offset<manifest.packs.length;offset+=parallel){
  const results=await Promise.all(manifest.packs.slice(offset,offset+parallel).map(async pack=>{
   try{
    if(!Array.isArray(pack.roots)||pack.roots.length>120)throw Error('Неверный список объектов');
    const b=await checkedBytes(pack),g=await loader.parseAsync(b,'./');
    return {pack,g}
   }catch(e){return {pack,error:String(e.message||e)}}
  }));
  for(const item of results){
   const {pack,g}=item;if(item.error){report.failed.push({path:pack.path,error:item.error});continue}
   try{
    const names=new Set(),removed=new Set(),plan=[];
    if(pack.sharedMaterials){
     if(pack.path!=='details/curtain58/detail.glb')throw Error('Неожиданные общие материалы');
     const expected=new Set(['ChocFabric','Sheer','Curtain_hem_thread','Voile_hem_thread']),aliases=pack.sharedMaterials,shared=new Map();
     zt.traverse(o=>{if(o.isMesh)for(const m of Array.isArray(o.material)?o.material:[o.material])if(m&&expected.has(m.name)&&!shared.has(m.name))shared.set(m.name,m)});
     if(Object.keys(aliases).length!==4||shared.size!==4)throw Error('Материалы штор недоступны');
     for(const [alias,name] of Object.entries(aliases))if(alias!=='Curtain58_Ref_'+name||!expected.has(name))throw Error('Неверный материал');
     g.scene.traverse(o=>{if(!o.isMesh)return;const ms=Array.isArray(o.material)?o.material:[o.material];const mapped=ms.map(m=>{const target=shared.get(aliases[m.name]);if(!target)throw Error('Неверный материал штор');return target});o.material=Array.isArray(o.material)?mapped:mapped[0]});
    }
    for(const spec of pack.roots){
     if(!safeName.test(spec.name)||names.has(spec.name))throw Error('Неверное имя: '+spec.name);names.add(spec.name);
     const o=getUnique(g.scene,spec.name);
     if(!o||o===g.scene||o.parent!==g.scene)throw Error('Не найден корень: '+spec.name);
     const parent=spec.attachTo?getUnique(zt,spec.attachTo):zt;if(!parent||parent.isMesh)throw Error('Родитель не найден: '+spec.attachTo);
     const old=(spec.remove||[]).map(name=>{const x=getUnique(zt,name);if(!x||!x.isMesh||removed.has(x))throw Error('Неверная замена: '+name);if(x.children.length&&!/^(?:Sleeping_pillow|Seat_section|Back_cushion)(?:\.00[12])?$/.test(name))throw Error('Не листовая замена: '+name);removed.add(x);return x});
     if(old.length&&old.some(x=>{let q=x;while(q&&q!==parent)q=q.parent;return q!==parent}))throw Error('Переопределение за пределами родителя');if(old.some(x=>x.children.some(c=>!old.includes(c))))throw Error('Не все дочерние детали включены: '+spec.name);
     plan.push({o,parent,old})
    }
    // Reject orphan mesh roots before touching the original room.
    let orphan=false;g.scene.traverse(o=>{if(!o.isMesh)return;let q=o;while(q&&q.parent!==g.scene)q=q.parent;if(!q||!names.has(q.name))orphan=true});if(orphan)throw Error('Несогласованный корень GLB');
    zt.add(g.scene);zt.updateMatrixWorld(true);
    for(const {o,parent} of plan)parent.attach(o);
    for(const {old} of plan)for(const o of old)o.removeFromParent();
    indexes.delete(zt);g.scene.removeFromParent();zt.updateMatrixWorld(true);report.loaded.push(pack.path);report.bytes+=pack.bytes;report.roots+=plan.length;report.removed+=removed.size;
    const status=document.getElementById('status');
    if(status && !status.hidden){
      const completed=report.loaded.length+report.failed.length;
      status.textContent=completed===manifest.packs.length
        ? 'Настраиваем освещение…'
        : 'Загружаем детали · '+completed+' из '+manifest.packs.length;
    }
   }catch(e){report.failed.push({path:pack.path,error:String(e.message||e)})}
  }
  }
 }
 window.__homeDetails={apply,report};
})();
