"""Browser tests of real served UI with an isolated database; no account credentials/data."""
from pathlib import Path
import json,sys,os,tempfile,time,threading,traceback
from playwright.sync_api import sync_playwright
payload=Path(sys.argv[1]).resolve()
out=Path(sys.argv[3]).resolve()
sys.path.insert(0,str(payload/'app/backend'))
SKINS=[("premium","light"),("pro-light","light"),("pro-dark","dark"),("classic","dark"),("pastel","light"),("clean","light"),("aurora","dark"),("prism","dark"),("skyline","dark"),("pearl","light"),("legacy","dark"),("midnight","dark"),("clay-3d","light"),("lavender-3d","light")]
TEST_CONTRAST="""e=>{
 const css=getComputedStyle(e),well=getComputedStyle(e.closest('.hud-stage')).getPropertyValue('--hud-well').trim();
 const c=document.createElement('canvas');c.width=c.height=1;const ctx=c.getContext('2d',{willReadFrequently:true});
 const rgb=(s)=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=s;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data].slice(0,3)};
 const lum=(a)=>a.reduce((sum,n,i)=>sum+[.2126,.7152,.0722][i]*(n/255<=.04045?n/255/12.92:((n/255+.055)/1.055)**2.4),0);
 const a=lum(rgb(css.color)),b=lum(rgb(well));return {ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05),display:css.display,ink:css.color,well};
}"""
def save_pref(page,skin,mode,extra=None):
 page.evaluate("""([skin,mode,extra])=>{let p=JSON.parse(localStorage.getItem('sivaaho.appearance')||'{}');Object.assign(p,{studioRelease:2,clayRelease:1,skin,theme:mode,premiumMotion:true,kineticMode:'cinematic',welcome:false,metricColors:{},surfaceColors:{},cardColor:'',accent:skin==='clay-3d'?'lime':skin==='lavender-3d'?'violet':'sky',...extra});localStorage.setItem('sivaaho.appearance',JSON.stringify(p))}""",[skin,mode,extra or {}])
 page.reload()
 page.locator('.hud-dashboard .hud-stage').first.wait_for()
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
  assert pages,'Launcher failed'
  with sync_playwright() as p:
   browser=p.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
   page=browser.new_page(viewport={'width':1440,'height':1000})
   page.set_default_timeout(15000)
   errors=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   page.goto(pages[0]);page.get_by_text('Dashboard',exact=True).first.wait_for()
   page.evaluate("location.hash='/'")
   page.locator('.hud-dashboard .hud-stage').first.wait_for()
   for skin,mode in ([] if "--charts-only" in sys.argv else SKINS):
    save_pref(page,skin,mode)
    page.locator('.hud-dashboard .hud-stage').first.scroll_into_view_if_needed()
    # Every visible metric uses the same centred instrument as Command Center.
    art=page.locator('.hud-dashboard .hud-art').first
    info=art.evaluate(TEST_CONTRAST)
    assert info['display']=='block' and info['ratio']>=4.5,(skin,info)
    stage=page.locator('.hud-dashboard .hud-stage').first
    assert stage.evaluate('(e)=>e.getBoundingClientRect().height')>=120,skin
    shape=art.locator('.kinetic-a')
    page.wait_for_timeout(120)
    start=shape.evaluate('e=>getComputedStyle(e).transform')
    page.wait_for_timeout(220)
    assert shape.evaluate('e=>getComputedStyle(e).transform')!=start,(skin,start)
    print('PASS',skin,mode,'instrument contrast',round(info['ratio'],2),'rotating shape',file=sys.__stdout__,flush=True)
    if skin in ['clay-3d','lavender-3d']:
     assert stage.evaluate('e=>getComputedStyle(e).boxShadow').startswith('rgb(') or 'inset' in stage.evaluate('e=>getComputedStyle(e).boxShadow')
     card=page.locator('.hud-dashboard .hud-metric').first
     assert 'inset' in card.evaluate('e=>getComputedStyle(e).boxShadow')
     assert 'gradient' in page.locator('.nav-link[aria-current=page]').first.evaluate('e=>getComputedStyle(e).backgroundImage')
    if skin in ['clean','legacy','clay-3d','lavender-3d']:page.screenshot(path=str(out/('dashboard-'+skin+'.png')))
   # Stress custom black/white seeds on both modes, including custom surface.
   for mode,extreme in [('light','#ffffff'),('dark','#000000')]:
    save_pref(page,'clean' if mode=='light' else 'prism',mode,{'accent':'custom','customAccent':extreme,'metricColors':{'balance':extreme},'surfaceColors':{'workspace':{'start':extreme,'end':extreme,'gradient':False,'opacity':100,'angle':90}},'cardColor':extreme})
    assert page.locator('.hud-dashboard .hud-art').first.evaluate(TEST_CONTRAST)['ratio']>=4.5
    print('PASS custom extreme',mode,file=sys.__stdout__,flush=True)
   # Create a dedicated sample account ONLY in this temporary test database
   # to exercise the wallet and ensure actual values remain unchanged.
   account=page.evaluate("""async()=>{const r=await fetch('/api/accounts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Theme test fixture',broker:'',account_type:'Demo',starting_balance:12345,currency:'USD'})});if(!r.ok)throw new Error(await r.text());return await r.json()}""")
   assert account['starting_balance']==12345
   page.reload()
   page.locator('.hud-dashboard .hud-stage').first.wait_for()
   page.get_by_text('$12,345.00',exact=True).first.wait_for()
   print('PASS real stored test account value retained by instrument',file=sys.__stdout__,flush=True)
   # Persist two closed trades in the isolated fixture only. Their actual,
   # recorded data must power the chart, rather than the decorative effect.
   trades=page.evaluate("""async id=>{let out=[];for(const [direction,pnl,exit,day] of [['BUY',100,2010,20],['SELL',-40,2004,21]]){const r=await fetch('/api/trades',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({account_id:id,symbol:'XAUUSD',direction,entry_price:2000,exit_price:exit,lot_size:.1,entry_time:`2026-12-${day}T10:00:00Z`,exit_time:`2026-12-${day}T11:00:00Z`,gross_pl:pnl})});if(!r.ok)throw new Error(await r.text());out.push(await r.json())}return out}""",account['id'])
   assert [t['net_pl'] for t in trades]==[100,-40]
   page.reload()
   page.locator('.kinetic-chart-plot').first.wait_for()
   for kind,animation in [('plot','kinetic-scan'),('donut','kinetic-rotate')]:
    chart=page.locator('.kinetic-chart-'+kind).first
    chart.scroll_into_view_if_needed()
    effect=chart.locator('.kinetic-chart-effect')
    page.wait_for_timeout(150)
    assert effect.evaluate("(e)=>getComputedStyle(e,'::before').animationName")==animation
    assert chart.locator('.recharts-surface').count()>0
    first=effect.evaluate("(e)=>getComputedStyle(e,'::before').transform")
    page.wait_for_timeout(450)
    assert first!=effect.evaluate("(e)=>getComputedStyle(e,'::before').transform"),kind
   assert page.locator('.kinetic-chart-donut').first.get_by_text('50%',exact=True).count()==1
   page.screenshot(path=str(out/'dashboard-charts.png'))
   print('PASS recorded-trade chart data and continuous plot/donut effects',file=sys.__stdout__,flush=True)
   if "--charts-only" in sys.argv:
    assert not errors,errors
    browser.close();os._exit(0)
   save_pref(page,'lavender-3d','light')
   # Command Center and other shared pages.
   page.evaluate("location.hash='/command'")
   page.locator('.cc-metric .hud-stage').first.wait_for()
   assert page.locator('.cc-metric .hud-stage').count()>=4
   page.locator('.cc-metric').first.scroll_into_view_if_needed()
   page.screenshot(path=str(out/'command-dark.png'))
   for route in ['analytics','risk','psychology','wallet','journal','reports']:
    page.evaluate("route=>location.hash='/'+route",route)
    page.locator('.hud-metric .hud-stage').first.wait_for()
    assert page.locator('.hud-metric .hud-art').first.evaluate(TEST_CONTRAST)['ratio']>=4.5,route
    panel=page.locator('.hud-metric').first
    assert 'inset' in panel.evaluate('e=>getComputedStyle(e).boxShadow'),route
    if route in ['psychology','risk','analytics']:page.screenshot(path=str(out/('sculpted-'+route+'.png')))
    print('PASS sculpted shared page',route,file=sys.__stdout__,flush=True)
   page.evaluate("location.hash='/analytics'")
   page.locator('.bias-panel').wait_for()
   assert page.locator('.bias-animal').count()==2
   page.evaluate("location.hash='/'")
   page.locator('.hud-dashboard .hud-stage').first.wait_for()
   # Check fallback in reduced-motion and explicit subtler modes.
   page.evaluate("document.documentElement.dataset.kineticMode='subtle'")
   assert page.locator('.hud-art').first.evaluate("(e)=>getComputedStyle(e).display")=='none'
   page.evaluate("document.documentElement.dataset.kineticMode='cinematic';document.documentElement.dataset.premiumMotion='false'")
   assert page.locator('.hud-art').first.evaluate("(e)=>getComputedStyle(e).display")=='none'
   page.evaluate("document.documentElement.dataset.premiumMotion='true'")
   page.emulate_media(reduced_motion='reduce')
   assert page.locator('.hud-art').first.evaluate("(e)=>getComputedStyle(e).display")=='none'
   page.emulate_media(reduced_motion='no-preference')
   save_pref(page,'clay-3d','light')
   page.set_viewport_size({'width':390,'height':844})
   page.locator('.hud-dashboard .hud-stage').first.scroll_into_view_if_needed()
   assert page.locator('.hud-dashboard .hud-stage').first.evaluate("(e)=>e.scrollWidth<=e.clientWidth+2")
   assert page.locator('.hud-dashboard-grid').first.evaluate("(e)=>e.scrollWidth<=e.clientWidth+2")
   page.screenshot(path=str(out/'dashboard-mobile.png'))
   assert not errors,errors
   print('PASS all 14 themes + custom extremes, full card layout, motion modes, representative shared pages, mobile fit and no uncaught JS errors',file=sys.__stdout__,flush=True)
   browser.close()
  os._exit(0)
except BaseException:
 traceback.print_exc(file=sys.__stderr__);sys.__stderr__.flush();os._exit(1)
