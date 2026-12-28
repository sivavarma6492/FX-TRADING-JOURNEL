"""Browser checks against an isolated local build (no user database)."""
from pathlib import Path
import json,sys,os,tempfile,time,threading
from playwright.sync_api import sync_playwright
payload=Path(sys.argv[1]).resolve()
sys.path.insert(0,str(payload/'app/backend'))
import traceback
try:
 with tempfile.TemporaryDirectory() as tmp:
  os.environ.update(APPDATA=tmp,LOCALAPPDATA=tmp)
  import website
  pages=[]
  website.open_page=lambda port,key:pages.append(f'http://127.0.1.1:{port}/launch/{key}')
  threading.Thread(target=website.run,daemon=True).start()
  for _ in range(100):
   if pages:break
   time.sleep(.15)
  assert pages,'Launcher did not start'
  with sync_playwright() as p:
   browser=p.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
   page=browser.new_page(viewport={'width':1440,'height':1000})
   page.set_default_timeout(15000)
   errors=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   page.goto(pages[0])
   page.get_by_text('Dashboard',exact=True).first.wait_for()
   page.evaluate("location.hash='/analytics'")
   page.get_by_role('heading',name='Directional Bias').wait_for()
   page.get_by_text('No closed trades',exact=True).first.wait_for()
   assert 'No closed trades' in page.locator('.bias-center').inner_text()
   assert page.locator('.bias-animal').count()==2
   assert page.locator('.bias-animal').first.evaluate("(e)=>getComputedStyle(e).backgroundImage.includes('data:image/webp;base64,')")
   page.evaluate("document.documentElement.dataset.premiumMotion='true';document.documentElement.dataset.kineticMode='cinematic'")
   dial=page.locator('.bias-emblem .kinetic-c').first
   page.locator(".bias-emblem").first.scroll_into_view_if_needed()
   page.wait_for_timeout(300)
   assert dial.evaluate("(e)=>getComputedStyle(e).animationName")=='kinetic-rotate'
   first=dial.evaluate("(e)=>getComputedStyle(e).transform")
   page.wait_for_timeout(400)
   second=dial.evaluate("(e)=>getComputedStyle(e).transform")
   assert first!=second,(first,second)
   # Confirm actual chart rings remain decorative and stopped in reduced-motion mode.
   page.screenshot(path=str(Path(sys.argv[3])/'analytics-light.png'))
   page.evaluate("document.documentElement.dataset.kineticMode='subtle'")
   assert page.locator('.bias-emblem .kinetic-visual').first.evaluate("(e)=>getComputedStyle(e).display")=='none'
   page.evaluate("document.documentElement.dataset.kineticMode='cinematic'")
   page.emulate_media(reduced_motion='reduce')
   assert page.locator('.bias-emblem .kinetic-visual').first.evaluate("(e)=>getComputedStyle(e).display")=='none'
   page.emulate_media(reduced_motion='no-preference')
   page.set_viewport_size({'width':390,'height':844})
   page.locator('.bias-panel').scroll_into_view_if_needed()
   assert page.locator('.bias-panel').evaluate("(e)=>e.scrollWidth<=e.clientWidth+2")
   page.screenshot(path=str(Path(sys.argv[3])/'analytics-mobile.png'))
   assert not errors,errors
   print('PASS: real blank-journal analytics page, inline artwork, continuous motion, subtle and reduced-motion mode, mobile card width, no JS page errors.',file=sys.__stdout__,flush=True)
   browser.close()
  os._exit(0)
except BaseException:
 traceback.print_exc(file=sys.__stderr__)
 sys.__stderr__.flush()
 os._exit(1)
