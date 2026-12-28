"""Exercise the actual journal at phone sizes, with isolated, explicitly synthetic test records."""
import os,sys,tempfile,threading,time,traceback
from pathlib import Path
from playwright.sync_api import sync_playwright
payload=Path(sys.argv[1]).resolve();out=Path(sys.argv[3]).resolve()
sys.path.insert(0,str(payload/'app/backend'))
ROUTES=['','command','wallet','accounts','journal','add-trade','review','terminal','strategies','calendar','news','analytics','psychology','ai','reports','risk','funded','mt5','tradelocker','matchtrader','achievements','settings','appearance','backup']
# Look for actual elements protruding past the workspace (excluding data-table scroll areas, charts, deliberate popups).
MEASURE="""()=>{const m=document.querySelector('.app-main'), nav=document.querySelector('.mobile-nav'),top=document.querySelector('.app-topbar');const a=m.getBoundingClientRect(),n=nav.getBoundingClientRect(),t=top.getBoundingClientRect(),bad=[];for(const e of m.querySelectorAll('section,article,header,.ref-panel,.glass,.ref-metric,.category-hero,.workspace-card,.pro-card,input,select,button')){if(!e.getClientRects().length||e.closest('.category-table-scroll,.overflow-x-auto,.recharts-wrapper,.live-chart-full,dialog,.glass-pop,.range-switch'))continue; const r=e.getBoundingClientRect();if(r.width>0&&(r.right>a.right+2||r.left<a.left-2))bad.push([e.tagName,e.className.toString().slice(0,100),Math.round(r.left),Math.round(r.right)]);}return {w:innerWidth,mainWidth:m.clientWidth,mainScroll:m.scrollWidth,mainBottom:a.bottom,navTop:n.top,toolbarWidth:top.clientWidth,toolbarScroll:top.scrollWidth,toolbarRight:t.right,bad:bad.slice(0,12)}}"""
try:
 with tempfile.TemporaryDirectory() as tmp:
  os.environ.update(APPDATA=tmp,LOCALAPPDATA=tmp)
  import website
  urls=[];website.open_page=lambda port,key:urls.append(f'http://127.0.1.1:{port}/launch/{key}')
  threading.Thread(target=website.run,daemon=True).start()
  for _ in range(100):
   if urls:break
   time.sleep(.15)
  assert urls
  with sync_playwright() as p:
   browser=p.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
   page=browser.new_page(viewport={'width':360,'height':800},has_touch=True,is_mobile=True)
   page.set_default_timeout(15000); errors=[]; issues=[]
   # Optional paired frontend check in a regular browser; no native Android bridge.
   if len(sys.argv)>4:
    paired=Path(sys.argv[4]).resolve()
    js=next((paired/'assets').glob('*.js'));css=next((paired/'assets').glob('*.css'))
    page.route('**/assets/index-*.js',lambda route:route.fulfill(path=js,content_type='application/javascript'))
    page.route('**/assets/index-*.css',lambda route:route.fulfill(path=css,content_type='text/css'))
   page.on('pageerror',lambda e:errors.append(str(e)))
   page.goto(urls[0]);page.locator('.mobile-nav').wait_for()
   account=page.evaluate("""async()=>{const r=await fetch('/api/accounts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Mobile layout test',broker:'',account_type:'Demo',starting_balance:12345,currency:'USD'})});if(!r.ok)throw new Error(await r.text());return await r.json()}""")
   trades=page.evaluate("""async id=>{let out=[];for(const [pnl,day] of [[30.51,28],[-83.72,27],[12345678.9,26]]){const r=await fetch('/api/trades',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({account_id:id,symbol:'XAUUSD',direction:'BUY',entry_price:2000,exit_price:2010,lot_size:.1,entry_time:`2026-12-${day}T10:00:00Z`,exit_time:`2026-12-${day}T11:00:00Z`,gross_pl:pnl})});if(!r.ok)throw new Error(await r.text());out.push(await r.json())}return out}""",account['id'])
   assert trades[0]['net_pl']==30.51
   for width,scale,skin in [(360,100,'lavender-3d'),(320,140,'clay-3d'),(390,100,'clean'),(430,100,'classic')]:
    page.set_viewport_size({'width':width,'height':800})
    mode='dark' if skin=='classic' else 'light'
    page.evaluate("""([skin,mode,scale])=>{let p=JSON.parse(localStorage.getItem('sivaaho.appearance')||'{}');Object.assign(p,{studioRelease:2,clayRelease:1,skin,theme:mode,fontSize:scale,accent:'violet',premiumMotion:true,kineticMode:'cinematic',welcome:false});localStorage.setItem('sivaaho.appearance',JSON.stringify(p))}""",[skin,mode,scale])
    page.reload();page.locator('.dashboard-calendar').wait_for()
    day=page.get_by_role('button',name='2026-12-28: +$30.51 from 1 trade',exact=True)
    day.scroll_into_view_if_needed();day.click()
    assert '+$30.51' in page.locator('.calendar-phone-detail').inner_text()
    for e in page.locator('.dashboard-calendar-grid .calendar-reading').all():
     assert e.evaluate('e=>e.scrollWidth<=e.clientWidth+1'),e.inner_text()
    print('PASS calendar exact tap, no clipped readings',width,scale,skin,flush=True,file=sys.__stdout__)
    page.locator('.dashboard-calendar').scroll_into_view_if_needed()
    if width==360:page.screenshot(path=str(out/'mobile-dashboard-calendar.png'))
    if width==360:
     page.get_by_role('button',name='Open journal search').click()
     page.get_by_role('textbox',name='Search',exact=True).fill('risk')
     assert page.get_by_role('option').count()>0
     page.get_by_role('button',name='Close search').click()
     page.get_by_role('button',name='Notifications',exact=False).click()
     assert page.locator('.notification-pop').evaluate('e=>e.getBoundingClientRect().left>=0 && e.getBoundingClientRect().right<=innerWidth+1')
     page.get_by_role('button',name='Notifications',exact=False).click()
     print('PASS phone search and notification popover',flush=True,file=sys.__stdout__)
    for route in (ROUTES if width in [360,320] else ['','calendar','ai','risk','journal']):
     page.evaluate("r=>location.hash='/'+r",route)
     page.wait_for_timeout(350)
     info=page.evaluate(MEASURE)
     if info['bad'] or info['mainScroll']>info['mainWidth']+3 or info['mainBottom']>info['navTop']+2 or info['toolbarScroll']>info['toolbarWidth']+2:
      issues.append((width,scale,route,info)); print('LAYOUT',width,scale,route or 'dashboard',info,flush=True,file=sys.__stdout__)
     else: print('PASS',width,scale,route or 'dashboard',flush=True,file=sys.__stdout__)
     if route=='calendar':
      c=page.locator('.category-calendar')
      if c.count():
       for e in c.locator('.calendar-reading').all():
        assert e.evaluate('e=>e.scrollWidth<=e.clientWidth+1'),e.inner_text()
     if width==360 and route in ['ai','risk','journal','calendar']:
      page.screenshot(path=str(out/('mobile-'+route+'.png')))
    page.evaluate("location.hash='/'");page.locator('.dashboard-calendar').wait_for()
   assert not errors,errors
   assert not issues,issues
   browser.close()
  os._exit(0)
except BaseException:
 traceback.print_exc(file=sys.__stderr__);sys.__stderr__.flush();os._exit(1)
