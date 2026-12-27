/* V5.8 cinematic light transitions. Actual light intensities, not a screen filter. */
(function(root){
'use strict';
function make({now=()=>performance.now(),reduced=()=>typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches}={}){
 let animation=null,initialized=false;
 const state={active:false,completed:0,frames:0};
 function sample(c){
  const lights=[c.sun,c.sky,...(c.portals||[]),...(c.practicals||[]),...(c.entrance||[])].filter(Boolean);
  return {exposure:c.ren.toneMappingExposure,env:c.scene.environmentIntensity,background:c.scene.backgroundIntensity,
     lights:lights.map(l=>({l,intensity:l.intensity,color:l.color?.clone?.(),ground:l.groundColor?.clone?.()}))};
 }
 function apply(c,a,b,t){
  const f=(x,y)=>Number.isFinite(x)&&Number.isFinite(y)?x+(y-x)*t:y;
  c.ren.toneMappingExposure=f(a.exposure,b.exposure);c.scene.environmentIntensity=f(a.env,b.env);c.scene.backgroundIntensity=f(a.background,b.background);
  for(let i=0;i<b.lights.length;i++){
   const to=b.lights[i],from=a.lights[i];if(!from||from.l!==to.l)continue;
   to.l.intensity=f(from.intensity,to.intensity);
   if(from.color&&to.color)to.l.color.copy(from.color).lerp(to.color,t);
   if(from.ground&&to.ground)to.l.groundColor.copy(from.ground).lerp(to.ground,t);
  }
 }
 function before(c){return sample(c)}
 function after(c,a,{skip=false,mark}={}){
  const b=sample(c);
  if(!initialized||skip||reduced()||!a){initialized=true;animation=null;state.active=false;return}
  const diff=Math.abs(a.exposure-b.exposure)+Math.abs((a.env||0)-(b.env||0))+Math.abs((a.background||0)-(b.background||0))+a.lights.reduce((n,x,i)=>{const y=b.lights[i];const cd=(u,v)=>u&&v?Math.abs(u.r-v.r)+Math.abs(u.g-v.g)+Math.abs(u.b-v.b):0;return n+Math.abs(x.intensity-(y?.intensity??x.intensity))+cd(x.color,y?.color)+cd(x.ground,y?.ground)},0);
  if(diff<.004){animation=null;state.active=false;return}
  animation={c,a,b,start:now(),mark};state.active=true;apply(c,a,b,0);mark?.()
 }
 function tick(){
  if(!animation)return false;
  const {c,a,b,start,mark}=animation,t=Math.min(1,Math.max(0,(now()-start)/360)),e=t*t*(3-2*t);
  apply(c,a,b,e);state.frames++;
  if(t===1){animation=null;state.active=false;state.completed++;return false}
  mark?.();return true
 }
 return {before,after,tick,state};
}
root.HomeLightTransition=make;root.__homeLightTransition=make();
})(typeof window==='undefined'?globalThis:window);
