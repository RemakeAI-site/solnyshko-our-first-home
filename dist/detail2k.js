/* Automatic medium detail uses the existing cancel-safe HD pipeline. */
(()=>{
 let done=false,insideAt=0;
 const attempt=()=>{
  const a=window.__home;
  if(done||!a||a.entry?.active||a.st.mode!=='walk'||document.hidden||document.body.classList.contains('orientation-blocked'))return false;
  if(!insideAt)insideAt=performance.now();
  if(performance.now()-insideAt<2500||window.__homePerf?.busy())return false;
  done=true;
  const mode=window.__homeVisual?.mode;
  // No downloads when the visitor deliberately selected performance or any previous HD preference.
  if(!['sharp','cinema'].includes(mode)||!a.hd.available||a.hd.on||a.hd.busy||a.hd.seq!==0||Number(navigator.deviceMemory||4)<(window.__homeVisual?.gift?4:window.__homeVisual?.mobile()?6:4))return true;
  const s=document.getElementById('hdResolution');
  if(!s||!Array.from(s.options).some(o=>o.value==='2048'))return true;
  s.value=window.__homeVisual?.gift&&!window.__homeVisual.mobile()&&!window.studio?.software&&navigator.deviceMemory>=8?'4096':'2048';s.dispatchEvent(new Event('change'));
  a.hdToggle();
  return true;
 };
 let timer=setInterval(()=>{if(attempt()){clearInterval(timer)}},400);
 setTimeout(()=>clearInterval(timer),180000);
})();
