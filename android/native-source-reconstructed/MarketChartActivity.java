// Reconstructed from 6.7.1 DEX and the retained Java project. Not the original source file.
package com.sivaaho.fxjournal.mobile;
import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Build;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import android.graphics.Insets;
import android.graphics.Typeface;
import java.io.*;
import java.util.Collections;

public class MarketChartActivity extends Activity {
    private static final String BASE="https://chart.saaho.invalid";
    private WebView chart;
    private String theme;
    private int dip(int v){return Math.round(v*getResources().getDisplayMetrics().density);}
    private void open(){chart.loadUrl(BASE+"/terminal-chart.html?theme="+theme);}
    private static boolean trusted(Uri u){
        if (!"https".equals(u.getScheme()) || u.getHost()==null) return false;
        String h=u.getHost();
        return h.equals("tradingview.com") || h.endsWith(".tradingview.com") ||
               h.equals("tradingview-widget.com") || h.endsWith(".tradingview-widget.com");
    }
    private static boolean local(Uri u){
        return "https".equals(u.getScheme()) && "chart.saaho.invalid".equals(u.getHost());
    }
    @Override public void onCreate(Bundle state){
        super.onCreate(state);theme="light".equals(getIntent().getStringExtra("theme"))?"light":"dark";
        boolean light="light".equals(theme);
        int bg=light?0xffeef3f9:0xff101726, fg=light?0xff263248:0xffe2e8f0;
        LinearLayout root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setBackgroundColor(bg);
        if(Build.VERSION.SDK_INT>=30){
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v,insets)->{
                Insets sys=insets.getInsetsIgnoringVisibility(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());
                Insets ime=insets.getInsets(WindowInsets.Type.ime());
                v.setPadding(sys.left,sys.top,sys.right,Math.max(sys.bottom,ime.bottom));return insets;
            });
        }
        LinearLayout bar=new LinearLayout(this);bar.setGravity(Gravity.CENTER_VERTICAL);bar.setPadding(dip(8),dip(6),dip(8),dip(6));
        Button back=new Button(this);back.setText("‹");back.setContentDescription("Return to journal");back.setTextSize(24);back.setTextColor(fg);back.setBackgroundColor(0);back.setOnClickListener(v->finish());bar.addView(back,new LinearLayout.LayoutParams(dip(48),dip(48)));
        LinearLayout headings=new LinearLayout(this);headings.setOrientation(LinearLayout.VERTICAL);
        TextView title=new TextView(this);title.setText("Trading Terminal");title.setTextSize(18);title.setTextColor(fg);title.setTypeface(null,Typeface.BOLD);headings.addView(title);
        TextView sub=new TextView(this);sub.setText("TradingView market charts");sub.setTextSize(12);sub.setTextColor(fg);headings.addView(sub);
        bar.addView(headings,new LinearLayout.LayoutParams(0,-2,1));
        Button reload=new Button(this);reload.setText("↻");reload.setContentDescription("Reload chart");reload.setTextColor(fg);reload.setTextSize(24);reload.setBackgroundColor(0);reload.setOnClickListener(v->open());bar.addView(reload,new LinearLayout.LayoutParams(dip(48),dip(48)));
        root.addView(bar,new LinearLayout.LayoutParams(-1,-2));
        chart=new WebView(this);chart.setBackgroundColor(light?0xffffffff:0xff131722);
        WebSettings settings=chart.getSettings();settings.setJavaScriptEnabled(true);settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);settings.setAllowContentAccess(false);settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);settings.setSupportMultipleWindows(false);
        // This WebView deliberately has no native journal bridge and cannot load journal assets.
        chart.setWebViewClient(new WebViewClient(){
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest req){
                Uri uri=req.getUrl();String path=uri.getPath();
                if(local(uri)&&"GET".equals(req.getMethod())&&("/terminal-chart.html".equals(path)||"/terminal-chart.js".equals(path))){
                    try{return new WebResourceResponse(path.endsWith(".js")?"application/javascript":"text/html","UTF-8",200,"OK",Collections.singletonMap("Cache-Control","no-store"),getAssets().open(path.substring(1)));}catch(IOException ignored){}
                }else if(trusted(uri))return null;
                return new WebResourceResponse("text/plain","UTF-8",403,"Blocked",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){
                Uri uri=req.getUrl();
                if(!req.isForMainFrame())return !trusted(uri);
                if(local(uri)&&"/terminal-chart.html".equals(uri.getPath()))return false;
                if(trusted(uri)&&req.hasGesture())try{startActivity(new Intent(Intent.ACTION_VIEW,uri));}catch(Exception ignored){}
                return true;
            }
        });
        root.addView(chart,new LinearLayout.LayoutParams(-1,0,1));
        TextView foot=new TextView(this);foot.setText("Market data may be delayed depending on the instrument. No orders.");foot.setTextSize(11);foot.setTextColor(fg);foot.setPadding(dip(10),dip(6),dip(10),dip(6));root.addView(foot);
        setContentView(root);root.requestApplyInsets();open();
    }
    @Override protected void onDestroy(){if(chart!=null){chart.stopLoading();chart.destroy();chart=null;}super.onDestroy();}
}
