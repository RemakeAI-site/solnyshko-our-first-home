/* СОЛНЫШКО V5.9. Physical finishes, cinematic HDR output and bounded memory.
   Retains the local library textures, glTF mesh hierarchy, HD controls and entrance. */
(function(root){
  'use strict';
  const state={version:'5.9',materials:0,physical:0,derivedMaps:0,strength:0,glow:0,frames:0,cinematicFrames:0,lightUpdates:0};
  const derived=new Map();
  function texture(t,repeat){
    if(!t?.isTexture)return null;
    const k=t.uuid+'|'+repeat;
    if(derived.has(k))return derived.get(k);
    const copy=t.clone();copy.repeat.multiplyScalar(repeat);copy.name='V59 finish / '+t.name;copy.needsUpdate=true;
    derived.set(k,copy);state.derivedMaps++;return copy;
  }
  function materials(model,renderer,toPhysical){
    const meshes=[],original=new Map(),cache=new Map();
    model.traverse(o=>{if(o.isMesh){meshes.push(o);const m=o.material;if(!Array.isArray(m)&&m&&!original.has(m.name))original.set(m.name,m)}});
    const plaster=original.get('Ivory'),oak=original.get('Oak'),linen=original.get('Linen'),fabric=original.get('Boucle');
    for(const o of meshes){
      const m=o.material;
      if(!m?.isMeshStandardMaterial||m.transparent||m.transmission>0||Array.isArray(m))continue;
      const name=m.name,uv=!!o.geometry?.attributes?.uv;
      let kind='',normal=null,scale=0,rough=null;
      if(/^(Oak_joinery|KitchenBath58 quarter-cut oak|KitchenBath \/ carved walnut)$/.test(name)){
        kind='wood';normal=oak?.normalMap;scale=.27;rough=.49;
      }else if(/^(KitchenBath58 warm lacquer|Detail Socket Cream|V56 Satin cream lacquer)$/.test(name)){
        kind='lacquer';normal=plaster?.normalMap;scale=.065;rough=.39;
      }else if(/Brushed linen ivory|WashedPercale|Smoked cocoa upholstery|Tailored self-welting|washed woven linen|Liv55_Flax|Boucle|Linen|LibraryPillow/i.test(name)&&!(/thread|stitch|edge|piping|stripe/i.test(name))){
        kind='textile';normal=(/boucle|upholstery/i.test(name)?fabric:linen)?.normalMap;scale=.65;
      }else if(/Fired glaze|porcelain cream|oatmilk enamel|Ivory satin glaze|reactive ceramic|Porcelain/.test(name)){
        kind='ceramic';rough=.24;
      }else if(/satin nickel|Brushed cutlery|champagne brass|champagne bronze|Oxidised brass/i.test(name)){
        kind='metal';rough=.30;
      }
      if(!kind)continue;
      const key=m.uuid+'|'+kind+'|'+uv;
      let n=cache.get(key);
      if(!n){
        n=m.isMeshPhysicalMaterial?m:toPhysical(m);
        if(n!==m)state.physical++;
        // Keep glTF AO vertex colours and texture identity for the 2/4/8K pipeline.
        n.name=m.name;n.vertexColors=m.vertexColors;
        if(uv&&!n.normalMap&&normal){
          n.normalMap=texture(normal,kind==='lacquer'?3.4:kind==='wood'?1.0:1.75);
          n.normalScale.set(scale,scale);
        }
        if(rough!==null&&!n.roughnessMap)n.roughness=rough;
        if(kind==='wood'){n.clearcoat=.08;n.clearcoatRoughness=.42}
        if(kind==='lacquer'){n.clearcoat=.17;n.clearcoatRoughness=.36}
        if(kind==='textile'){n.sheen=.34;n.sheenColor.copy(n.color).lerp(n.color.clone().setRGB(.83,.78,.70),.38);n.sheenRoughness=.77;if(n.normalMap)n.normalScale.multiplyScalar(1.07)}
        if(kind==='ceramic'){n.clearcoat=.25;n.clearcoatRoughness=.22;n.metalness=0}
        if(kind==='metal'){n.anisotropy=.32;n.metalness=Math.max(.82,n.metalness)}
        for(const t of [n.map,n.normalMap,n.roughnessMap])if(t?.isTexture){t.anisotropy=Math.min(16,renderer.capabilities.getMaxAnisotropy());t.needsUpdate=true}
        n.needsUpdate=true;cache.set(key,n);state.materials++;
      }
      o.material=n;
    }
  }
  function direct({mode,mobile,ultra,hd,running,moving,eco,walk,memory}){
    if(mode==='economy'||ultra||running||moving)return true;
    if(mobile&&(hd>=4096||memory<4))return true;
    // Existing orbit/plan behavior is preserved. Sharp only adds optical output
    // when viewing the home, not during active movement.
    return !!eco&&!(mode==='sharp'&&walk);
  }
  function frame({mode,direct,night,walk,width,height}){
    const active=!direct&&walk&&mode!=='economy';
    state.strength=active?(mode==='cinema'?.22:.18):0;
    state.glow=active?(night?.095:.065):0;
    state.frames++;if(active)state.cinematicFrames++;
  }
  const coves={
    living:[[5.60,2.54,-.22,5.60,1.46,-2.05,3.95],[5.60,2.54,-5.99,5.60,1.46,-4.18,3.95]],
    bed:[[1.63,2.54,-2.88,1.63,1.45,-4.20,2.85],[1.63,2.54,-5.99,1.63,1.45,-4.52,2.85]],
    bath:[[1.17,2.54,-.21,1.17,1.45,-1.06,2.0],[1.17,2.54,-2.29,1.17,1.45,-1.43,2.0]],
    hall:[[2.88,2.54,-.22,2.88,1.44,-1.02,.76],[2.88,2.54,-2.29,2.88,1.44,-1.50,.76]]
  };
  function install(scene,practicals,create){
    for(let i=0;i<3;i++){const light=create();light.name='V59 concealed bounce '+i;light.userData={base:0,room:'living',task:i===2,cinema59:i};scene.add(light);practicals.push(light)}
  }
  function applyCoves({room,st,ext,walk,practicals,q,ultra}){
    for(const light of practicals){
      const i=light.userData?.cinema59;if(i===undefined)continue;
      light.intensity=0;
      if(q==='economy'||ultra||ext||!walk||!st.switches?.[room])continue;
      const day=!st.night;
      if(i<2&&coves[room]){
        const [x,y,z,tx,ty,tz,width]=coves[room][i];
        light.position.set(x,y,z);light.lookAt(tx,ty,tz);light.width=width;light.height=.14;
        light.intensity=day?.09:(st.k===2200?.68:st.k===4000?1.12:.94);
      }else if(i===2&&room==='living'){
        light.position.set(6.18,1.51,-.39);light.lookAt(6.18,.85,-.44);
        light.width=2.75;light.height=.08;light.intensity=day?.10:st.k===4000?1.6:.6;
      }
    }
  }
  function lighting({room,st,ext,walk,scene,ren,sun,sky,portals,practicals,q,ultra}){
    applyCoves({room,st,ext,walk,practicals,q,ultra});
    if(q==='economy'||ultra||ext||!walk)return;
    const day=!st.night,quiet=room==='bath'||room==='hall';
    if(day){
      // Increase local material contrast rather than making the entire room bright.
      sky.intensity*=quiet?.91:.84;
      sun.intensity*=quiet?1.0:1.08;
      ren.toneMappingExposure*=quiet?1.02:1.025;
      scene.environmentIntensity*=1.025;
      for(const p of portals) p.intensity*=quiet?1.0:1.04;
    }else{
      // Keep dark corners and warm practical pools. Respect individual switches.
      sky.intensity*=.84;
      for(const p of practicals)if(p.userData.room===room&&p.intensity>0&&p.isSpotLight){p.penumbra=.77;p.intensity*=1.055}
      ren.toneMappingExposure*=1.025;
    }
    state.lightUpdates++;
  }
  root.__homeCinema59={materials,direct,frame,lighting,install,applyCoves,state};
})(typeof window==='undefined'?globalThis:window);
