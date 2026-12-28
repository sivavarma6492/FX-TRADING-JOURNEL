"""Check themes through the actual Appearance Studio, then visit all navigation pages."""
from pathlib import Path
import sys, os, tempfile, time, threading, traceback
from playwright.sync_api import sync_playwright
payload=Path(sys.argv[1]).resolve()
sys.path.insert(0,str(payload/'app/backend'))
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
  assert pages
  with sync_playwright() as p:
   browser=p.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
   page=browser.new_page(viewport={'width':1440,'height':1000})
   page.set_default_timeout(15000)
   errors=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   page.goto(pages[0]);page.get_by_text('Dashboard',exact=True).first.wait_for()
   for skin,label in [('clay-3d','Sculpted 3D · Lime'),('lavender-3d','Sculpted 3D · Lavender')]:
    page.evaluate("location.hash='/appearance'")
    theme=page.locator('.studio-theme').filter(has_text=label)
    theme.click()
    assert theme.get_attribute('aria-pressed')=='true'
    page.reload()
    theme.wait_for()
    assert theme.get_attribute('aria-pressed')=='true'
    assert page.locator('html').get_attribute('data-skin')==skin
    assert page.locator('html').get_attribute('data-theme')=='light'
    print('PASS Appearance selection and persisted theme',skin,flush=True,file=sys.__stdout__)
   for route in ['','command','wallet','accounts','journal','add-trade','review','terminal','strategies','calendar','news','analytics','psychology','ai','reports','risk','funded','mt5','tradelocker','matchtrader','achievements','settings','appearance','backup']:
    page.evaluate("r=>location.hash='/'+r",route)
    page.wait_for_timeout(400)
    assert page.locator('.app-main').count()==1
    surface=page.locator('.app-main :is(.glass,.glass-panel,.ref-panel,.cc-panel,.pt-panel,.pro-card,.studio-group,.metric-tile,.category-hero,.clay-page-header,.welcome-card,.live-chart-stage,.live-chart-native)').all()
    # Some third-party chart pages have only the external chart. The shell still has the theme.
    assert 'inset' in page.locator('.app-topbar').evaluate("e=>getComputedStyle(e).boxShadow")
    shaded=any('inset' in c.evaluate('e=>getComputedStyle(e).boxShadow') for c in surface[:16])
    assert shaded,route
    assert page.locator('html').get_attribute('data-skin')=='lavender-3d'
    print('PASS route',route or 'dashboard','raised surface',shaded,flush=True,file=sys.__stdout__)
    if route=='ai':page.screenshot(path=str(Path(sys.argv[3])/'sculpted-ai.png'))
   assert not errors,errors
   browser.close()
  os._exit(0)
except BaseException:
 traceback.print_exc(file=sys.__stderr__);sys.__stderr__.flush();os._exit(1)
