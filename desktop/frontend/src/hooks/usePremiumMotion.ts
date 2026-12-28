import {useSyncExternalStore} from "react";
import {themeStore} from "../store/themeStore";
function subscribeReduced(notify:()=>void){
 const q=window.matchMedia("(prefers-reduced-motion: reduce)");
 q.addEventListener("change",notify);return()=>q.removeEventListener("change",notify);
}
export function usePremiumMotion(){
 const pref=useSyncExternalStore(themeStore.subscribe,themeStore.get).premiumMotion;
 const reduced=useSyncExternalStore(subscribeReduced,()=>window.matchMedia("(prefers-reduced-motion: reduce)").matches,()=>true);
 return pref&&!reduced;
}
