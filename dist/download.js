/* Private, client-side export of the local V96.4 web files. */
(function(root){
  'use strict';
  function check(signal){if(signal?.aborted)throw new DOMException('Отменено','AbortError')}
  async function digest(bytes){return Array.from(new Uint8Array(await root.crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')}
  async function fetchAsset(item,fetcher,signal,ziplib){
    check(signal);
    if(!/^[a-zA-Z0-9._/-]+$/.test(item.path)||item.path.startsWith('/')||item.path.split('/').includes('..'))throw new Error('Путь файла недопустим');
    const r=await fetcher('./'+item.path,{signal,credentials:'same-origin',cache:'force-cache'});
    if(!r.ok)throw new Error(item.name+': HTTP '+r.status);
    let b=new Uint8Array(await r.arrayBuffer());check(signal);
    if(b.length===item.bytes&&await digest(b)===item.sha256)return b;
    // Some CDNs decode gzip transparently. Confirm decoded GLB exactly, then restore gzip.
    if(item.decodedSha256&&b.length===item.decodedBytes&&await digest(b)===item.decodedSha256){
      if(typeof root.CompressionStream==='function'){
        const s=new Blob([b]).stream().pipeThrough(new CompressionStream('gzip'));b=new Uint8Array(await new Response(s).arrayBuffer());
      }else b=ziplib.gzipSync(b,{level:3});
      check(signal);return b;
    }
    throw new Error('Контрольная сумма не совпала: '+item.name);
  }
  async function build({manifest,part='full',ziplib,fetcher,write,signal,onProgress=()=>{}}){
    if(manifest.version!=='96.4'||!Array.isArray(manifest.files)||manifest.files.length!==133)throw new Error('Неверный список файлов');
    const files=manifest.files.filter(x=>part==='full'||x.part===Number(part));
    if(!files.length)throw new Error('Архив пуст');
    const total=files.reduce((n,x)=>n+x.bytes,0);let done=0,chain=Promise.resolve(),failure=null,finished=false;
    const zip=new ziplib.Zip((err,chunk,final)=>{
      if(err){failure=err;return}
      if(chunk?.length)chain=chain.then(()=>{check(signal);return write(chunk)});
      if(final)finished=true;
    });
    try{
      for(const item of files){
        if(!/^[a-zA-Z0-9._/-]+$/.test(item.name)||item.name.startsWith('/')||item.name.split('/').includes('..'))throw new Error('Имя файла недопустимо');
        onProgress(done,total,item.name);
        const b=await fetchAsset(item,fetcher,signal,ziplib);
        const entry=new ziplib.ZipPassThrough(item.name);zip.add(entry);entry.push(b,true);
        await chain;if(failure)throw failure;done+=item.bytes;
        onProgress(done,total,item.name);
      }
      zip.end();await chain;if(failure)throw failure;if(!finished)throw new Error('Архив не завершён');check(signal);
    }catch(e){try{zip.terminate()}catch{}throw e}
    return {files:files.length,bytes:total};
  }
  root.HomeZipExport={build,fetchAsset};
  if(typeof document==='undefined')return;
  const by=id=>document.getElementById(id),buttons=[...document.querySelectorAll('[data-pack]')];
  let controller=null,objectUrl=null;
  const fmt=b=>(b/1e6).toFixed(1)+' МБ';
  const names={full:'SOLNYSHKO_OUR_FIRST_HOME_V96.4.zip','1':'01_SOLNYSHKO_V96.4_GAME_2K.zip','2':'02_SOLNYSHKO_V96.4_4K.zip','3':'03_SOLNYSHKO_V96.4_8K.zip'};
  function clearLink(){by('save').hidden=true;if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=null}}
  by('cancel').onclick=()=>controller?.abort();
  async function run(part){
    if(controller)return;
    clearLink();const active=new AbortController();controller=active;const signal=active.signal;
    let writer=null,handle=null,chunks=[];
    buttons.forEach(b=>b.disabled=true);by('cancel').hidden=false;by('progress').value=0;
    by('status').textContent='Подготавливаем архив…';
    try{
      // On desktop, stream directly to a user-chosen local file rather than holding all bytes.
      if(typeof root.showSaveFilePicker==='function'&&part==='full'){
        try{handle=await root.showSaveFilePicker({suggestedName:names[part],types:[{description:'ZIP архив',accept:{'application/zip':['.zip']}}]});writer=await handle.createWritable()}
        catch(e){if(e.name==='AbortError')throw e;writer=null}
      }
      const result=await fetch('./export-manifest.json',{signal,credentials:'same-origin'});if(!result.ok)throw Error('Список файлов недоступен');
      const manifest=await result.json();
      const v=await build({manifest,part,ziplib:root.fflate,fetcher:root.fetch.bind(root),signal,
        write:c=>writer?writer.write(c):chunks.push(c),
        onProgress:(done,total,name)=>{by('progress').value=done/total;by('status').textContent=fmt(done)+' / '+fmt(total)+' · '+name}});
      if(writer){await writer.close();writer=null;by('status').textContent='Готово: '+names[part]+' сохранён ('+v.files+' файлов).'}
      else{
        const blob=new Blob(chunks,{type:'application/zip'});chunks=[];
        objectUrl=URL.createObjectURL(blob);const a=by('save');a.href=objectUrl;a.download=names[part];a.hidden=false;
        by('status').textContent='Готово: '+v.files+' файлов · '+fmt(blob.size)+'. Нажмите «Скачать готовый ZIP».';
      }
      by('progress').value=1;
    }catch(e){try{if(writer)await writer.abort()}catch{}chunks=[];by('status').textContent=e.name==='AbortError'?'Сборка остановлена.':'Не удалось собрать архив: '+(e.message||e);by('progress').value=0}
    finally{controller=null;by('cancel').hidden=true;buttons.forEach(b=>b.disabled=false)}
  }
  buttons.forEach(b=>b.addEventListener('click',()=>run(b.dataset.pack)));
})(typeof window==='undefined'?globalThis:window);
