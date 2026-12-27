/* Stream lossless compressed geometry when the browser supports native gzip.
   Validate the same decoded GLB (length/header/SHA), with original-path fallback. */
(()=>{
'use strict';
const base=window.__homeVisual.phone?'./phone964/':'./';
let manifest=null;
const counts=new Map();
const status=document.getElementById('status'),portrait=document.getElementById('rotateProgress');
new MutationObserver(()=>{
 portrait.hidden=status.hidden;
 portrait.textContent=status.hasAttribute('data-error')?'Поверни телефон, чтобы повторить загрузку':status.textContent;
}).observe(status,{attributes:true,attributeFilter:['hidden','data-error'],childList:true});
function progress(path,bytes,files){
 if(!window.__homeVisual.phone||status.hidden||status.hasAttribute('data-error'))return;
 counts.set(path,bytes);
 const total=Object.values(files).reduce((n,f)=>n+f.bytes,0);
 const done=Array.from(counts.values()).reduce((a,b)=>a+b,0);
 for(const el of [status,portrait]){
  el.dataset.models='';
  el.style.setProperty('--loaded',Math.min(100,done*100/total)+'%');
 }
}

const state={gzip:0,raw:0,fallback:0,bytes:0,decodedBytes:0,files:[]};
async function catalog(){
 if(!manifest)manifest=phoneAssets.load(base+'geometry-compressed.json',{credentials:'same-origin',cache:'force-cache'}).then(r=>r.ok?r.json():{}).catch(()=>({}));
 return manifest;
}
function validate(b,expected){
 if(!(b instanceof ArrayBuffer)||b.byteLength<20||b.byteLength!==expected.bytes)throw Error('Geometry size mismatch');
 const h=new DataView(b);if(h.getUint32(0,true)!==0x46546c67||h.getUint32(4,true)!==2||h.getUint32(8,true)!==b.byteLength)throw Error('Invalid GLB');
 if(globalThis.crypto?.subtle&&expected.sha256)return crypto.subtle.digest('SHA-256',b).then(hash=>{let actual=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');if(actual!==expected.sha256)throw Error('Geometry hash mismatch');return b});
 return Promise.resolve(b)
}
async function rawFetch(path,expected,signal){
 const r=await fetch('./'+path,{signal,credentials:'same-origin',cache:'force-cache'});if(!r.ok)throw Error('Geometry download failed');
 const b=await validate(await r.arrayBuffer(),expected);state.raw++;state.bytes+=b.byteLength;state.decodedBytes+=b.byteLength;state.files.push({path,format:'raw'});return b
}
async function fetchModel(path,expected,signal,retry=false){
 if(!/^(home\.glb|details\/(living|kitchen_bath|bed_hall|architecture|living58|kitchen58|bed58|curtain58)\/detail\.glb)$/.test(path))throw Error('Invalid geometry path');
 const files=await catalog(),entry=files[path];
 if(base!=='./' && entry)expected=entry;
 else expected=expected||entry;
 if(!expected||!Number.isInteger(expected.bytes)||expected.bytes<20||expected.bytes>25000000)throw Error('Geometry manifest missing');
 const native=typeof DecompressionStream==='function'&&typeof TransformStream==='function'&&typeof ReadableStream==='function';
 const fallback=typeof window.fflate?.gunzipSync==='function';
 if(entry&&entry.bytes===expected.bytes&&(!expected.sha256||entry.sha256===expected.sha256)&&(native||fallback)){
  try{
   const r=await phoneAssets.load(base+path+'.gz',{signal,credentials:'same-origin',cache:'force-cache'},retry);if(!r.ok)throw Error('Compressed geometry unavailable');
   if(!native||!r.body){
    const data=new Uint8Array(await r.arrayBuffer());
    if(signal?.aborted)throw new DOMException('Aborted','AbortError');
    const decoded=data[0]===31&&data[1]===139?window.fflate.gunzipSync(data,{out:new Uint8Array(expected.bytes)}):data;
    const b=await validate(decoded.buffer.slice(decoded.byteOffset,decoded.byteOffset+decoded.byteLength),expected);
    progress(path,b.byteLength,files);state.gzip++;state.bytes+=entry.gzipBytes;state.decodedBytes+=b.byteLength;state.files.push({path,format:'gzip-fallback'});return b
   }
   // Hosting may decode Content-Encoding automatically. Peek a single chunk instead of buffering the packed file.
   const reader=r.body.getReader(),first=await reader.read();if(first.done)throw Error('Empty compressed geometry');
   let chunk=first.value;if(chunk.length<2){const next=await reader.read();if(next.done)throw Error('Truncated geometry');const joined=new Uint8Array(chunk.length+next.value.length);joined.set(chunk);joined.set(next.value,chunk.length);chunk=joined}
   const stream=new ReadableStream({start(c){c.enqueue(chunk)},async pull(c){const n=await reader.read();n.done?c.close():c.enqueue(n.value)},cancel(reason){return reader.cancel(reason)}});
   const gzip=chunk[0]===31&&chunk[1]===139;
   const body=gzip?stream.pipeThrough(new DecompressionStream('gzip')):stream;
   // Strict decoded byte limit prevents accidental excessive allocation.
   let read=0;
   const status=document.getElementById('status');
   let last=0;const limiter=new TransformStream({transform(c,ctr){read+=c.byteLength;
   if(status&&!status.hasAttribute('data-error')&&performance.now()-last>120){
    last=performance.now();
    progress(path,read,files);
    if(path==='home.glb')status.textContent='Загружаем модель · '+Math.floor(100*read/expected.bytes)+'%';
   }if(read>expected.bytes)throw Error('Decoded geometry too large');ctr.enqueue(c)}});
   const b=await validate(await new Response(body.pipeThrough(limiter)).arrayBuffer(),expected);
   progress(path,b.byteLength,files);state.gzip++;state.bytes+=entry.gzipBytes;state.decodedBytes+=b.byteLength;state.files.push({path,format:'gzip'});return b
  }catch(e){if(signal?.aborted)throw e;
   if(base!=='./'&&!retry)return fetchModel(path,expected,signal,true);
   state.fallback++}
 }
 if(entry?.compressedOnly)throw Error('Compressed detail unavailable');
 return rawFetch(path,expected,signal)
}
window.__homeGeometry={fetchModel,state};catalog();
})();
