import React from "react";
import {createRoot} from "react-dom/client";
import AppearancePanel from "./components/AppearancePanel";
import {themeStore} from "./store/themeStore";
themeStore.init();
(window as unknown as {journalBack:()=>boolean}).journalBack=()=>{location.href="./pair.html";return true};
createRoot(document.getElementById("root")!).render(<React.StrictMode><div className="p-3 max-w-3xl mx-auto"><a className="pill mb-3 text-title" href="./pair.html">‹ Journal home</a><h1 className="appearance-heading">Appearance</h1><AppearancePanel/></div></React.StrictMode>);
