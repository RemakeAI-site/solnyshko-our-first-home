/* V5.7 adaptive phone renderer. No visual assets discarded; full sharpness when idle. */
(function(root){
  'use strict';
  function createController({now=()=>performance.now(),schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id),viewport=()=>[innerWidth,innerHeight]}={}){
    let lastAt=-1,lastMove=-Infinity,lastChange=-Infinity,step=0,ema=18,timer=null,lastCamera=null,pending=false,lastShadow=-Infinity,entryAt=null;
    const state={moving:false,ratio:1,target:1,direct:false,estimatedMs:0,levels:0,shadowsSkipped:0,renderMs:0,entryCpuMs:null,heavyJobsDeferred:0};
    
    function busy(){return (state.moving||now()-lastMove<650||root.__home?.entry?.running||document.hidden)}
    function waitIdle(){return new Promise(resolve=>{const check=()=>{if(!busy())resolve();else{state.heavyJobsDeferred++;schedule(check,180)}};check()})}
    function pressEntry(){entryAt=now();lastMove=entryAt;state.entryCpuMs=null;step=0;ema=18}
    function contact(){lastMove=now()}
    function reportRender(ms,entryRunning){state.renderMs=Math.round(ms);if(entryRunning&&entryAt!==null){state.entryCpuMs=Math.round(now()-entryAt);entryAt=null}}
    function frame({base,mobile,mode,explicit=false,camera,mark,entry=false}){
      const t=now();let changed=false;
      if(camera?.length){changed=!!lastCamera&&camera.some((n,i)=>Math.abs(n-lastCamera[i])>0.00015);lastCamera=Array.from(camera)}
      const dt=lastAt<0?Infinity:t-lastAt;lastAt=t;
      const actual=explicit||changed;if(actual)lastMove=t;
      const moving=(actual||t-lastMove<650);
      const previously=state.moving;
      if(moving){
        if(!previously){step=0;ema=22;lastChange=t}
        if(previously&&actual&&Number.isFinite(dt)&&dt>4){
          ema=ema*.55+Math.min(250,dt)*.45;
          if((dt>65||ema>36)&&step<3&&t-lastChange>=145){step++;lastChange=t}
          else if(ema<21&&step>0&&t-lastChange>=1100){step--;lastChange=t}
        }
        if(timer!==null)cancel(timer);
        timer=schedule(()=>{timer=null;mark?.()},680);
      }else{
        if(timer!==null){cancel(timer);timer=null}
        step=0;ema=18;
      }
      const [w,h]=viewport(),pixels=Math.max(1,w*h);
      // Start motion at a known pixel budget even before the first timing sample.
      // Permit sub-1 DPR on low-end phones; retain native high detail when idle.
      let ratio=base;
      if(moving){
        const cap=moving&&root.studio?.software?115000:moving?(mobile?(root.studio?.low?[.25e6,.18e6,.13e6,.095e6]:[.48e6,.32e6,.21e6,.15e6]):[2e6,1.45e6,.96e6,.6e6])[step]:.54e6;
        ratio=Math.min(base,Math.max(.55,Math.floor(Math.sqrt(cap/pixels)*20)/20));
      }
      state.moving=moving;state.ratio=ratio;state.target=base;state.levels=step;state.estimatedMs=Math.round(ema);
      state.direct=moving;return state;
    }
    function shadowGate(map,mobile,moving,opening){
      if(!map?.enabled)return;
      const t=now();if(map.needsUpdate)pending=true;
      if(!pending)return;
      if(opening||(moving&&t-lastShadow<(mobile?220:85))){map.needsUpdate=false;state.shadowsSkipped++;return}
      map.needsUpdate=true;pending=false;lastShadow=t;
    }
    return {frame,shadowGate,state,busy,waitIdle,pressEntry,contact,reportRender};
  }
  // Select a bounded number of relevant lights while preserving their real values
  // and a stable shader light-count on mobile. Zero-intensity lights still cost GPU work.
  function selectLights(lights,mobile,active){
    if(!mobile)return {restore:()=>{},count:lights.length};
    const hidden=[],types=[['isSpotLight',3],['isPointLight',2],['isRectAreaLight',3]];
    let count=0;
    for(const [type,limit] of types){
      const candidates=lights.filter(x=>x?.[type]&&x.visible);
      const scored=candidates.map((l,i)=>({l,i,score:Math.max(0,l.intensity||0)+(l.castShadow&&l.intensity>0?1000:0)})).sort((a,b)=>b.score-a.score||a.i-b.i);
      count+=Math.min(limit,scored.length);
      for(const {l} of scored.slice(limit)){l.visible=false;hidden.push(l)}
    }
    return {count,restore:()=>{for(const l of hidden)l.visible=true}};
  }
  const doorCurve=t=>{t=Math.min(1,Math.max(0,t));return .40*t+.60*t*t*(3-2*t)};
  // Conservative CPU occlusion: only content completely separated by a closed opaque door.
  // Never hide walls, architecture, doors, or any editable item permanently.
  const rect={bed:{minX:0,maxX:3.325,minZ:-6.2,maxZ:-2.575},bath:{minX:0,maxX:2.425,minZ:-2.5,maxZ:0}};
  const label={bed:'Спальня',bath:'Санузел'};
  function insideRect(b,r){return b.min.x>=r.minX-.035&&b.max.x<=r.maxX+.035&&b.min.z>=r.minZ-.035&&b.max.z<=r.maxZ+.035}
  function overlaps(b,r){return b.min.x<r.maxX+.035&&b.max.x>r.minX-.035&&b.min.z<r.maxZ+.035&&b.max.z>r.minZ-.035}
  function roomAt(p){for(const [k,r] of Object.entries(rect))if(p.x>r.minX+.03&&p.x<r.maxX-.03&&p.z>r.minZ+.03&&p.z<r.maxZ-.03)return k;return null}
  function classify(o,b){
    if(!b||![b.min.x,b.min.z,b.max.x,b.max.z].every(Number.isFinite))return null;
    const r=Object.keys(rect).find(k=>o.userData?.room===label[k]&&insideRect(b,rect[k]));
    return {room:r||null,outside:Object.keys(rect).filter(k=>!overlaps(b,rect[k]))};
  }
  function createCuller(){
    let roots=[],records=new Map(),model=null,box=null,signature='';
    const state={roots:0,hidden:0,changes:0};
    function setup(m,b){
      if(m===model)return;model=m;box=b;roots=[];records=new Map();signature='';
      m.traverse(o=>{if(/^(Item_|Built_)/.test(o.name)&&o.userData?.room){roots.push(o);records.set(o,classify(o,b(o)))}});
      state.roots=roots.length;
    }
    function refresh(o){if(records.has(o)&&box)records.set(o,classify(o,box(o)))}
    function hide({mobile,walking,entry,position,doors,bedAngle,bathAngle,bedMoving,bathMoving}){
      const out=[];
      if(walking){
        const room=roomAt(position);
        const closed={bed:doors?.Door_Bed!==true&&!bedMoving&&Math.abs(bedAngle||0)<.025,bath:doors?.Door_Bath!==true&&!bathMoving&&Math.abs(bathAngle||0)<.025};
        for(const o of roots){
          if(!o.visible)continue;const d=records.get(o);if(!d)continue;
          if((d.room&&d.room!==room&&closed[d.room])||(room&&closed[room]&&d.outside.includes(room)&&o.userData.room!=='Балкон')){o.visible=false;out.push(o)}
        }
      }
      const sig=out.map(x=>x.id).join('|');const changed=signature!==sig;signature=sig;
      if(changed)state.changes++;state.hidden=out.length;return {out,changed};
    }
    function restore(out){for(const o of out)o.visible=true}
    return {setup,refresh,hide,restore,state,classify,roomAt}
  }
  root.HomePerfFactory={createController,createCuller,selectLights,doorCurve};
  root.__homePerf=createController();
  root.__homeCuller=createCuller();
})(typeof window==='undefined'?globalThis:window);

(()=>{let timer,seq=0;globalThis.__homeScheduleHD=callback=>{const id=++seq;clearTimeout(timer);timer=setTimeout(async()=>{await globalThis.__homePerf?.waitIdle();if(id===seq)callback()},360)}})();
