from playwright.sync_api import sync_playwright
import base64,sys
with sync_playwright() as w:
 b=w.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader','--js-flags=--max-old-space-size=192'])
 p=b.new_page(viewport=dict(width=512,height=288),is_mobile=True,has_touch=True,reduced_motion='reduce')
 p.on('pageerror',lambda e:print('ERROR',e))
 p.on('console',lambda e:print(e.text[:300]) if e.type=='error' else None)
 p.add_init_script("Object.defineProperty(navigator,'deviceMemory',{get:()=>2})")
 p.goto('http://127.0.0.1:3000/')
 p.wait_for_function('!!window.__home',timeout=200000)
 E=p.evaluate
 print(E("""()=>{window.h=__home;window.g=h.ren.getContext();return [__homeVisual.mode,studio.instances,h.entry.routeValid,__homeDetails.report, h.doors.map(o=>o.name),h.groups.map(o=>o.name)]}"""))
 p.set_viewport_size(dict(width=288,height=512))
 print('portrait gate',p.is_visible('#landscapeGate'))
 p.set_viewport_size(dict(width=512,height=288))
 p.locator('#entrySkip').tap(timeout=180000)
 print('skip',E('h.st.mode'))
 def frame(k):
  data=E("""k=>{if(h.roomInfo[k])h.teleport(k);else if(k==='night')day.click();else h.setMode(k);h.mark();h.entry.forceDraw();return [h.canStand(h.cam.position.x,h.cam.position.z),g.getError(),h.ren.info.render.calls,h.ren.domElement.toDataURL()]}""",k)
  print(k,data[:3]);open(k+'.png','wb').write(base64.b64decode(data[3].split(',')[1]))
 for k in ['living','bed','bath','hall','balcony','night','plan','orbit']:frame(k)
 print(E("""()=>{let out=[];h.setMode('walk');h.teleport('living');let check=(k,v)=>out.push([k,!!v]);check('wall',!h.canStand(-1,-1));let c=h.st.cut;cut.click();check('cut',c!==h.st.cut);
 for(let el of document.querySelectorAll('[data-k]')){el.click();check(el.dataset.k,h.st.k===+el.dataset.k)}
 for(let el of document.querySelectorAll('[data-sw]')){let k=el.dataset.sw,b=h.st.switches[k];el.click();check(k,h.st.switches[k]!==b)}
 for(let o of h.doors){door.value=o.name;let old=!!h.st.doors[o.name];swing.click();check(o.name,!!h.st.doors[o.name]!==old)}
 item.value='Item_Desk';item.onchange();tint.value='#654321';tint.oninput();finish.value='oak';finish.onchange();rot.click();document.querySelector('[data-move=e]').click();save.click();restore.click();load.click();let d=h.st.edits.Item_Desk;check('restore',d?.x===.1&&d.r>0&&d.color==='#654321'&&d.finish==='oak');return [out,d]}"""))
 p.wait_for_timeout(1000)
 print('angle',E("h.doors.map(o=>o.userData.hingeAngle)"))
 p.mouse.move(250,120);p.mouse.down();a=E('h.cam.rotation.y');p.mouse.move(300,120);p.mouse.up()
 print('look',a,E('h.cam.rotation.y'))
 print('loss',E("""()=>{window.ext=g.getExtension('WEBGL_lose_context');ext.loseContext();return !!ext}"""))
 p.wait_for_function('g.isContextLost()')
 p.wait_for_timeout(500);E('ext.restoreContext()')
 p.wait_for_function('!g.isContextLost()',timeout=180000)
 print('restored',E('()=>{h.mark();h.entry.forceDraw();return [g.getError(),h.ren.info.render.calls,h.st.edits.Item_Desk]}'))
