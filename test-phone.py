"""Run against dist served on 127.0.0.1:3081. Chromium emulation only."""
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium',
        args=['--no-sandbox','--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport=dict(width=844,height=390),device_scale_factor=3,
        is_mobile=True,has_touch=True,user_agent=pw.devices['iPhone 13']['user_agent'])
    page.set_default_timeout(180000)
    errors=[]
    page.on('pageerror',lambda error: errors.append(str(error)))
    page.on('response',lambda r: errors.append(r.url) if r.status>=400 else None)
    page.add_init_script('Element.prototype.requestFullscreen=undefined;Element.prototype.webkitRequestFullscreen=undefined')
    session=page.context.new_cdp_session(page)
    session.send('Network.enable')
    session.send('Network.emulateNetworkConditions',dict(offline=False,latency=70,downloadThroughput=1500000,uploadThroughput=500000))
    for attempt in range(2):
        if attempt:
            session.send('Network.clearBrowserCache')
            page.set_viewport_size(dict(width=390,height=844))
        page.goto('http://127.0.0.1:3081/gift.html')
        if attempt:
            page.wait_for_function("document.querySelector('#rotateProgress').hasAttribute('data-models')")
            page.set_viewport_size(dict(width=844,height=390))
        page.wait_for_function('!!window.__home && landscapeGate.hidden')
        print(page.evaluate('[performance.now(),performance.getEntriesByType("resource").reduce((n,r)=>n+r.transferSize,0)]'))
        assert page.evaluate('''__home.entry.routeValid && __homeVisual.phone && __homeVisual.gift &&
            __homeDetails.report.loaded.length===8 && __homeGeometry.state.gzip===9 &&
            document.querySelector("canvas").clientWidth===innerWidth &&
            document.querySelector("canvas").clientHeight===innerHeight''')
        print(page.evaluate('phoneAssets.state'))
        if attempt:
            assert page.evaluate('phoneAssets.state.hits===13')
    page.screenshot(path='/tmp/door964.png',scale='css')
    page.locator('#entryFull').tap()
    page.locator('#screenHelp button').tap()
    page.locator('#entryStart').tap()
    page.wait_for_function('__home.st.mode==="walk"')
    assert page.evaluate('__home.st.doors.Door_Entry && __home.ren.getContext().getError()===0 && stick.offsetWidth>0')
    assert not errors,errors
    print('Passed')
