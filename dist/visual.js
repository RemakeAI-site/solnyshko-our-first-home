/* Landscape-first shell + independent framebuffer quality. No new external dependencies. */
(()=>{
 const touch=()=>matchMedia('(pointer:coarse)').matches||(navigator.maxTouchPoints>0&&(navigator.userAgentData?.mobile||/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)||Math.min(screen.width,screen.height)<=820));
 const read=()=>{try{return localStorage.getItem('solnyshko-render-quality')}catch{return null}};
 const gift=new URLSearchParams(location.search).get('edition')==='gift';
 document.documentElement.classList.toggle('gift-edition',gift);
 if(gift){
   document.title='Солнышко · Наш первый дом';
   document.querySelector('.entryEdition').textContent='Арсений и Эмилия';
   document.querySelector('.entryStory p').textContent='Наша первая квартира';
   document.querySelector('#jumpRoom').setAttribute('title','Перейти в комнату');
 }
 const v={gift,mode:(gift?'cinema':read())||(touch()?(navigator.deviceMemory&&navigator.deviceMemory<3?'economy':'sharp'):'cinema'),lastDpr:1};
 if(!['economy','sharp','cinema'].includes(v.mode))v.mode='sharp';
 v.mobile=touch;
 v.sharp=()=>v.mode!=='economy';
 v.rich=()=>v.mode==='sharp';
 v.ratio=(eco,ultra=false)=>{const device=window.devicePixelRatio||1;if(v.mode==='economy')return Math.min(1,device);let phone=touch();let max=phone?1.65:v.mode==='cinema'?2.4:2;let budget=ultra?1.0e6:phone?1.12e6:v.mode==='cinema'?3e6:1.75e6;return Math.max(1,Math.min(device,max,Math.sqrt(budget/Math.max(1,innerWidth*innerHeight))))};
 v.shadows=(eco,ultra=false)=>!eco||(v.mode==='sharp'&&!ultra);
 window.__homeVisual=v;
 const gate=document.getElementById('landscapeGate'), go=document.getElementById('rotateFull'), help=document.getElementById('rotateHelp'), entryFull=document.getElementById('entryFull'), selector=document.getElementById('renderQuality');
 const landscape=()=>innerWidth>innerHeight;
 function resize(){const mobile=touch();document.body.classList.toggle('touch-game',mobile);gate.hidden=!mobile||landscape();entryFull.hidden=!mobile||!landscape();if(!gate.hidden){document.body.classList.add('orientation-blocked');const e=window.__home?.entry;if(e?.running&&!e.pauseAt)e.pauseAt=performance.now()}else{document.body.classList.remove('orientation-blocked');const e=window.__home?.entry;if(e?.running&&e.pauseAt&&!document.hidden){e.phaseStart+=performance.now()-e.pauseAt;e.pauseAt=0}}window.__home?.mark?.()}
 async function fullscreen(){
  try{if(!document.fullscreenElement){let request=document.documentElement.requestFullscreen||document.documentElement.webkitRequestFullscreen;if(request)await request.call(document.documentElement)}
   if(screen.orientation?.lock)await screen.orientation.lock('landscape');
  }catch(e){if(!landscape())help.textContent='Поверни телефон вручную и включи автоповорот экрана.'}
  resize()
 }
 go.addEventListener('click',fullscreen);entryFull.addEventListener('click',fullscreen);
 document.addEventListener('fullscreenchange',()=>{if(document.fullscreenElement&&touch()&&screen.orientation?.lock)screen.orientation.lock('landscape').catch(()=>{});resize()});
 addEventListener('resize',resize,{passive:true});addEventListener('orientationchange',resize,{passive:true});screen.orientation?.addEventListener?.('change',resize);
 selector.value=v.mode;selector.addEventListener('change',()=>{v.mode=selector.value;try{if(!gift)localStorage.setItem('solnyshko-render-quality',v.mode)}catch{};window.__home?.setVisualQuality?.(v.mode)});
 resize();
})();
