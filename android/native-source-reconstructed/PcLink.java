package com.sivaaho.fxjournal.mobile;
import java.net.*;
import java.io.*;
import java.security.SecureRandom;
import java.nio.charset.StandardCharsets;
import javax.crypto.*;
import javax.crypto.spec.*;
final class PcLink {
 static byte[] derive(String code,String label,byte[] session)throws Exception{
  Mac m=Mac.getInstance("HmacSHA256");
  m.init(new SecretKeySpec(code.getBytes(StandardCharsets.US_ASCII),"HmacSHA256"));
  m.update(label.getBytes(StandardCharsets.US_ASCII));
  return m.doFinal(session);
 }
 static String fetch(String host,String code)throws Exception{
  if(!host.matches("[0-9]{1,3}([.][0-9]{1,3}){3}")||!code.matches("[A-Z2-7]{24}"))throw new IOException();
  InetAddress address=InetAddress.getByName(host);
  if(!(address instanceof Inet4Address)||!address.isSiteLocalAddress())throw new IOException();
  try(Socket s=new Socket()){
   s.connect(new InetSocketAddress(address,38741),5500);
   s.setSoTimeout(25000);
   DataInputStream in=new DataInputStream(s.getInputStream());
   byte[] session=new byte[64];
   new SecureRandom().nextBytes(session);
   in.readFully(session,0,32);
   OutputStream out=s.getOutputStream();
   out.write(session,32,32);out.write(derive(code,"FX4-auth",session));out.flush();
   int size=in.readInt();if(size<28||size>5000028)throw new IOException();
   byte[] iv=new byte[12],data=new byte[size-12];in.readFully(iv);in.readFully(data);
   Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
   c.init(Cipher.DECRYPT_MODE,new SecretKeySpec(derive(code,"FX4-data",session),"AES"),new GCMParameterSpec(128,iv));
   c.updateAAD(session);
   return new String(c.doFinal(data),StandardCharsets.UTF_8);
  }
 }
 static class Timed extends SocketTimeoutException {
  Timed(String stage){super(stage);}
 }
 static void hello(Socket s,InetAddress address,byte[] session,int connect,int read)throws IOException{
  try{s.connect(new InetSocketAddress(address,38742),connect);}
  catch(SocketTimeoutException t){throw new Timed("P1A · No connection to the laptop. Check the address and try a different trusted network.");}
  s.setSoTimeout(read);
  try{new DataInputStream(s.getInputStream()).readFully(session,0,32);}
  catch(SocketTimeoutException t){throw new Timed("P1B · The PC accepted the connection but sent no greeting. Restart the desktop journal.");}
 }
 static String check(String host)throws Exception{
  if(!host.matches("[0-9]{1,3}([.][0-9]{1,3}){3}"))return "Enter the address displayed by Pair phone.";
  InetAddress address=InetAddress.getByName(host);
  if(!(address instanceof Inet4Address)||!address.isSiteLocalAddress())return "Use the private PC address.";
  try(Socket s=new Socket()){
   hello(s,address,new byte[32],8000,10000);
   return "Ready · Received a reply. Enter the current code to verify and pair.";
  }
 }
 static byte[] request(String host,String code,byte[] body)throws Exception{
  if(!host.matches("[0-9]{1,3}([.][0-9]{1,3}){3}")||!code.matches("[A-Z2-7]{24}"))throw new IOException();
  InetAddress address=InetAddress.getByName(host);
  if(!(address instanceof Inet4Address)||!address.isSiteLocalAddress())throw new IOException();
  try(Socket s=new Socket()){
   boolean pairing=body.length<512&&new String(body,StandardCharsets.UTF_8).contains("pair-check");
   byte[] session=new byte[64];
   new SecureRandom().nextBytes(session);
   hello(s,address,session,pairing?8000:2400,pairing?15000:120000);
   return transaction(s,code,body,session);
  }
 }
 static byte[] reverse(Socket s,String code,byte[] body,int timeout)throws Exception{
  s.setSoTimeout(timeout);
  byte[] session=new byte[64];new SecureRandom().nextBytes(session);
  s.getOutputStream().write(74);
  new DataInputStream(s.getInputStream()).readFully(session,0,32);
  return transaction(s,code,body,session);
 }
 static byte[] transaction(Socket s,String code,byte[] body,byte[] session)throws Exception{
   DataInputStream in=new DataInputStream(s.getInputStream());
   OutputStream out=s.getOutputStream();
   out.write(session,32,32);out.write(derive(code,"FX5-auth",session));out.flush();
   Cipher sender=Cipher.getInstance("AES/GCM/NoPadding");
   sender.init(Cipher.ENCRYPT_MODE,new SecretKeySpec(derive(code,"FX5-request",session),"AES"));
   sender.updateAAD(session);
   byte[] nonce=sender.getIV();byte[] encrypted=sender.doFinal(body);
   DataOutputStream stream=new DataOutputStream(out);
   stream.writeInt(nonce.length+encrypted.length);stream.write(nonce);stream.write(encrypted);stream.flush();
   int size=in.readInt();if(size<28||size>16001000)throw new IOException();
   byte[] iv=new byte[12],data=new byte[size-12];in.readFully(iv);in.readFully(data);
   Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
   c.init(Cipher.DECRYPT_MODE,new SecretKeySpec(derive(code,"FX5-response",session),"AES"),new GCMParameterSpec(128,iv));
   c.updateAAD(session);
   return c.doFinal(data);
 }
}
