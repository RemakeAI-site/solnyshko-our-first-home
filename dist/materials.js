/* V5.6 physically based material refinement, using the existing CC0 source maps.
   All adjustments occur on actual mesh materials before material batching.
   Geometry, demonstrated palette, editable objects, and texture-quality workflow survive. */
(()=> {
  'use strict';
  const state={version:'5.6',processed:0,textureUpgrades:0,materials:[]};
  const seen=new Set(), derived=new Map();
  function useTexture(source,repeat){
    if(!source || !source.isTexture) return null;
    const id=source.uuid+'|'+repeat;
    if(derived.has(id))return derived.get(id);
    const t=source.clone();
    t.name='V56 microdetail / '+source.name;
    t.repeat.multiplyScalar(repeat);t.needsUpdate=true;
    derived.set(id,t);return t;
  }
  function apply(root,renderer){
    if(!root?.traverse)return false;
    const original=new Map(),meshes=[];
    root.traverse(o=>{if(o.isMesh){meshes.push(o);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m&&!original.has(m.name))original.set(m.name,m)}});
    const plaster=original.get('Ivory'), linen=original.get('Linen');
    const replacements=new Map();
    function finish(m,type){
      const id=m.uuid+'|'+type;
      if(replacements.has(id))return replacements.get(id);
      const n=m.clone();
      n.name='V56 '+type;
      // Preserve approved color, use actual library normal maps rather than fabricated noise.
      if(type==='Painted plaster ceiling'&&plaster?.normalMap){
        n.normalMap=useTexture(plaster.normalMap,1.10);n.normalScale.set(.19,.19);n.roughness=.91;
      }else if(type==='Satin cream lacquer'&&plaster?.normalMap){
        n.normalMap=useTexture(plaster.normalMap,3.8);n.normalScale.set(.075,.075);n.roughness=.44;
      }else if(type==='Natural cotton art canvas'&&linen?.normalMap){
        n.normalMap=useTexture(linen.normalMap,1.55);n.normalScale.set(.37,.37);n.roughness=.88;
      }
      n.needsUpdate=true;replacements.set(id,n);state.textureUpgrades++;
      return n;
    }
    const textile={
      ChocFabric:{sheen:.33,color:[.72,.56,.45],normal:1.04,sheenRoughness:.76},
      Linen:{sheen:.24,color:[.91,.85,.77],normal:.90,sheenRoughness:.83},
      Boucle:{sheen:.25,color:[.96,.89,.82],normal:1.12,sheenRoughness:.81},
      Sheer:{sheen:.20,color:[.98,.92,.84],normal:.78,sheenRoughness:.67},
      Rug:{sheen:.23,color:[.88,.75,.63],normal:1.12,sheenRoughness:.9},
      LibraryPillow_Cream:{sheen:.24,color:[.92,.84,.72],normal:.98,sheenRoughness:.84},
      LibraryPillow_Chocolate:{sheen:.25,color:[.76,.57,.45],normal:.98,sheenRoughness:.82}
    };
    for(const o of meshes){
      if(Array.isArray(o.material)||!o.material?.isMeshStandardMaterial)continue;
      let m=o.material;
      if(m.name==='Sand'&&o.geometry?.attributes?.uv){
        if(/^Floating_ceiling(?:\.|$)/.test(o.name))o.material=m=finish(m,'Painted plaster ceiling');
        else if(/^(Furniture_front|Ivory_front)(?:\.|$)/.test(o.name))o.material=m=finish(m,'Satin cream lacquer');
        else if(/(?:^|_)Cotton_canvas(?:\.|$)/.test(o.name))o.material=m=finish(m,'Natural cotton art canvas');
      }
      if(seen.has(m))continue;seen.add(m);
      const t=textile[m.name];
      if(m.name==='ChocFabric')m.color.multiplyScalar(.75);
      if(m.name==='Oak')m.roughness=Math.max(.48,m.roughness);
      if(m.name==='Stone'&&m.normalMap)m.normalScale.multiplyScalar(.86);
      if(t){
        if(m.isMeshPhysicalMaterial){m.sheen=t.sheen;m.sheenColor.setRGB(...t.color);m.sheenRoughness=t.sheenRoughness}
        if(m.normalMap)m.normalScale.set(t.normal,t.normal);
      }
      // Glazed porcelain and satin metal: physically distinct highlight widths.
      if(m.name==='Porcelain' && m.isMeshPhysicalMaterial){m.roughness=.19;m.metalness=0;m.clearcoat=.32;m.clearcoatRoughness=.19;m.ior=1.48}
      if(m.name==='Bronze'&&m.isMeshPhysicalMaterial){m.metalness=.85;m.roughness=.29;m.anisotropy=.32;m.clearcoat=.06}
      if(m.name==='Steel'&&m.isMeshPhysicalMaterial){m.metalness=.94;m.roughness=.26;m.anisotropy=.42;m.clearcoat=.08}
      if(/Fired glaze|porcelain cream|oatmilk enamel|Ivory satin glaze/i.test(m.name)){m.metalness=0;m.roughness=Math.min(m.roughness,.25)}
      if(/satin nickel|Brushed cutlery|Champagne brass|champagne bronze|Oxidised brass/i.test(m.name)){m.metalness=Math.max(m.metalness,.83);m.roughness=Math.min(.40,Math.max(.24,m.roughness))}
      // Keep original color maps and restore full available anisotropy for sharp oblique textures.
      const max=Math.min(16,renderer?.capabilities?.getMaxAnisotropy?.()||1);
      for(const tex of [m.map,m.normalMap,m.roughnessMap,m.metalnessMap]){
        if(tex?.isTexture&&tex.anisotropy!==max){tex.anisotropy=max;tex.needsUpdate=true}
      }
      if(t||/V56 |Porcelain|Bronze|Steel|glaze|porcelain cream|enamel|nickel|cutlery|brass|bronze/i.test(m.name)){
        m.needsUpdate=true;
        state.materials.push(m.name);
      }
    }
    state.processed=seen.size;
    return true;
  }
  window.__homeMaterial={apply,state};
})();
