/* Spatially varying one-bounce radiance from the fixed apartment itself.
   Six directional lobes, interpolated from 9,984 probes; no camera-bound AO.
   All movable items, hinged doors, and cupboards excluded from bake. */
(()=>{
'use strict';
let ready=false,loading=false,mats=new WeakSet,ctx=null,prepared=null,motion=false,manifest=null,disabled=false,guarded=false,originals=new WeakMap,state={ready:false,materials:0,updates:0,probes:0,error:null};
const U={dayVolume:{value:null},nightVolume:{value:null},
  giLevel:{value:0},giDay:{value:1},giSwitch:{value:new Float32Array(4)},giWarm:{value:new Float32Array([1,.76,.53])},giDS:{value:1},giNS:{value:1}};
const header=`
varying vec3 giPosition;
uniform highp sampler3D dayVolume,nightVolume;
uniform float giLevel,giDay,giDS,giNS;
uniform vec4 giSwitch;
uniform vec3 giWarm;
vec3 giCoord(vec3 p,float signAxis,float axis){
 vec3 cell=clamp((p-vec3(.055,.045,-6.145))/vec3(7.69,2.61,6.09),vec3(0.),vec3(1.));
 return vec3((cell.x*31.+.5)/32.,(cell.y*11.+.5)/12.,(cell.z*25.+.5+26.*step(signAxis,0.)+52.*axis)/156.);
}
vec3 houseBounce(vec3 pos,vec3 norm){
 vec3 p=pos+.16*norm;
 if(p.x<-.09||p.x>7.89||p.y<-.12||p.y>2.82||p.z< -6.29||p.z>.12)return vec3(0.);
 vec3 w=abs(norm);w/=max(.001,w.x+w.y+w.z);
 vec3 a=giCoord(p,norm.x,0.), b=giCoord(p,norm.y,1.), c=giCoord(p,norm.z,2.);
 if(giDay>.5){
   vec3 x=texture(dayVolume,a).rgb,y=texture(dayVolume,b).rgb,z=texture(dayVolume,c).rgb;
   return giDS*(w.x*x*x+w.y*y*y+w.z*z*z);
 }
 vec4 x=texture(nightVolume,a),y=texture(nightVolume,b),z=texture(nightVolume,c);
 return giWarm*giNS*dot(giSwitch,w.x*x*x+w.y*y*y+w.z*z*z);
}
`;
const hook=`
if(giLevel>0.){
  vec3 giN=normalize(inverseTransformDirection(normal,viewMatrix));
  vec3 bounce=houseBounce(giPosition,giN);
  // Preserve direct lights, specular IBL, shadows and AO. Reduce the flat diffuse
  // term slightly as the independently baked indirect term takes its place.
  irradiance *= 1.-giLevel*.22;
  irradiance += giLevel*bounce*2.35;
}
`;
function attach(m){
 if(!m || mats.has(m)||!(m.isMeshStandardMaterial||m.isMeshPhysicalMaterial))return;
 mats.add(m);
 const old=m.onBeforeCompile, oldKey=m.customProgramCacheKey, key=oldKey?.call(m)||'';originals.set(m,{old,oldKey});
 m.onBeforeCompile=(shader,ren)=>{
  old?.call(m,shader,ren);
  if(!shader.vertexShader.includes('#include <project_vertex>')||!shader.fragmentShader.includes('#include <lights_fragment_end>'))return;
  Object.assign(shader.uniforms,U);
  shader.vertexShader='varying vec3 giPosition;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n vec4 giLocal=vec4(transformed,1.);\n #ifdef USE_BATCHING\n giLocal=batchingMatrix*giLocal;\n #endif\n #ifdef USE_INSTANCING\n giLocal=instanceMatrix*giLocal;\n #endif\n giPosition=(modelMatrix*giLocal).xyz;');
  shader.fragmentShader=header+'\n'+shader.fragmentShader.replace('#include <lights_fragment_end>',hook+'\n#include <lights_fragment_end>');
 };
 m.customProgramCacheKey=()=>(key+'|house-gi-v1');
 m.needsUpdate=true; state.materials++;
}
function fallback(reason){
 disabled=true;ready=false;state.ready=false;state.error=reason;U.giLevel.value=0;
 ctx?.model?.traverse(o=>{if(o.isMesh)for(const m of Array.isArray(o.material)?o.material:[o.material]){
  const a=originals.get(m);if(a){m.onBeforeCompile=a.old;m.customProgramCacheKey=a.oldKey;m.needsUpdate=true}
 }});
 for(const k of ['dayVolume','nightVolume']){U[k].value?.dispose?.();U[k].value=null}
 ctx?.invalidate?.();
}
function update(c){
 ctx=c;
 if(!guarded&&c.renderer?.debug){
  guarded=true;const prev=c.renderer.debug.onShaderError;
  c.renderer.debug.onShaderError=(gl,program,vertex,fragment)=>{
   if(!disabled&&(gl.getShaderSource(fragment)||'').includes('houseBounce')){queueMicrotask(()=>{if(!disabled)fallback('GPU shader fallback')});console.warn('Optional indirect light: GPU fallback');}
   else if(typeof prev==='function')prev(gl,program,vertex,fragment);
   else console.error('Shader compile/link error',gl.getProgramInfoLog(program),gl.getShaderInfoLog(vertex),gl.getShaderInfoLog(fragment));
  };
 }
 if(disabled)return;
 U.giLevel.value=(ready&&!motion&&c.walk&&!c.ext&&c.room!=='balcony'&&c.q!=='economy'&&!c.ultra)? .78:0;
 U.giDay.value=c.st.night?0:1;
 U.giSwitch.value.set(['living','bed','bath','hall'].map(k=>c.st.switches?.[k]?1:0));
 const k=c.st.k||3000;
 U.giWarm.value.set(k<=2200?[1,.62,.31]:k<=2700?[1,.78,.50]:k<=3000?[1,.84,.62]:[1,.94,.84]);
 state.updates++;
 if(ready&&c.model&&prepared!==c.model){prepared=c.model;c.model.traverse(o=>{if(o.isMesh){if(Array.isArray(o.material))o.material.forEach(attach);else attach(o.material)}});}
 if(!ready&&!loading&&c.model&&c.walk&&!c.ext&&!c.animating&&c.q!=='economy'&&!c.ultra&&(!c.mobile||Number(navigator.deviceMemory||4)>=6)){if(c.supported===false){loading=true;state.error='3D texture capability'}else load(c)}
}
async function load(c){
 loading=true;
 try{
  const [m,a,b]=await Promise.all([fetch('./gi/gi.json').then(r=>{if(!r.ok)throw Error('GI manifest');return r.json()}),fetch('./gi/day.bin').then(r=>{if(!r.ok)throw Error('day GI');return r.arrayBuffer()}),fetch('./gi/night.bin').then(r=>{if(!r.ok)throw Error('night GI');return r.arrayBuffer()})]);
  await window.__homePerf?.waitIdle();
 const [x,y,z]=m.shape,sz=x*y*z*2*4;
  if(x!==32||y!==12||z!==26||a.byteLength!==sz*3||b.byteLength!==sz*3)throw Error('unexpected GI volume');
  U.dayVolume.value=c.texture(new Uint8Array(a),x,y,z*6);U.nightVolume.value=c.texture(new Uint8Array(b),x,y,z*6)
  U.giDS.value=m.dayScale;U.giNS.value=m.nightScale;manifest=m;state.probes=m.probes;state.ready=ready=true;update(ctx);ctx.invalidate();
 }catch(e){state.error=e.message;console.warn('Optional indirect light disabled:',e.message)}
}
window.__homeGI={setMotion:on=>{if(motion===on)return;motion=on;const c=ctx;U.giLevel.value=(!on&&ready&&c?.walk&&!c.ext&&c.room!=='balcony'&&c.q!=='economy'&&!c.ultra)?.78:0},apply:update,refresh:root=>{if(ready&&root)root.traverse(o=>{if(o.isMesh){if(Array.isArray(o.material))o.material.forEach(attach);else attach(o.material)}})},state,uniforms:U};
})();
