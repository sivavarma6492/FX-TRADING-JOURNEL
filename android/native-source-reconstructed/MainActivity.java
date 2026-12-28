package com.sivaaho.fxjournal.mobile;
import android.app.*;
import org.json.*;
import android.os.*;
import android.content.*;
import android.net.Uri;
import android.view.*;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.nio.charset.StandardCharsets;
public class MainActivity extends Activity {
 private WebView view;
 private ValueCallback<Uri[]> pick;
 private String export; private byte[] binary;
 static final String BASE="https://appassets.androidplatform.net/";
 void note(String s){Toast.makeText(this,s,Toast.LENGTH_LONG).show();}
 private final java.util.concurrent.ExecutorService worker=java.util.concurrent.Executors.newSingleThreadExecutor();
 private SharedPreferences vault(){return getSharedPreferences("cloud",MODE_PRIVATE);}
 private javax.crypto.SecretKey key() throws Exception{
  java.security.KeyStore ks=java.security.KeyStore.getInstance("AndroidKeyStore");ks.load(null);
  if(ks.containsAlias("journalCloud"))return (javax.crypto.SecretKey)ks.getKey("journalCloud",null);
  javax.crypto.KeyGenerator g=javax.crypto.KeyGenerator.getInstance("AES","AndroidKeyStore");
  g.init(new android.security.keystore.KeyGenParameterSpec.Builder("journalCloud",3).setBlockModes("GCM").setEncryptionPaddings("NoPadding").build());
  return g.generateKey();
 }
 private final java.util.concurrent.ExecutorService matchWorker=java.util.concurrent.Executors.newSingleThreadExecutor();
 private SharedPreferences matchMode(){return getSharedPreferences("matchMode56",MODE_PRIVATE);}
 private void openMatch(){matchMode().edit().putBoolean("open",true).apply();view.loadUrl(BASE+"match.html");}
 private void exitMatch(){matchMode().edit().putBoolean("open",false).apply();view.loadUrl(BASE+"pair.html");}
 private SharedPreferences linkVault(){return getSharedPreferences("desktop52",MODE_PRIVATE);}
 private void rememberDesktop(JSONObject config)throws Exception{
  javax.crypto.Cipher c=javax.crypto.Cipher.getInstance("AES/GCM/NoPadding");c.init(1,key());
  byte[] data=c.doFinal(config.toString().getBytes(StandardCharsets.UTF_8));
  if(!linkVault().edit().putString("iv",android.util.Base64.encodeToString(c.getIV(),2)).putString("data",android.util.Base64.encodeToString(data,2)).commit())throw new IOException();
 }
 private JSONObject recallDesktop()throws Exception{
  javax.crypto.Cipher c=javax.crypto.Cipher.getInstance("AES/GCM/NoPadding");
  c.init(2,key(),new javax.crypto.spec.GCMParameterSpec(128,android.util.Base64.decode(linkVault().getString("iv",""),2)));
  return new JSONObject(new String(c.doFinal(android.util.Base64.decode(linkVault().getString("data",""),2)),StandardCharsets.UTF_8));
 }
 private void keep(JSONObject config)throws Exception{
  javax.crypto.Cipher c=javax.crypto.Cipher.getInstance("AES/GCM/NoPadding");c.init(1,key());
  byte[] data=c.doFinal(config.toString().getBytes(StandardCharsets.UTF_8));
  if(!vault().edit().putString("iv",android.util.Base64.encodeToString(c.getIV(),2)).putString("data",android.util.Base64.encodeToString(data,2)).commit())throw new IOException();
 }
 private JSONObject load()throws Exception{
  javax.crypto.Cipher c=javax.crypto.Cipher.getInstance("AES/GCM/NoPadding");
  c.init(2,key(),new javax.crypto.spec.GCMParameterSpec(128,android.util.Base64.decode(vault().getString("iv",""),2)));
  return new JSONObject(new String(c.doFinal(android.util.Base64.decode(vault().getString("data",""),2)),StandardCharsets.UTF_8));
 }
 private String get(String root,String path,String token)throws Exception{
  javax.net.ssl.HttpsURLConnection h=(javax.net.ssl.HttpsURLConnection)new java.net.URL(root+path).openConnection();
  try{
   h.setInstanceFollowRedirects(false);h.setConnectTimeout(12000);h.setReadTimeout(20000);h.setUseCaches(false);
   h.setRequestMethod("GET");h.setRequestProperty("auth-token",token);h.setRequestProperty("Accept","application/json");
   int code=h.getResponseCode();
   if(code!=200)throw new IllegalArgumentException(code==401||code==403?"Access denied. Check the token and read permissions.":code==429?"MetaApi rate limit. Wait before reconnecting.":"MetaApi HTTP "+code+". Check region, account ID and deployment status.");
   try(InputStream in=h.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
    byte[] buf=new byte[8192];int n;
    while((n=in.read(buf))!=-1){if(out.size()+n>4000000)throw new IOException();out.write(buf,0,n);}
    return out.toString("UTF-8");
   }
  }finally{h.disconnect();}
 }
 private volatile int epoch;
 private synchronized void storeIfActive(int ticket,JSONObject config)throws Exception{if(ticket==epoch)keep(config);}
 private synchronized void erase(){epoch++;vault().edit().clear().commit();}
 private void poll(String input,int ticket){
  JSONObject result=new JSONObject();
  try{
   JSONObject conf=input.isEmpty()?load():new JSONObject(input);
   if("pc".equals(conf.optString("mode"))){
    try{
     result=new JSONObject(PcLink.fetch(conf.getString("host"),conf.getString("code")));
    }catch(Exception failure){throw new IllegalArgumentException("Check PC address and code, Wi-Fi, bridge window and private firewall access.");}
    if(!result.has("error")){
     JSONObject a=result.getJSONObject("account");
     String identity=a.getString("server")+" #"+a.getString("login");
     if(!"USD".equals(a.getString("currency"))||(conf.has("identity")&&!identity.equals(conf.getString("identity"))))throw new IllegalArgumentException("Account changed. Reconnect to a USD account.");
     conf.put("identity",identity);
     result.put("pc",true);
     if(!input.isEmpty())storeIfActive(ticket,conf);
    }
   }else{
   String region=conf.getString("region"),id=conf.getString("id"),token=conf.getString("token");
   if(!region.matches("[a-z0-9-]{2,40}")||!id.matches("[A-Za-z0-9_-]{8,100}")||!token.matches("[!-~]{16,8192}"))throw new IllegalArgumentException("Check region, MetaApi account ID and API token.");
   String root="https://mt-client-api-v1."+region+".agiliumtrade.ai/users/current/accounts/"+id+"/";
   JSONObject a=new JSONObject(get(root,"account-information",token));
   if(!"mt5".equalsIgnoreCase(a.getString("platform"))||!"USD".equals(a.getString("currency")))throw new IllegalArgumentException("This version supports MT5 USD accounts only.");
   if(!a.optBoolean("investorMode",false))throw new IllegalArgumentException("Read-only access could not be verified. Use a G2 account with an investor password.");
   String identity=a.getString("server")+" #"+a.getString("login");
   if(conf.has("identity")&&!identity.equals(conf.getString("identity")))throw new IllegalArgumentException("Account changed. Disconnect and verify the account.");
   conf.put("identity",identity);
   JSONArray positions=new JSONArray(get(root,"positions",token)),deals=new JSONArray();
   long now=System.currentTimeMillis();
   java.text.SimpleDateFormat fmt=new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",java.util.Locale.US);fmt.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
   String hist="history-deals/time/"+fmt.format(new java.util.Date(now-30L*86400000))+"/"+fmt.format(new java.util.Date(now));
   for(int offset=0;offset<=3000;offset+=1000){
    if(ticket!=epoch)return;
    JSONArray part=new JSONArray(get(root,hist+"?offset="+offset+"&limit=1000",token));
    for(int j=0;j<part.length();j++)deals.put(part.getJSONObject(j));
    if(part.length()<1000)break;
    if(offset==3000)throw new IllegalArgumentException("30-day history exceeds 3,999 deals. Use desktop import.");
   }
   result.put("account",a).put("positions",positions).put("deals",deals);
   if(!input.isEmpty())storeIfActive(ticket,conf);
   }
  }catch(Exception e){
   result=new JSONObject();
   try{result.put("error",e instanceof IllegalArgumentException&&e.getClass()==IllegalArgumentException.class&&e.getMessage()!=null&&e.getMessage().matches("(Check PC |Check region|MetaApi |Read-only |This version |Account changed|Access denied|30-day ).*")?e.getMessage():"Sync failed. Check internet and deployment, or disconnect and reconnect.");}catch(Exception ignored){}
  }
  final String value=JSONObject.quote(result.toString());
  runOnUiThread(()->{if(ticket==epoch&&!isDestroyed())view.evaluateJavascript("window.cloudResult && window.cloudResult(JSON.parse("+value+"))",null);});
 }
 @Override protected void onDestroy(){stopReceive();epoch++;worker.shutdownNow();matchWorker.shutdownNow();super.onDestroy();}
 private final java.util.Map<String,byte[]> jobs=new java.util.concurrent.ConcurrentHashMap<>();
 private volatile String[] pc;
 private String device;
 private WebResourceResponse reply(int status,String mime,byte[] body){
  java.util.Map<String,String> hdr=new java.util.HashMap<>();hdr.put("Cache-Control","no-store");hdr.put("X-Content-Type-Options","nosniff");
  return new WebResourceResponse(mime,mime.startsWith("text/")||mime.contains("json")?"UTF-8":null,status,status<400?"OK":"Error",hdr,new ByteArrayInputStream(body));
 }
 private byte[] packet(String path,String method,String type,byte[] data)throws Exception{
  if(!path.startsWith("/api/")||data.length>16000000)throw new IOException();
  JSONObject o=new JSONObject().put("method",method).put("path",path).put("type",type).put("device",device);
  ByteArrayOutputStream stream=new ByteArrayOutputStream();stream.write((o.toString()+"\n").getBytes(StandardCharsets.UTF_8));stream.write(data);return stream.toByteArray();
 }
 private WebResourceResponse serve(String name){
  try{
   String[] pair=pc;
   byte[] req=name.startsWith("tx/")?jobs.remove(name.substring(3)):packet("/"+name,"GET","",new byte[0]);
   if(pair==null||req==null)throw new IOException();
   byte[] b=viaPC(pair,req);
   int i=0,j=0;while(b[i]!=10)i++;j=i+1;while(b[j]!=10)j++;
   int status=Integer.parseInt(new String(b,0,i,"UTF-8"));
   String type=new String(b,i+1,j-i-1,"UTF-8").split(";")[0];
   if(type.contains("html")||type.contains("javascript")||type.contains("svg"))type="application/octet-stream";
   return reply(status,type,java.util.Arrays.copyOfRange(b,j+1,b.length));
  }catch(Exception e){return reply(503,"application/json","{\"detail\":\"Desktop unavailable. Open the paired journal on Windows and reconnect.\"}".getBytes(StandardCharsets.UTF_8));}
 }
  private volatile java.net.ServerSocket listener;
 private volatile java.net.Socket channel;
 private volatile String invite;
 private final Object ioLock=new Object();
 private static boolean local(java.net.InetAddress a){return a instanceof java.net.Inet4Address&&a.isSiteLocalAddress();}
 private String addresses() throws Exception{
  java.util.ArrayList<String> all=new java.util.ArrayList<>();
  for(java.net.NetworkInterface n:java.util.Collections.list(java.net.NetworkInterface.getNetworkInterfaces())){
   if(!n.isUp()||n.isLoopback()||n.isPointToPoint())continue;
   for(java.net.InetAddress a:java.util.Collections.list(n.getInetAddresses())){
    if(local(a)&&!n.getName().startsWith("rmnet")&&!n.getName().startsWith("ccmni")){
     if(n.getName().startsWith("wlan"))all.add(0,a.getHostAddress());else all.add(a.getHostAddress());
    }
   }
  }
  return String.join(" / ",all);
 }
 private synchronized void stopReceive(){
  invite=null;
  try{if(listener!=null)listener.close();}catch(Exception ignored){}
  listener=null;
  try{if(channel!=null)channel.close();}catch(Exception ignored){}
  channel=null;
 }
 private synchronized String enableReceive(){
  try{
   if(pc!=null&&!"receive".equals(pc[0]))return "Use Forget PC first only if replacing a saved link.";
   String ip=addresses();
   if(ip.isEmpty())return "Join your home Wi-Fi and try again.";
   if(listener==null){
    if(pc==null){
     String alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
     java.security.SecureRandom rng=new java.security.SecureRandom();StringBuilder buf=new StringBuilder();
     for(int i=0;i<24;i++)buf.append(alphabet.charAt(rng.nextInt(32)));
     invite=buf.toString();
    }else invite=pc[1];
    java.net.ServerSocket srv=new java.net.ServerSocket();
    srv.setReuseAddress(true);
    srv.bind(new java.net.InetSocketAddress(38743),4);
    listener=srv;
    final String secret=invite;
    new Thread(()->acceptPC(srv,secret)).start();
   }
   return "Phone address\n"+ip+(pc==null?"\n\nPrivate code\n"+invite.replaceAll("(.{4})(?!$)","$1 "):"\nSaved PC · Reconnect on Windows if the address changed.");
  }catch(Exception e){return "Cannot start phone link. Reopen the app on home Wi-Fi.";}
 }
 private void acceptPC(java.net.ServerSocket srv,String secret){
  while(listener==srv){
   try{
    java.net.Socket s=srv.accept();
    try{
     if(!local(s.getInetAddress()))continue;
     s.setTcpNoDelay(true);
     byte[] check=packet("/api/pair-check","GET","",new byte[0]);
     if(!new String(PcLink.reverse(s,secret,check,6000),StandardCharsets.UTF_8).startsWith("200\n"))continue;
     synchronized(this){
      if(listener!=srv)return;
      boolean first=pc==null;
      if(first){
       byte[] raw=new byte[32];new java.security.SecureRandom().nextBytes(raw);
       String storage=android.util.Base64.encodeToString(raw,2);
       rememberDesktop(new JSONObject().put("address","receive").put("pair",secret).put("storage",storage));
       pc=new String[]{"receive",secret,storage};
      }
      if(channel!=null)channel.close();
      channel=s;
      if(first)runOnUiThread(()->view.loadUrl(BASE+"desktop/index.html"));
     }
     while(channel==s&&listener==srv){
      Thread.sleep(8000);
      synchronized(ioLock){if(channel==s)PcLink.reverse(s,secret,check,8000);}
     }
    }finally{if(channel==s)channel=null;s.close();}
   }catch(Exception ignored){if(listener!=srv)return;}
  }
 }
 private byte[] viaPC(String[] pair,byte[] req)throws Exception{
  if(!"receive".equals(pair[0]))return PcLink.request(pair[0],pair[1],req);
  synchronized(ioLock){
   java.net.Socket s=channel;
   if(s==null)throw new IOException();
   try{return PcLink.reverse(s,pair[1],req,120000);}
   catch(Exception e){s.close();throw e;}
  }
 }

 public class Files {
  @JavascriptInterface public void openMarketChart(String theme){runOnUiThread(()->{Intent intent=new Intent(MainActivity.this,MarketChartActivity.class);intent.putExtra("theme","light".equals(theme)?"light":"dark");startActivity(intent);});}
  @JavascriptInterface public void openMatch(){runOnUiThread(()->MainActivity.this.openMatch());}
  @JavascriptInterface public void matchExit(){runOnUiThread(()->exitMatch());}
  @JavascriptInterface public void matchRequest(String id,String body){
   if(!id.matches("[a-fA-F0-9-]{36}")||body.length()>20000)return;
   runOnUiThread(()->{
    if(!(BASE+"match.html").equals(view.getUrl()))return;
    matchWorker.execute(()->{
     JSONObject result;
     try{result=new MatchTrader(MainActivity.this,key()).action(new JSONObject(body));}
     catch(Exception e){result=new JSONObject();try{result.put("error",e instanceof MatchTrader.Failure?e.getMessage():"Could not read broker data. Check your internet connection and token; saved data is unchanged.");}catch(Exception ignored){}}
     String out=JSONObject.quote(result.toString());
     runOnUiThread(()->{if(!isDestroyed()&&(BASE+"match.html").equals(view.getUrl()))view.evaluateJavascript("window.matchResult && window.matchResult("+JSONObject.quote(id)+",JSON.parse("+out+"))",null);});
    });
   });
  }
  @JavascriptInterface public String receivePC(){return enableReceive();}
  @JavascriptInterface public void cancelReceive(){if(pc==null)stopReceive();}

  @JavascriptInterface public String queue(String path,String method,String type,String body){
   try{
    if(jobs.size()>30)return "";
    String k=java.util.UUID.randomUUID().toString();
    jobs.put(k,packet(path,method,type,android.util.Base64.decode(body,2)));return k;
   }catch(Exception e){return "";}
  }
  @JavascriptInterface public boolean paired(){return pc!=null;}
  @JavascriptInterface public void leave(){stopReceive();pc=null;jobs.clear();linkVault().edit().clear().commit();}
  @JavascriptInterface public String savedHost(){return pc==null?"":pc[0];}
  @JavascriptInterface public String snapshotKey(){return pc==null?"":pc[2];}
  @JavascriptInterface public void updateAddress(String ip){if(pc!=null)pair(ip,pc[1]);}
  @JavascriptInterface public void checkDesktop(String ip){
   worker.execute(()->{
    String result;
    try{result=PcLink.check(ip);}
    catch(PcLink.Timed t){result=t.getMessage();}
    catch(java.net.ConnectException|java.net.NoRouteToHostException e){result="P2 · Cannot connect. Check the laptop address and keep Pair phone open.";}
    catch(Exception e){result="P5 · Check the PC address and open Pair phone on Windows.";}
    final String msg=JSONObject.quote(result);
    runOnUiThread(()->view.evaluateJavascript("window.onPair && window.onPair("+msg+")",null));
   });
  }
  @JavascriptInterface public void pair(String ip,String code){
   if(listener!=null)return;
   worker.execute(()->{
    String error="P5 · Could not verify the desktop connection.";
    try{
     byte[] resp=PcLink.request(ip,code,packet("/api/pair-check","GET","",new byte[0]));
     if(new String(resp,"UTF-8").startsWith("200\n")){
      String storage;
      if(pc!=null&&code.equals(pc[1]))storage=pc[2];
      else{byte[] raw=new byte[32];new java.security.SecureRandom().nextBytes(raw);storage=android.util.Base64.encodeToString(raw,2);}
      rememberDesktop(new JSONObject().put("address",ip).put("pair",code).put("storage",storage));
      pc=new String[]{ip,code,storage};
      runOnUiThread(()->view.loadUrl(BASE+"desktop/index.html"));
      return;
     }
     error="P4 · Another phone may be linked. Restart FX Journal Paired and enter its new code.";
    }catch(PcLink.Timed e){error=e.getMessage();}
    catch(java.net.SocketTimeoutException e){error="P1C · PC greeting received, but pairing did not finish. Restart the desktop journal and try again."; }
    catch(java.net.ConnectException|java.net.NoRouteToHostException e){error="P2 · Cannot reach the PC. Keep the Desktop Link window open and check its address.";}
    catch(EOFException|java.net.SocketException e){error="P3 · The link closed. Check the six groups of the current code.";}
    catch(Exception e){}
    final String msg=JSONObject.quote(error);runOnUiThread(()->view.evaluateJavascript("window.onPair && window.onPair("+msg+")",null));
   });
  }
  @JavascriptInterface public void storeDocument(String name,String body){
   runOnUiThread(()->{
    if(export!=null||binary!=null)return;
    try{
     binary=android.util.Base64.decode(body,2);
     String safe=name.replaceAll("[^a-zA-Z0-9._-]","_");
     if(!safe.toLowerCase().matches(".+[.](csv|pdf|json|txt|xlsx|png|jpg|html)"))safe+=".bin";
     startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE,safe),2);
    }catch(Exception e){binary=null;note("Could not save file.");}
   });
  }

  @JavascriptInterface public boolean linked(){return vault().contains("data");}
  @JavascriptInterface public void unlink(){erase();}
  @JavascriptInterface public void sync(String input){int t=epoch;worker.execute(()->poll(input,t));}
  @JavascriptInterface public void portal(){runOnUiThread(()->{try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://app.metaapi.cloud/")));}catch(Exception e){note("Open app.metaapi.cloud in your browser.");}});}
  @JavascriptInterface public void save(final String body,final boolean json){
   runOnUiThread(()->{
    if(export!=null||binary!=null)return;
    export=body;
    try{startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(json?"application/json":"text/csv").putExtra(Intent.EXTRA_TITLE,json?"FX-Journal-Backup.json":"FX-Trades.csv"),2);}
    catch(Exception e){export=null;note("No document picker available.");}
   });
  }
 }
 @Override public void onCreate(Bundle b){
  super.onCreate(b);
  SharedPreferences idStore=getSharedPreferences("device",MODE_PRIVATE);device=idStore.getString("id",java.util.UUID.randomUUID().toString().replace("-",""));idStore.edit().putString("id",device).apply();
  view=new WebView(this);
  view.setBackgroundColor(0xff0b1017);
  android.widget.FrameLayout frame=new android.widget.FrameLayout(this);
  frame.setBackgroundColor(0xff101827);
  frame.addView(view,new android.widget.FrameLayout.LayoutParams(-1,-1));
  if(Build.VERSION.SDK_INT>=30){
   getWindow().setDecorFitsSystemWindows(false);
   frame.setOnApplyWindowInsetsListener((v,i)->{
    android.graphics.Insets bars=i.getInsetsIgnoringVisibility(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());
    int bottom=Math.max(bars.bottom,i.getInsets(WindowInsets.Type.ime()).bottom);
    v.setPadding(bars.left,bars.top,bars.right,bottom);
    return WindowInsets.CONSUMED;
   });
  }
  setContentView(frame);
  frame.requestApplyInsets();
  WebSettings settings=view.getSettings();
  settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
  settings.setJavaScriptEnabled(true);settings.setDomStorageEnabled(true);
  settings.setAllowFileAccess(false);settings.setAllowContentAccess(false);
  settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
  view.addJavascriptInterface(new Files(),"JournalFiles");
  view.setWebViewClient(new WebViewClient(){
   @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return !r.getUrl().toString().startsWith(BASE);}
   @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
    String url=r.getUrl().toString();
    if(url.startsWith(BASE)){
     String name=url.substring(BASE.length()).split("#",2)[0];
     if(name.equals("desktop/index.html")){
      try{return new WebResourceResponse("text/html","UTF-8",200,"OK",java.util.Collections.singletonMap("Cache-Control","no-store"),getAssets().open(name));}
      catch(IOException e){return reply(500,"text/plain","D0 - Journal file unavailable. Reinstall the update without uninstalling.".getBytes(StandardCharsets.UTF_8));}
     }
     if(name.startsWith("api/")||name.startsWith("tx/"))return serve(name);
     if(name.matches("(desktop/)?(assets/)?[a-zA-Z0-9_.-]+[.](html|css|js|png|webmanifest|wasm)")){
      String mime=name.endsWith(".js")?"application/javascript":name.endsWith(".css")?"text/css":name.endsWith(".png")?"image/png":name.endsWith(".wasm")?"application/wasm":name.endsWith(".webmanifest")?"application/manifest+json":"text/html";
      try{return new WebResourceResponse(mime,mime.startsWith("image")||name.endsWith(".wasm")?null:"UTF-8",getAssets().open(name));}catch(IOException ignored){}
     }
     if(name.matches("index[.]html|app[.]js|app[.]css|sql-wasm[.]wasm")){
      String type=name.endsWith("js")?"application/javascript":name.endsWith("css")?"text/css":name.endsWith("wasm")?"application/wasm":"text/html";
      try{return new WebResourceResponse(type,name.endsWith("wasm")?null:"UTF-8",getAssets().open(name));}catch(IOException ignored){}
     }
    }
    return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
   }
  });
  view.setWebChromeClient(new WebChromeClient(){
   @Override public boolean onShowFileChooser(WebView w,ValueCallback<Uri[]> cb,FileChooserParams params){
    if(pick!=null)pick.onReceiveValue(null);
    pick=cb;
    try{startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),1);}
    catch(Exception e){pick=null;cb.onReceiveValue(null);note("No file picker available.");}
    return true;
   }
  });
  try{
   JSONObject conf=recallDesktop();
   pc=new String[]{conf.getString("address"),conf.getString("pair"),conf.getString("storage")};
  }catch(Exception missing){pc=null;}
  if(pc!=null&&"receive".equals(pc[0]))enableReceive();
  view.loadUrl(BASE+(matchMode().getBoolean("open",false)?"match.html":pc==null?"pair.html":"desktop/index.html"));
 }
 @Override protected void onActivityResult(int code,int result,Intent data){
  super.onActivityResult(code,result,data);
  Uri uri=result==RESULT_OK&&data!=null?data.getData():null;
  if(uri!=null&&!"content".equals(uri.getScheme()))uri=null;
  if(code==1&&pick!=null){pick.onReceiveValue(uri==null?null:new Uri[]{uri});pick=null;}
  if(code==2){
   if(uri!=null&&(export!=null||binary!=null)){
    try(OutputStream out=getContentResolver().openOutputStream(uri,"wt")){out.write(binary!=null?binary:export.getBytes(StandardCharsets.UTF_8));note("Saved");}
    catch(Exception e){note("Export failed. Choose a different location.");}
   }
   export=null;binary=null;
  }
 }
 @Override public void onBackPressed(){if((BASE+"match.html").equals(view.getUrl())){exitMatch();return;}view.evaluateJavascript("window.journalBack && window.journalBack()",s->{if(!"true".equals(s)){if(view.getUrl()!=null&&view.getUrl().startsWith(BASE+"desktop/"))view.loadUrl(BASE+"pair.html");else moveTaskToBack(true);}});}
}
