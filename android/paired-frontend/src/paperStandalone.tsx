import React from "react";
import {createRoot} from "react-dom/client";
import Terminal from "./features/terminal/TradingTerminal";
import {themeStore} from "./store/themeStore";
themeStore.init();
(window as unknown as {journalBack:()=>boolean}).journalBack=()=>{location.href="./pair.html";return true};
createRoot(document.getElementById("root")!).render(<React.StrictMode><Terminal mode="device" standalone /></React.StrictMode>);
