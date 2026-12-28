package com.sivaaho.fxjournal.mobile;
import org.json.*;
import android.content.*;
import android.util.Base64;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import javax.net.ssl.HttpsURLConnection;
import java.util.*;

final class MatchTrader {
 final SharedPreferences prefs;
 final SecretKey key;
 MatchTrader(Context ctx, SecretKey key){ this.prefs=ctx.getSharedPreferences("match56",0);this.key=key;}
 static final class Failure extends Exception {Failure(String s){super(s);}}
 JSONObject load() throws Exception {
  if(!prefs.contains("data"))return new JSONObject();
  Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
  c.init(Cipher.DECRYPT_MODE,key,new GCMParameterSpec(128,Base64.decode(prefs.getString("iv",""),2)));
  return new JSONObject(new String(c.doFinal(Base64.decode(prefs.getString("data",""),2)),StandardCharsets.UTF_8));
 }
 void save(JSONObject data)throws Exception{
  Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,key);
  if(!prefs.edit().putString("iv",Base64.encodeToString(c.getIV(),2)).putString("data",Base64.encodeToString(c.doFinal(data.toString().getBytes(StandardCharsets.UTF_8)),2)).commit())throw new Failure("Unable to save encrypted account.");
 }
 JSONObject list(JSONObject accounts)throws Exception{
  JSONArray out=new JSONArray();
  Iterator<String> ids=accounts.keys();while(ids.hasNext()){String id=ids.next();out.put(accounts.getJSONObject(id).getJSONObject("snapshot"));}
  return new JSONObject().put("accounts",out);
 }
 JSONObject action(JSONObject req)throws Exception{
  JSONObject accounts=load();String act=req.getString("action");
  if(act.equals("status"))return list(accounts);
  String id=req.optString("id","");
  if(act.equals("forget")){
   accounts.remove(id);save(accounts);return list(accounts);
  }
  int days=req.optInt("days",30);
  if(days!=30&&days!=90&&days!=365)throw new Failure("Invalid history period.");
  String token;
  if(act.equals("connect")){
   if(!req.optBoolean("readOnly"))throw new Failure("Confirm read-only token permissions.");
   token=req.getString("token").trim();
  }else if(act.equals("sync")){token=accounts.getJSONObject(id).getString("token");}
  else throw new Failure("Unsupported operation.");
  if(!token.matches("[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+")||token.length()>16000)throw new Failure("Enter a valid account Trader API JWT token.");
  JSONObject snap=new Reader(token).read(days);
  String actual=snap.getString("id");
  if(act.equals("sync")&&!actual.equals(id))throw new Failure("Token belongs to a different account.");
  accounts.put(actual,new JSONObject().put("token",token).put("snapshot",snap));save(accounts);
  return list(accounts);
 }
 static double num(JSONObject p,String k)throws Exception{double n=p.getDouble(k);if(!Double.isFinite(n))throw new Failure("Invalid broker number.");return n;}
 static String hash(String v)throws Exception{
  byte[] digest=MessageDigest.getInstance("SHA-256").digest(v.getBytes(StandardCharsets.UTF_8));StringBuilder b=new StringBuilder();for(byte x:digest)b.append(String.format(Locale.ROOT,"%02x",x&255));return b.toString();
 }
 static class Reader{
  final String token;int remaining=22;
  Reader(String token){this.token=token;}
  JSONObject get(String path,String query)throws Exception{
   if(!Arrays.asList("account","platform-details","account-summary","positions","closed-positions").contains(path))throw new Failure("Unsupported request.");
   if(--remaining<0)throw new Failure("History is too large; choose a shorter period.");
   HttpsURLConnection h=(HttpsURLConnection)new URL("https://trader-api.match-trader.com/v1/"+path+query).openConnection();
   try{
    h.setInstanceFollowRedirects(false);h.setRequestMethod("GET");h.setConnectTimeout(15000);h.setReadTimeout(15000);h.setUseCaches(false);
    h.setRequestProperty("Authorization","Bearer "+token);h.setRequestProperty("Accept","application/json");
    int code=h.getResponseCode();
    if(code==401)throw new Failure("Token expired, revoked or invalid. Generate a new token.");
    if(code==403)throw new Failure("Broker API access or read permission is not enabled.");
    if(code==429)throw new Failure("Broker rate limit reached. Wait before refreshing.");
    if(code!=200)throw new Failure("Match-Trader returned an unsuccessful response.");
    try(InputStream in=h.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
     byte[] buf=new byte[8192];int n;while((n=in.read(buf))!=-1){out.write(buf,0,n);if(out.size()>12000000)throw new Failure("Response too large.");}
     return new JSONObject(out.toString("UTF-8"));
    }
   }finally{h.disconnect();}
  }
  JSONObject position(JSONObject p,boolean closed)throws Exception{
   String uid=p.getString(closed?"uid":"id"),symbol=p.getString("symbol"),side=p.getString("side").toUpperCase(Locale.ROOT);
   if(uid.isEmpty()||symbol.isEmpty()||(!side.equals("BUY")&&!side.equals("SELL")))throw new Failure("Incomplete position data.");
   JSONObject x=new JSONObject().put("uid",uid).put("symbol",symbol).put("side",side).put("volume",num(p,"volume")).put("net",num(p,"netProfit")).put("profit",num(p,"profit")).put("commission",num(p,"commission")).put("swap",num(p,"swap")).put("openTime",p.getLong("openTime")).put("openPrice",num(p,"openPrice"));
   if(closed)x.put("closeTime",p.getLong("closeTime")).put("closePrice",num(p,"closePrice"));
   else x.put("currentPrice",num(p,"currentPrice"));
   return x;
  }
  void history(long lo,long hi,LinkedHashMap<String,JSONObject> rows)throws Exception{
   JSONArray list=get("closed-positions","?from="+lo+"&to="+hi+"&limit=500").getJSONArray("closedPositions");
   if(list.length()>=500){if(lo>=hi)throw new Failure("Too many positions in one instant.");long mid=lo+(hi-lo)/2;history(lo,mid,rows);history(mid+1,hi,rows);return;}
   for(int i=0;i<list.length();i++){JSONObject x=position(list.getJSONObject(i),true);rows.put(x.getString("uid"),x);}
  }
  JSONObject read(int days)throws Exception{
   long now=System.currentTimeMillis();
   JSONObject p=get("account",""),b=get("platform-details","");
   String login=p.getString("login"),url=b.getString("platformUrl");
   if(login.isEmpty()||!url.startsWith("https://")||p.getLong("createTime")<=0)throw new Failure("Broker account identity is incomplete.");
   if(!p.getString("currency").equals("USD"))throw new Failure("This journal supports USD accounts only.");
   JSONObject raw=get("account-summary",""),summary=new JSONObject();
   for(String k:Arrays.asList("balance","equity","profit","margin","freeFunds"))summary.put(k,num(raw,k));
   JSONArray open=get("positions","").getJSONArray("positions"),positions=new JSONArray();
   for(int i=0;i<open.length();i++)positions.put(position(open.getJSONObject(i),false));
   LinkedHashMap<String,JSONObject> rows=new LinkedHashMap<>();history(now-days*86400000L,now,rows);
   ArrayList<JSONObject> sorted=new ArrayList<>(rows.values());sorted.sort((a,z)->Long.compare(z.optLong("closeTime"),a.optLong("closeTime")));
   return new JSONObject().put("id",hash(url.replaceAll("/+$","").toLowerCase(Locale.ROOT)+"|"+login+"|"+p.getLong("createTime"))).put("login",login).put("broker",b.optString("brokerName","Match-Trader")).put("accountType",p.optString("accountType","")).put("at",now).put("days",days).put("summary",summary).put("positions",positions).put("closed",new JSONArray(sorted));
  }
 }
}
