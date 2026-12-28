"""Real socket/regression checks using a Windows payload with Linux test dependencies.
Run: python tests/test_chart_upgrade.py <extracted version payload> <7.0.7 payload>
Does not access the user's database, trading account, or any real market data.
"""
from pathlib import Path
import tempfile,sys,os,sqlite3,shutil,json,threading,time,re
import urllib.request,urllib.error,http.cookiejar

payload=Path(sys.argv[1]).resolve()
previous=Path(sys.argv[2]).resolve()
sys.path.insert(0,str(payload/'app/backend'))
import upgrade_check
with tempfile.TemporaryDirectory() as work:
    root=Path(work)/'install'
    (root/'versions').mkdir(parents=True)
    (root/'versions/7.0.8').symlink_to(payload)
    old=root/'versions/7.0.7';old.mkdir()
    old_exe=previous/'FXJournal.exe'
    shutil.copyfile(old_exe,old/'FXJournal.exe')
    shutil.copyfile(old_exe,root/'FXJournal.exe')
    data=Path(work)/'data';data.mkdir()
    db=data/'sivaaho.db'
    with sqlite3.connect(db) as con:
        con.execute('create table sample(value text)')
        con.execute("insert into sample values ('existing record')")
    before=db.read_bytes()
    (data/'settings.json').write_text('{"preserved":true}')
    n,backup,changed=upgrade_check.upgrade(root,data)
    assert n>3000 and changed==['7.0.7'] and db.read_bytes()==before
    assert (data/'settings.json').read_text()=='{"preserved":true}'
    assert (old/'FXJournal.exe').read_bytes()==(payload/'FXJournal-forward.exe').read_bytes()
    assert (old/'FXJournal.pre-7.0.8.exe').read_bytes()==old_exe.read_bytes()
    assert (root/'FXJournal.exe').read_bytes()==(payload/'FXJournal-root.exe').read_bytes()
    with sqlite3.connect(backup) as con: assert con.execute('select value from sample').fetchone()==('existing record',)
    print('PASS extracted installer verification:',n,'manifest files; database and settings preserved; backup and legacy launcher redirect.')

with tempfile.TemporaryDirectory() as temp:
    os.environ.update(APPDATA=temp,LOCALAPPDATA=temp)
    import website
    website.check_build()
    pages=[]
    website.open_page=lambda port,key:pages.append(f'http://127.0.1.1:{port}/launch/{key}')
    thread=threading.Thread(target=website.run,daemon=True);thread.start()
    try:
        for _ in range(100):
            if pages: break
            time.sleep(.15)
        assert pages,'Launcher did not start'
        origin=pages[0].split('/launch')[0]
        jar=http.cookiejar.CookieJar()
        anonymous=urllib.request.build_opener(urllib.request.ProxyHandler({}))
        client=urllib.request.build_opener(urllib.request.ProxyHandler({}),urllib.request.HTTPCookieProcessor(jar))
        def read(opener,url,headers=None):
            with opener.open(urllib.request.Request(url,headers=headers or {}),timeout=8) as response:
                return response.headers,response.read()
        def denied(opener,url,headers=None,code=403):
            try:
                read(opener,url,headers)
            except urllib.error.HTTPError as exc:
                assert exc.code==code,(url,exc.code)
            else:
                raise AssertionError('Unexpected successful request '+url)
        headers,raw=read(client,pages[0])
        assert headers['X-FX-Build']=='7.0.8'
        html=raw.decode()
        assert 'https://open.spotify.com' in html and 'https://www.forexfactory.com' in html and 'frame-src http://127.0.0.1:*' in html and 'frame-src http://localhost:*' not in html
        for route in re.findall(r'(?:src|href)="(/assets/[^"]+)"',html):
            headers,raw=read(client,origin+route)
            assert headers['X-FX-Build']=='7.0.8'
            if route.endswith('.js'):
                assert b'fxj-chart-shell-ready' in raw and b'/chart-origin' in raw and b'http://localhost:' not in raw
                for label in [b'Risk Management Dashboard',b'Your Personal Trading Coach',b'Emotional State Trend',b'Forex Factory',b'Connect broker / prop firm account',b'Wallet & Financial Overview',b'Trade Review Studio',b'Trading Performance Calendar',b'Trading Performance Analytics',b'Trading Reports Studio',b'Funded Account Management',b'Trading Journal',b'Market Setup Engine',b'Spotify listening panel',b'Premium graph & icon motion',b'Directional Bias',b'Cinematic HUD',b'hud-stage',b'Account performance']: assert label in raw,label
        assert isinstance(json.loads(read(client,origin+'/api/professional/accounts')[1]),list)
        assert json.loads(read(client,origin+'/api/funded/providers/accounts')[1])=={'items':[]}
        denied(anonymous,origin+'/api/professional/accounts')
        denied(anonymous,origin+'/api/market/scan?account_id=999999&symbol=XAUUSD')
        denied(client,origin+'/api/market/scan?account_id=999999&symbol=XAUUSD',code=404)
        denied(anonymous,origin+'/chart-origin')
        headers,raw=read(client,origin+'/chart-origin')
        chart=json.loads(raw)['origin']
        assert re.fullmatch(r'http://127\.0\.0\.1:\d+',chart) and chart!=origin
        assert headers['Cache-Control']=='no-store'
        headers,raw=read(anonymous,chart+'/terminal-chart.html?theme=light')
        assert headers['Content-Security-Policy']=='frame-ancestors '+origin
        assert b'terminal-chart.js' in raw and b'TradingView' in raw
        assert 'Set-Cookie' not in headers
        headers,raw=read(anonymous,chart+'/terminal-chart.js')
        assert b'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js' in raw
        assert b'fxj-chart-shell-ready' in raw
        # Local chart address must not proxy the journal, even if a caller forges Host and Cookie.
        denied(client,chart+'/api/professional/accounts',code=404)
        denied(client,chart+'/chart-origin',{'Host':origin[7:],'Cookie':'fxjournal_web='+next(c.value for c in jar if c.name=='fxjournal_web')},404)
        denied(client,origin+'/api/professional/accounts',{'Origin':chart,'Sec-Fetch-Site':'cross-site'})
        denied(client,origin+'/api/professional/accounts',{'Sec-Fetch-Site':'cross-site'})
        denied(client,origin+'/terminal-chart.js',{'Host':chart[7:]})
        print('PASS real socket startup; chart endpoint, HTML/JS, CSP and official widget URL; private origin isolation.',file=sys.__stdout__,flush=True)
        # Verify the existing phone gateway uses the journal's actual host, not the chart listener.
        import pair
        gateway=pair.Gateway(int(origin.rsplit(':',1)[1]),next(c.value for c in jar if c.name=='fxjournal_web'),host='127.0.1.1')
        status,mime,body=gateway.handle({'path':'/api/professional/accounts','method':'GET','device':'a'*32},b'')
        assert status==200 and isinstance(json.loads(body),list)
        status,_,_=gateway.handle({'path':'/api/professional/ai/market-explain','method':'POST','device':'a'*32},b'{}')
        assert status==403
        print('PASS phone gateway reaches authenticated journal API over actual journal address.',file=sys.__stdout__,flush=True)
    finally:
        website.stop.touch()
        thread.join(10)
        sys.stdout=sys.__stdout__;sys.stderr=sys.__stderr__
        assert not thread.is_alive(),'Launcher did not shut down'
        print('PASS graceful shutdown.')
        print('Launcher log tail:',(Path(temp)/'FXJournalWeb/startup.log').read_text()[-1000:])
