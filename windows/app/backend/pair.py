"""One authorised journal client per pairing session. Keep the journal login separate."""
import http.client, http.cookies,ipaddress,socketserver,socket,threading,base64,struct,hmac,json,os,re
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
NETS=[ipaddress.ip_network(v) for v in ('10.0.0.0/8','172.16.0.0/12','192.168.0.0/16')]
def private(host):return any(ipaddress.ip_address(host) in net for net in NETS)
def receive(s,n):
    buf=bytearray()
    while len(buf)<n:
        part=s.recv(n-len(buf))
        if not part:raise EOFError()
        buf.extend(part)
    return bytes(buf)
class Gateway:
    def __init__(self,port,session,host="127.0.0.1"):
        self.host=host
        self.port=port
        self.session=session
        self.key=base64.b32encode(os.urandom(15))
        self.lock=threading.Lock()
        self.auth=''
        self.device=None
    def handle(self,req,body):
        path=req['path']
        route=path.split('?')[0]
        method=req['method']
        device=req['device']
        if not re.fullmatch('[a-f0-9]{32}',device):raise ValueError()
        with self.lock:
            if getattr(self,"revoked",False):raise PermissionError()
            if self.device is None:
                if hasattr(self,"remember"):self.remember(self.key,device)
                self.device=device
            if self.device!=device:return 403,'application/json',b'{"detail":"Another phone is paired. Restart the paired desktop."}'
        if path=='/api/pair-check' and method=='GET':return 200,'application/json',b'{"connected":true}'
        if route.startswith(("/api/market/claude/","/api/professional/ai/")):return 403,"application/json",b'{"detail":"Claude access is restricted to the local Windows journal."}'
        if route=="/api/funded/providers/link" and method!="GET":return 403,"application/json",b'{"detail":"Link broker accounts on Windows."}'
        if route.startswith("/api/matchtrader/") and method!="GET":return 403,"application/json",b'{"detail":"Manage desktop Match-Trader credentials on Windows."}'
        if route.startswith(("/api/mt5/cloud","/api/sync/")) and not (method=='GET' and re.fullmatch(r'/api/mt5/cloud/(status|accounts/[0-9]+/state)',route)):return 403,'application/json',b'{"detail":"Manage cloud access on Windows."}'
        if (not re.fullmatch('/api/[a-zA-Z0-9_./_-]+',route) or '..' in route or '//' in route or
            method not in ('GET','POST','PUT','DELETE','PATCH') or
            (route.startswith('/api/auth/') and route not in ('/api/auth/state','/api/auth/login','/api/auth/logout')) or
            (route.startswith('/api/phone/') and route!='/api/phone/session') or
            route.endswith('/restore')):
            return 403,'application/json',b'{"detail":"Use Windows for this operation."}'
        headers={'Cookie':'fxjournal_web='+self.session+'; sivaaho_session='+self.auth}
        if req.get('type'):headers['Content-Type']=req['type']
        conn=http.client.HTTPConnection(self.host,self.port,timeout=115)
        try:
            conn.request(method,path,body if body else None,headers)
            r=conn.getresponse()
            if route in ('/api/auth/login','/api/auth/logout'):
                jar=http.cookies.SimpleCookie(r.getheader('Set-Cookie',''))
                if 'sivaaho_session' in jar:self.auth=jar['sivaaho_session'].value
            data=r.read(16000001)
            if len(data)>16000000:return 413,'text/plain',b'Use the PC for files over 16 MB'
            return r.status,r.getheader('Content-Type','application/octet-stream'),data
        finally:conn.close()
class Handler(socketserver.BaseRequestHandler):
    def handle(self):
        s=self.request; s.settimeout(18)
        app=self.server.gateway
        challenge=os.urandom(32);s.sendall(challenge)
        session=challenge+receive(s,32)
        def key(label):return hmac.digest(app.key,label+session,'sha256')
        if not hmac.compare_digest(receive(s,32),key(b'FX5-auth')):return
        size=struct.unpack('>I',receive(s,4))[0]
        if not 28<size<16050000:return
        iv=receive(s,12)
        packet=AESGCM(key(b'FX5-request')).decrypt(iv,receive(s,size-12),session)
        meta,body=packet.split(b'\n',1)
        try:status,mime,data=app.handle(json.loads(meta),body)
        except Exception:status,mime,data=502,'application/json',b'{"detail":"Desktop unavailable. Check the PC journal."}'
        iv=os.urandom(12)
        reply=(str(status)+'\n'+mime+'\n').encode()+data
        packet=iv+AESGCM(key(b'FX5-response')).encrypt(iv,reply,session)
        s.sendall(struct.pack('>I',len(packet))+packet)
        self.success=status==200 and app.device is not None if not getattr(self.server,"verified",False) else True
        if self.success:self.server.verified=True
class Server(socketserver.ThreadingTCPServer):
    daemon_threads=True
    request_queue_size=32
    def verify_request(self,request,address):return private(address[0])
    def handle_error(self,*args):pass
import ctypes
from pathlib import Path
class Blob(ctypes.Structure):
    _fields_=[("size",ctypes.c_uint32),("data",ctypes.c_void_p)]
def protect(raw,decode=False):
    buf=ctypes.create_string_buffer(raw)
    src=Blob(len(raw),ctypes.addressof(buf));dst=Blob()
    f=ctypes.windll.crypt32.CryptUnprotectData if decode else ctypes.windll.crypt32.CryptProtectData
    if not f(ctypes.byref(src),None,None,None,None,1,ctypes.byref(dst)):raise OSError('Windows data protection is unavailable')
    try:return ctypes.string_at(dst.data,dst.size)
    finally:ctypes.windll.kernel32.LocalFree(ctypes.c_void_p(dst.data))
class Link:
    def __init__(self,port,session,state,host="127.0.0.1"):
        self.path=state/'trusted-phone.bin'
        self.host=host;self.port=port;self.session=session;self.servers={};self.app=None
        self.guard=threading.RLock()
    def remember(self,key,device):
        temp=self.path.with_suffix('.tmp')
        temp.write_bytes(protect(key+b':'+device.encode()))
        temp.replace(self.path)
    def start(self,manual=False):
        with self.guard:
            if not self.app:
                app=Gateway(self.port,self.session,self.host)
                if self.path.exists():
                    try:
                        key,dev=protect(self.path.read_bytes(),True).split(b':')
                        if not re.fullmatch(b'[A-Z2-7]{24}',key) or not re.fullmatch(b'[a-f0-9]{32}',dev):raise ValueError()
                        app.key=key;app.device=dev.decode()
                    except Exception:
                        if not manual:return
                        self.path.unlink(missing_ok=True)
                elif not manual:return
                app.remember=self.remember
                self.app=app
            ips={x[4][0] for x in socket.getaddrinfo(socket.gethostname(),None,socket.AF_INET) if private(x[4][0])}
            for ip in list(self.servers):
                if ip not in ips:
                    server=self.servers.pop(ip);server.shutdown();server.server_close()
            for ip in sorted(ips):
                if ip in self.servers:continue
                try:srv=Server((ip,38742),Handler)
                except OSError:continue
                srv.gateway=self.app
                self.servers[ip]=srv
                threading.Thread(target=srv.serve_forever,daemon=True).start()
    def revoke(self):
        with self.guard:
            if self.app:
                with self.app.lock:
                    self.app.revoked=True;self.app.auth=''
                    self.path.unlink(missing_ok=True)
            for srv in self.servers.values():srv.shutdown();srv.server_close()
            self.servers.clear();self.app=None
    def dialog(self):
        self.start(True)
        with self.guard:
            code=self.app.key.decode()
            address='  or  '.join(self.servers) or 'No private Wi-Fi. Check your network.'
            status='Your phone is remembered.' if self.app.device else 'Enter these details on Android once.'
        prompt=(status+'\n\nPC address     '+address+'\nPairing code     '+' '.join(code[i:i+4] for i in range(0,24,4))+
          '\n\nUse trusted private Wi-Fi. The phone can edit your journal and keep offline copies. Keep this code private.\n\nKeep phone sharing enabled?\nYes = remember this phone and reconnect when the app runs.\nNo = stop sharing and revoke the code. Saved phone copies remain.')
        if ctypes.windll.user32.MessageBoxW(None,prompt,'FX Journal | Phone access',0x10044)==7:self.revoke()

# Outbound desktop connection. No incoming Windows port required.
class Outbound:
    def __init__(self,link,state):
        self.link=link
        self.file=state/'outbound55.bin'
        self.guard=threading.RLock()
        self.client=None
        self.message='Enter the address and code shown by Android.'
        self.current=None
        self.saved=None
        try:
            self.saved=json.loads(protect(self.file.read_bytes(),True))
            self.connect(self.saved[0],'')
        except Exception:pass
    def status(self):
        with self.guard:
            return dict(saved=bool(self.saved),host=self.saved[0] if self.saved else '',message=self.message,online=self.message=='Connected')
    def drop(self):
        self.current=None
        if self.client:
            try:self.client.shutdown(socket.SHUT_RDWR)
            except OSError:pass
            self.client.close()
            self.client=None
    def forget(self):
        with self.guard:
            self.drop()
            self.file.unlink(missing_ok=True)
            self.saved=None
            self.message='Disconnected. The journal stays on this computer.'
    def connect(self,host,code):
        with self.guard:
            if not isinstance(host,str) or not isinstance(code,str):raise ValueError()
            if not isinstance(ipaddress.ip_address(host),ipaddress.IPv4Address) or not private(host):raise ValueError()
            if not code and self.saved:code=self.saved[1]
            if not re.fullmatch('[A-Z2-7]{24}',code):raise ValueError()
            self.drop()
            app=Gateway(self.link.port,self.link.session,self.link.host)
            app.key=code.encode()
            if self.saved and self.saved[1]==code:app.device=self.saved[2]
            self.current=app
            self.message='Connecting…'
            threading.Thread(target=self.run,args=(host,code,app),daemon=True).start()
    def run(self,host,code,app):
        import types,time
        while self.current is app:
            reached=False
            try:
                with socket.create_connection((host,38743),timeout=5) as s:
                    reached=True
                    s.setsockopt(socket.IPPROTO_TCP,socket.TCP_NODELAY,1)
                    with self.guard:
                        if self.current is not app:return
                        self.client=s
                    server=types.SimpleNamespace(gateway=app)
                    while self.current is app:
                        s.settimeout(75 if app.device else 10)
                        if receive(s,1)!=b'J':raise ConnectionError()
                        h=Handler(s,(host,38743),server)
                        if not getattr(h,'success',False):raise ConnectionError()
                        with self.guard:
                            if self.current is not app:return
                            if self.saved!=[host,code,app.device]:
                                temp=self.file.with_suffix('.tmp')
                                temp.write_bytes(protect(json.dumps([host,code,app.device]).encode()))
                                temp.replace(self.file)
                                self.saved=[host,code,app.device]
                                self.link.revoke()
                            self.message='Connected'
            except Exception:
                with self.guard:
                    if self.current is not app:return
                    self.message=('Phone replied. Check the code and keep the phone app open.' if reached else 'Waiting for Android. Check the phone address and Wi-Fi.')
                    if not self.saved or self.saved[1]!=code:
                        self.current=None
                        return
                time.sleep(4)
