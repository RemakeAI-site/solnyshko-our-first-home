/* Dynamic geometric floor occlusion for Our First Home. No remote dependencies.
   A top-down height field of actual editable geometry, with height-dependent
   soft penumbra; independent of the architectural indirect-light bake. */
(function(root){
  'use strict';
  function build(roots,W,H,worldX=7.8,worldZ=7.4){
    const len=W*H, height=new Float32Array(len); height.fill(Infinity);
    let tris=0,pixelTests=0,meshCount=0; const maxTests=12e6;
    const px=W/worldX,pz=H/worldZ;
    const maxY=.86;
    const seen=new Set;
    function project(mesh){
      if(seen.has(mesh)||!mesh.geometry||!mesh.geometry.attributes?.position)return;
      seen.add(mesh);
      const mats=Array.isArray(mesh.material)?mesh.material:[mesh.material];
      if(!mats.some(m=>m&&!m.transparent&&!(m.transmission>.05)))return;
      if(/glass|sheer|tulle|voile|carpet|rug/i.test(mesh.name+' '+mats.map(m=>m?.name).join(' ')))return;
      const pos=mesh.geometry.attributes.position, mat=mesh.matrixWorld.elements, ind=mesh.geometry.index;
      if(!pos||pos.count<3)return;
      const projected=new Float32Array(pos.count*3);let yMin=Infinity,yMax=-Infinity;
      let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
      for(let j=0;j<pos.count;j++){
        const x=pos.getX(j),y=pos.getY(j),z=pos.getZ(j);
        const X=mat[0]*x+mat[4]*y+mat[8]*z+mat[12],Y=mat[1]*x+mat[5]*y+mat[9]*z+mat[13],Z=mat[2]*x+mat[6]*y+mat[10]*z+mat[14];
        projected[3*j]=X*px;projected[3*j+1]=Y;projected[3*j+2]=-Z*pz;
        yMin=Math.min(yMin,Y);yMax=Math.max(yMax,Y);minX=Math.min(minX,X);maxX=Math.max(maxX,X);minZ=Math.min(minZ,-Z);maxZ=Math.max(maxZ,-Z);
      }
      if(yMin>maxY||yMax<-.035||maxX<0||minX>worldX||maxZ<0||minZ>worldZ)return;
      meshCount++;
      const cnt=ind?ind.count:pos.count;
      for(let j=0;j+2<cnt;j+=3){
        if(pixelTests>maxTests)throw Error('contact budget');
        const ia=3*(ind?ind.getX(j):j),ib=3*(ind?ind.getX(j+1):j+1),ic=3*(ind?ind.getX(j+2):j+2);
        const ax=projected[ia],ay=projected[ia+1],az=projected[ia+2],bx=projected[ib],by=projected[ib+1],bz=projected[ib+2],cx=projected[ic],cy=projected[ic+1],cz=projected[ic+2];
        if(Math.min(ay,by,cy)>maxY||Math.max(ay,by,cy)<-.035)continue;
        const den=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz);
        if(!Number.isFinite(den)||Math.abs(den)<1e-5)continue;
        const xmin=Math.max(0,Math.floor(Math.min(ax,bx,cx))),xmax=Math.min(W-1,Math.floor(Math.max(ax,bx,cx))),zmin=Math.max(0,Math.floor(Math.min(az,bz,cz))),zmax=Math.min(H-1,Math.floor(Math.max(az,bz,cz)));
        if(xmax<xmin||zmax<zmin)continue;
        tris++;pixelTests+=(xmax-xmin+1)*(zmax-zmin+1);
        for(let z=zmin;z<=zmax;z++)for(let x=xmin;x<=xmax;x++){
          const a=((bz-cz)*(x+.5-cx)+(cx-bx)*(z+.5-cz))/den,b=((cz-az)*(x+.5-cx)+(ax-cx)*(z+.5-cz))/den,c=1-a-b;
          if(a<-.00001||b<-.00001||c<-.00001)continue;
          const yy=a*ay+b*by+c*cy;
          if(yy>=-.035&&yy<=maxY){const q=z*W+x;height[q]=Math.min(height[q],Math.max(0,yy))}
        }
      }
    }
    for(const obj of roots){
      if(!obj||!obj.visible)continue;
      obj.updateWorldMatrix(true,true);
      obj.traverse(mesh=>{
        if(!mesh.isMesh||!mesh.visible)return;
        for(let node=mesh;node&&node!==obj;node=node.parent)if(!node.visible)return;
        project(mesh)
      })
    }
    // A broad occluder near the floor produces a larger dark contact region;
    // a raised tabletop is softer and substantially less dark. Gaussian
    // approximation to the diffuse hemispherical solid angle, in metres.
    const dark=new Float32Array(len),raw=new Float32Array(len),temp=new Float32Array(len),blur=new Float32Array(len);
    function filtered(low,high,sigma,weight,first){
      for(let i=0;i<len;i++){const y=height[i];raw[i]=(y<=high&&(first||y>low))?1:0}
      const radius=Math.min(32,Math.ceil(sigma*2.7));const k=new Float32Array(radius+1);
      let norm=0;for(let i=0;i<=radius;i++){k[i]=Math.exp(-i*i/(2*sigma*sigma));norm+=(i?2:1)*k[i]}
      for(let i=0;i<=radius;i++)k[i]/=norm;
      for(let z=0;z<H;z++)for(let x=0;x<W;x++){let q=z*W+x,v=raw[q]*k[0];for(let i=1;i<=radius;i++)v+=((x>=i?raw[q-i]:0)+(x+i<W?raw[q+i]:0))*k[i];temp[q]=v}
      for(let z=0;z<H;z++)for(let x=0;x<W;x++){let q=z*W+x,v=temp[q]*k[0];for(let i=1;i<=radius;i++)v+=((z>=i?temp[q-i*W]:0)+(z+i<H?temp[q+i*W]:0))*k[i];blur[q]=v}
      for(let i=0;i<len;i++)dark[i]+=weight*blur[i];
    }
    filtered(0,.085,Math.max(1.05,px*.038),.81,true);
    filtered(.085,.24,Math.max(1.5,px*.075),.56,false);
    filtered(.24,.48,Math.max(2,px*.13),.34,false);
    filtered(.48,.86,Math.max(2.4,px*.19),.20,false);
    const rgb=new Uint8ClampedArray(len*4);let contact=0,darkest=255;
    for(let i=0;i<len;i++){const d=Math.round(255*Math.max(.2,Math.min(1,1-dark[i])));rgb[4*i]=rgb[4*i+1]=rgb[4*i+2]=d;rgb[4*i+3]=255;if(d<245)contact++;darkest=Math.min(darkest,d)}
    return {rgb,stats:{tris,meshCount,pixelTests,contact,darkest,W,H}}
  }
  let mini=null,lastSignature=null;
  const state={updates:0, fallback:0, lastMs:0,stats:null};
  function render(contact){
    try{
      if(!mini)mini=document.createElement('canvas');
      const compact=window.__homeVisual?.mode==='economy'||(navigator.deviceMemory&&navigator.deviceMemory<3);
      const W=compact?288:384,H=compact?273:364;
      const signature=[W,H,contact.canvas.width,contact.canvas.height,...contact.casters.map(o=>{o.updateWorldMatrix(true,false);return [o.uuid||o.name,o.visible,...Array.from(o.matrixWorld.elements),...o.children.map(c=>[c.uuid||c.name,c.visible])].join(':')})].join('|');
      if(lastSignature===signature){state.cacheHits=(state.cacheHits||0)+1;return true}
      if(mini.width!==W||mini.height!==H){mini.width=W;mini.height=H}
      const t=performance.now();
      const out=build(contact.casters,W,H);const c=mini.getContext('2d');
      c.putImageData(new ImageData(out.rgb,W,H),0,0);
      const target=contact.canvas.getContext('2d');target.save();target.fillStyle='#fff';target.fillRect(0,0,target.canvas.width,target.canvas.height);target.imageSmoothingEnabled=true;target.drawImage(mini,0,0,target.canvas.width,target.canvas.height);target.restore();
      if(out.stats.meshCount>0)lastSignature=signature;state.stats=out.stats;state.updates++;state.lastMs=Math.round(performance.now()-t);
      return out.stats.meshCount>0;
    }catch(e){state.fallback++;state.reason=String(e?.message||e);return false}
  }
  root.__homeContactDepth={build,render,state};
})(typeof window==='undefined'?globalThis:window);
