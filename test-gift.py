from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport={'width':760,'height':335},is_mobile=True,has_touch=True)
    page.set_default_timeout(180000)
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.add_init_script("localStorage.setItem('solnyshko-render-quality','economy')")
    page.goto('http://127.0.0.1:3000/gift.html')
    page.wait_for_function('!!window.__home',timeout=120000)
    assert page.evaluate('__homeVisual.mode==="cinema" && __home.entry.routeValid && __home.entry.phase==="idle" && __home.entry.door.userData.hingeAngle===0')
    assert page.locator('#entryStart').is_visible()
    assert not page.locator('#entrySkip').is_visible()
    assert not page.locator('#day').is_visible()
    page.screenshot(path="door62.png",timeout=120000)
    page.evaluate('document.getElementById("entryStart").click()')
    assert page.evaluate('__home.entry.running || __home.st.mode==="walk"')
    page.wait_for_function('__home.st.mode==="walk"',timeout=120000)
    assert page.evaluate("""() => {
        const plan = document.querySelector('[data-mode=plan]');
        return __home.st.doors.Door_Entry && __home.ren.getContext().getError()===0 &&
            stick.getClientRects().length>0 && plan.getClientRects().length===0;
    }""")
    print(page.evaluate("[__home.performance.entryCpuMs,__home.ren.info.render.calls,__home.ren.info.render.triangles]"))
    page.screenshot(path="walk62.png",timeout=180000)
    assert not errors,errors
    print('Gift route, cinema override, closed door, animation, walk mode, touch controls and WebGL passed')
