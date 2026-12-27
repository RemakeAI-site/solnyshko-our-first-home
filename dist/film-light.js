/* СОЛНЫШКО · Photographic interior lighting. All sources local; no CSS grading or generated backplates. */
(() => {
  'use strict';
  const lobes=new Map(), misses=new Set();
  let active=null, desired=null, pending=null, manifest=null, loadingManifest, ticket=0, ctx=null, live=false;
  const state={room:null,probe:null,probeState:'daylight fallback',frames:0,version:'5.4'};
  function parse(buf) {
    const b=new Uint8Array(buf);let p=0;
    function line(){let st=p;while(p<b.length&&b[p]!==10&&p-st<400)p++;if(p>=b.length||p-st>=400)throw Error('RGBE header');let out=String.fromCharCode(...b.subarray(st,p)).trim();p++;return out}
    if(!/^#\?(RADIANCE|RGBE)$/.test(line()))throw Error('Unknown radiance');
    let l;for(let i=0;i<60;i++){l=line();if(!l)break}
    const m=/^-Y\s+(\d+)\s+\+X\s+(\d+)$/.exec(line());if(!m)throw Error('Unsupported orientation');
    const W=+m[2],H=+m[1];if(!W||W>2048||H>1024||W!==H*2)throw Error('Probe size');
    // Keep at most a 512×256 float16 source on GPU; prefilter source texels in linear light.
    const stride=W>512?Math.ceil(W/512):1,w=Math.floor(W/stride),h=Math.floor(H/stride);
    const rgba=new Uint16Array(w*h*4), rows=new Uint8Array(W*4),sum=new Float32Array(w*3);
    const Pow=new Float64Array(256);for(let i=1;i<256;i++)Pow[i]=2**(i-136);
    const half=x=>{if(x<=0)return 0;x=Math.min(65504,x);const e=Math.floor(Math.log2(x));return Math.min(31743,e < -14 ? Math.round(x*16777216) : (e+15)*1024+Math.round((x/2**e-1)*1024))};
    const rle=b[p]===2&&b[p+1]===2&&((b[p+2]<<8)|b[p+3])===W;
    for(let y=0;y<H;y++){
      if(rle){if(b[p++]!==2||b[p++]!==2||((b[p++]<<8)|b[p++])!==W)throw Error('Bad RGBE row');
        for(let c=0;c<4;c++){let a=c*W,stop=a+W;while(a<stop){if(p>=b.length)throw Error('Truncated probe');const n=b[p++];if(!n)throw Error('Bad run');if(n>128){const cnt=n-128,v=b[p++];if(a+cnt>stop)throw Error('Run exceeds width');rows.fill(v,a,a+cnt);a+=cnt}else{if(a+n>stop||p+n>b.length)throw Error('Bad literal');rows.set(b.subarray(p,p+n),a);a+=n;p+=n}}}}
      else {if(p+W*4>b.length)throw Error('Truncated flat probe');for(let x=0;x<W;x++)for(let c=0;c<4;c++)rows[c*W+x]=b[p++];}
      if(y%stride===0)sum.fill(0);
      for(let x=0;x<w*stride;x++){const i=3*Math.floor(x/stride),scale=Pow[rows[3*W+x]];for(let c=0;c<3;c++)sum[i+c]+=rows[c*W+x]*scale}
      if((y+1)%stride===0){const iy=Math.floor(y/stride);if(iy<h)for(let x=0;x<w;x++){const j=4*(iy*w+x);for(let c=0;c<3;c++)rgba[j+c]=half(sum[x*3+c]/(stride*stride));rgba[j+3]=0x3c00}}
    }
    return {rgba,w,h};
  }
  function release(){++ticket;desired=null;active=null;pending=null;state.probe=null;for(const t of lobes.values())t.dispose();lobes.clear()}
  async function load(k,c){
    if(!loadingManifest)loadingManifest=fetch('./ibl/manifest.json',{credentials:'same-origin'}).then(r=>r.ok?r.json():{}).catch(()=>({})).then(x=>manifest=x);
    const available=manifest||await loadingManifest;if(!available.rooms?.includes(k)||!live){if(desired===k)state.probeState='analytic';return;}
    const my=ticket;pending=k;state.probeState='loading';
    try{const r=await fetch('./ibl/'+k+'.hdr',{credentials:'same-origin'});if(!r.ok)throw Error('Probe unavailable');const b=await r.arrayBuffer();
      await window.__homePerf?.waitIdle();
      if(my!==ticket||desired!==k||!live)return;
      const t=parse(b),target=c.prefilter(t.rgba,t.w,t.h);target.texture.name='room IBL / '+k;lobes.set(k,target);
      if(my===ticket&&desired===k&&live){active=k;state.probeState='ready';c.invalidate()}
      for(const [old,obsolete] of lobes){if(lobes.size<=2)break;if(old===active)continue;lobes.delete(old);obsolete.dispose()}
    }catch(e){if(my===ticket){misses.add(k);state.probeState='fallback';console.warn('Room-light fallback:',e.message)}}
    finally{if(pending===k)pending=null}
  }
  function choose(c,k){
    if(desired!==k){ticket++;desired=k;pending=null}
    if(!k){active=null;state.probe=null;state.probeState='analytic';return null}
    if(lobes.has(k)){active=k;state.probe=k;state.probeState='ready';return lobes.get(k).texture}
    active=null;state.probe=null;state.probeState=misses.has(k)?'fallback':'loading';
    if(pending!==k&&!misses.has(k)){pending=k;load(k,c).then(()=>{if(pending===k)pending=null});}
    return null;
  }
  function apply(c){ctx=c;live=true;
    const {st,ext,walk,scene,ren,sun,sky,portals,practicals,entrance,q}=c;
    state.frames++;state.room=c.room;state.ultra=!!c.ultra;
    const rich=q!=='economy',day=!st.night,interior=walk&&c.room!=='balcony';
    if((!rich||c.ultra)&&lobes.size)release();
    const roomFile={living:'living',bed:'bedroom',bath:'bath',hall:'hall'}[c.room];
    const nightRef=(!day && st.switches[c.room] && (st.k===2700||st.k===3000));
    const key=rich&&(day||nightRef)&&interior&&!c.ultra&&!c.animating&&roomFile ? roomFile+(nightRef?'-night':''):null;
    const local=choose(c,key);
    if(!rich){
      if(walk&&day){ren.toneMappingExposure*=.91;scene.environmentIntensity*=.8}
      return;
    }
    const gift = window.__homeVisual?.gift;
    if(ext){
      sky.intensity=gift ? .27 : .205;
      sky.color.set(gift?0xe1e7ef:0xd2dce4);
      sky.groundColor.set(0x826b57);
      scene.environmentIntensity=gift ? .41 : .34;
      ren.toneMappingExposure=gift ? 1.13 : 1.2;
      const levels=gift?[1.23,.66,.89]:[1.45,.52,.73];
      const colors=gift?[0xffe2c6,0xd7e3ef,0xffd5ab]:[0xffdbb6,0xc3d3de,0xffdbb9];
      entrance.forEach((light,i)=>{
        light.intensity=light.userData.base*levels[i];
        light.color.set(colors[i]);
      });
      return;
    }
    if(!walk)return;
    if(day){
      const quiet=c.room==='bath'||c.room==='hall';sky.color.set(0xdce9fb);sky.groundColor.set(0xb6aaa2);
      sky.intensity=quiet?.16:.235;
      ren.toneMappingExposure=quiet?1.29:1.22;
      scene.environmentIntensity=quiet?.34:.32;
      // Morning sun is admitted through the actual two apertures. Cool sky & warm key are independent.
      sun.color.set(0xfff3e1);sun.position.set(1.75,4.0,-11.3);sun.target.position.set(4.7,.32,-1.7);
      if(!quiet)sun.intensity=c.room==='balcony'?1.64:2.65;
      for(const p of portals){p.color.set(0xe4eeff);p.intensity*=quiet?1.13:1.32}
      for(const p of practicals)if(p.userData.room===c.room)p.intensity*=.68;
      if(local){scene.environment=local;scene.environmentRotation.set(0,0,0);scene.environmentIntensity=(manifest?.intensity?.[key]??.69);sky.intensity*=.56}
    }else{
      // Preserve switch-dependent practical illumination with a dim cool sky in the shadows.
      sky.color.set(0xc0cce8);sky.groundColor.set(0x796149);sky.intensity=.073;
      scene.environmentIntensity=.112;ren.toneMappingExposure=1.22;
      for(const p of practicals)if(p.userData.room===c.room&&p.isSpotLight){p.penumbra=.68;p.intensity*=1.04}
      if(local){scene.environment=local;scene.environmentRotation.set(0,0,0);scene.environmentIntensity=(manifest?.intensity?.[key]??.69);sky.intensity*=.60}
    }
    if(interior&&day&&scene.background?.isTexture)scene.backgroundIntensity=gift?1.10:1.27;
    if(gift && interior && !day){
      // Soft spill from the active practicals. Keep unlit rooms cool and dim.
      const lit=st.switches[c.room];
      sky.intensity=lit ? .083 : .048;
      sky.groundColor.set(lit ? 0x997861 : 0x585669);
      ren.toneMappingExposure=lit ? 1.16 : 1.08;
      for(const light of practicals){
        if(light.isSpotLight && light.userData.room===c.room)light.penumbra=.83;
      }
    }
    if(gift&&interior&&day){
      ren.toneMappingExposure*=c.room==='hall' ? 1.01 : .97;
      if(c.room==='living'||c.room==='bed'){
        sun.color.set(0xffeed9);
        sun.intensity=2.48;
        sky.color.set(0xe4efff);
        sky.intensity*=1.09;
      }
      sky.groundColor.set(0xc0ad9a);
      for(const light of practicals){
        if(light.userData.room===c.room&&light.isSpotLight)light.intensity*=.82;
      }
    }
  }
  const api=window.__homeFilm={apply,state,release,decode:parse,clean:false};
  const frame=document.getElementById('photoFrame'),exit=document.getElementById('photoExit');
  function clean(on){if(!frame||!exit||!window.__home||window.__home.entry.active)return;api.clean=!!on;document.body.classList.toggle('clean-frame',api.clean);frame.setAttribute('aria-pressed',String(api.clean));exit.hidden=!api.clean;if(api.clean){document.getElementById('panel').hidden=true;exit.focus({preventScroll:true})}else{frame.focus({preventScroll:true})}}
  frame?.addEventListener('click',()=>clean(!api.clean));exit?.addEventListener('click',()=>clean(false));
  addEventListener('keydown',e=>{if(e.key==='Escape'&&api.clean)clean(false);else if(e.key.toLowerCase()==='c'&&!e.ctrlKey&&!e.metaKey&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName))clean(!api.clean)});
  document.addEventListener('webglcontextlost',()=>{live=false;release()},true);
})();
