/* Offline Three r180 PMREM, RGBA16F. Retain the CPU copy for context restore. */
(()=>{
 const low=navigator.deviceMemory<=2;
 const state=window.studio={low,instances:0,hidden:0};
 async function unpack(name){
   const r=await phoneAssets.load('./'+name+'.gz');
   if(!r.ok)throw Error(name);
   let b=new Uint8Array(await r.arrayBuffer());
   if(b[0]===31&&b[1]===139){
     if(window.DecompressionStream)b=new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
     else b=fflate.gunzipSync(b);
   }
   return b;
 }
 async function read(name,width,height){
   const b=await unpack(name+'.bin');
   if(b.length!==width*height*8)throw Error('PMREM size');
   return new Uint16Array(b.buffer,b.byteOffset,b.length/2)
 }
 const jump=document.getElementById('jump'),select=document.getElementById('jumpRoom');
 state.views={
   kitchen:['Кухня',4.14,2.13,6.16,.35,-.19],
   desk:['Рабочее место',5.10,4.62,4.18,5.72,-.36]
 };
 state.rooms=(mode,key,rooms)=>{
   if(!select.length)for(const [value,[name]] of Object.entries({...rooms,...state.views}))select.add(new Option(name,value));
   jump.hidden=mode!=='walk';
   select.value=key;
 };
 select.onchange=()=>{
   window.__home.teleport(select.value);
   document.getElementById('space').focus({preventScroll:true});
 };
 const phone=window.__homeVisual.phone;
 const maps=[read('studio',768,1024).catch(()=>null),low?null:(phone?read('phone964/garden',384,512):read('garden',1536,2048)).catch(()=>null)];
 state.map=async (i,Texture,make)=>{
   const a=await maps[i];maps[i]=null;if(!a)return make();
   const t=new Texture(a,i&&phone?384:768*(i+1),i&&phone?512:1024*(i+1));
   Object.assign(t,{mapping:306,type:1016,minFilter:1006,magFilter:1006,colorSpace:'srgb-linear',needsUpdate:true});
   return {texture:t};
 };
 state.model=__homeGeometry.fetchModel('home.glb').catch(()=>null);
 state.add=async (model,loader,Instance)=>{
   const pack=await loader.loadAsync('./objects.glb');
   const groups=new Map();
   model.traverse(o=>groups.set(o.name,o));
   model.updateMatrixWorld(true);pack.scene.updateMatrixWorld(true);
   for(const obj of [...pack.scene.children]){
     const parent=groups.get(obj.name.split('__')[0]);if(!parent)continue;
     if(obj.name.endsWith('__keys')){
       const keys=new Instance(obj.geometry,obj.material,60);
       const m=obj.matrixWorld.clone();
       for(let j=0;j<60;j++){
         m.copy(obj.matrixWorld);m.elements[12]+=(j%12)*.022;m.elements[14]-=Math.floor(j/12)*.018;
         keys.setMatrixAt(j,m)
       }
       keys.name='Keycaps';keys.computeBoundingSphere();keys.computeBoundingBox();
       pack.scene.add(keys);parent.attach(keys);state.instances+=60
     }else parent.attach(obj)
   }
 };
 let lodData=unpack('lod.json').then(b=>JSON.parse(new TextDecoder().decode(b))).catch(()=>[]);
 const portal=[],small=[],interior=[],levels=[],fast=[],variants=new WeakMap();
 let Lambert;
 function quick(o){
   const m=o.material;
   if(!m.isMeshStandardMaterial||m.transparent||m.metalness>.45||m.transmission>0||m.alphaTest)return;
   let mat=variants.get(m);
   if(!mat){
     mat=new Lambert({side:m.side,vertexColors:m.vertexColors});
     variants.set(m,mat);
     m.addEventListener('dispose',()=>mat.dispose());
   }
   if(mat.map!==m.map){mat.map=m.map;mat.needsUpdate=true}
   mat.color.copy(m.color);mat.emissive.copy(m.emissive);mat.emissiveIntensity=m.emissiveIntensity;
   o.material=mat;fast.push(o);swapped.push(m);
 }
 const eligible=[];
 // Reuse material bindings during motion. Reset only the meshes touched this frame.
 const swapped=[];

 state.prepare=async(model,Box,renderer,Material)=>{
   Lambert=Material;
   const gl=renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
   state.software=!!ext&&/swiftshader|llvmpipe|software rasterizer/i.test(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL));
   const table=new Map((await lodData).map(([name,n,len,s])=>[[name,n,len].join('|'),s]));

   lodData=null;
   model.updateMatrixWorld(true);
   model.traverse(o=>{
     if(!o.isMesh)return;
     const g=o.geometry;
     const data=table.get([o.name,g.attributes.position?.count,g.index?.count].join('|'));
     if(data){
       const ids=new Uint16Array(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer);
       if(ids.length%3===0&&ids.every(i=>i<g.attributes.position.count)){
         const simplified=new g.constructor();
         simplified.attributes=g.attributes;
         simplified.setIndex(new g.index.constructor(ids,1));
         if(!g.boundingSphere)g.computeBoundingSphere();
         simplified.boundingSphere=g.boundingSphere;
         levels.push({o,g,simplified});
       }
     }
     if(!o.isInstancedMesh&&o.parent?.name!=='Love_note')eligible.push(o);
     let fixed=true,outside=false;
     for(let p=o;p;p=p.parent){
       if(/^(Item_|Door_|Cup_)/.test(p.name)||p.userData.movable||p.userData.action)fixed=false;
       if(/^(Exterior_Entry|Door_Entry)$/.test(p.name))outside=true;
     }
     if(outside&&!o.material.transparent)o.renderOrder=-3;
     if(!fixed||o.isInstancedMesh){
       if(phone&&!outside&&new Box().setFromObject(o).max.z<-.04)interior.push(o);
       return;
     }
     const b=new Box().setFromObject(o);
     if(!outside && b.max.z < -.04){
       interior.push(o);
       portal.push({object:o, bounds:b});
     }
     const size=b.max.clone().sub(b.min).length();
     if(size<.28&&!o.material.transparent)small.push({o,c:b.getCenter(b.min.clone()),size});
     if(o.children.length===0){o.updateMatrix();o.matrixAutoUpdate=false}
   });
 };
 const hidden=[];
 state.hide=(entry,moving,cam,height)=>{
   const hide=o=>{if(o.visible){o.visible=false;hidden.push(o)}};
   if(entry.active&&!entry.running&&entry.phase==='idle')interior.forEach(hide);
   // Test the full depth of each static bounding box against the doorway.
   // The opening spans x=2.56…3.49 at z=0. Allow extra width for the reveals.
   if(entry.active && entry.running && cam.position.z > .38){
     const {x,z}=cam.position;
     const left=(2.49-x)/z, right=(3.56-x)/z;
     for(const {object,bounds} of portal){
       const near=z-bounds.max.z, far=z-bounds.min.z;
       if(bounds.max.x < x+Math.min(left*near,left*far) ||
          bounds.min.x > x+Math.max(right*near,right*far)) hide(object);
     }
   }
   state.lods=levels.length;
   if(moving){
     for(const l of levels)l.o.geometry=l.simplified;
     if(state.software||low)for(const o of eligible)if(o.visible)quick(o);
     const focal=height*.5/Math.tan(cam.fov*Math.PI/360);
     for(const {o,c,size} of small)if(size*focal<3*c.distanceTo(cam.position))hide(o)
   }
   state.hidden=hidden.length;
 };
 state.restore=()=>{
   for(let i=0;i<fast.length;i++)fast[i].material=swapped[i];
   swapped.length=0;
   fast.length=0;
   for(const l of levels)l.o.geometry=l.g;
   for(const o of hidden)o.visible=true;hidden.length=0};
})();
