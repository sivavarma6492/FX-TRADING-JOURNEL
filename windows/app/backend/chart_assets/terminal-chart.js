(function(){
 "use strict";
 // This confirms only the isolated local HTML/JS loaded; never implies live data.
 if(window.parent!==window)window.parent.postMessage({type:"fxj-chart-shell-ready"},"*");
 const theme=new URLSearchParams(location.search).get("theme")==="light"?"light":"dark";
 document.documentElement.classList.toggle("light",theme==="light");
 const container=document.getElementById("chart");
 const widget=document.getElementById("widget");
 const status=document.getElementById("loading");
 // Official TradingView Advanced Chart widget from its documented public embed.
 // No account tokens, user journal data, order execution, or simulated price series.
 const params=new URLSearchParams(location.search);
 const symbols=["OANDA:XAUUSD","OANDA:XAGUSD","OANDA:EURUSD","OANDA:GBPUSD","OANDA:USDJPY","OANDA:AUDUSD","OANDA:SPX500USD","OANDA:NAS100USD","OANDA:US30USD","BINANCE:BTCUSDT","BINANCE:ETHUSDT"];
 const symbol=symbols.includes(params.get("symbol"))?params.get("symbol"):"OANDA:XAUUSD";
 const interval=["5","15","60","240","D"].includes(params.get("interval"))?params.get("interval"):"15";
 const config={
   autosize:true,symbol,interval,timezone:"Asia/Kolkata",theme,style:"1",locale:"en",
   allow_symbol_change:true,hide_top_toolbar:false,hide_side_toolbar:false,hide_legend:false,
   withdateranges:true,save_image:true,calendar:false,show_popup_button:false,
   support_host:"https://www.tradingview.com"
 };
 let mounted=false;
 const fail=()=>{if(!mounted){status.hidden=false;status.querySelector("strong").textContent="Chart unavailable";status.querySelector("p").textContent="Check your internet access to TradingView, then return to the terminal and reload. No simulated data is used.";}}
 const observer=new MutationObserver(()=>{
   const frame=widget.querySelector("iframe")||container.querySelector("iframe");
   if(frame){mounted=true;status.hidden=true;observer.disconnect();}
 });
 observer.observe(container,{childList:true,subtree:true});
 const script=document.createElement("script");
 script.type="text/javascript";script.async=true;
 script.src="https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
 script.textContent=JSON.stringify(config);
 script.addEventListener("error",fail);
 container.appendChild(script);
 setTimeout(fail,18000);
})();
