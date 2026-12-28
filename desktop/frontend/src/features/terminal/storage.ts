import {initialState,validState,type PaperState} from "./engine";
const KEY="saaho.paper.v1";
export type StoreMode="desktop"|"device";
export async function readPaper(mode:StoreMode):Promise<PaperState>{
 let value:unknown;
 if(mode==="desktop"){
  const r=await fetch("/paper-terminal-state",{credentials:"same-origin",headers:{"X-Paper-Workspace":"1"},cache:"no-store"});
  if(!r.ok) throw new Error("Cannot load your desktop practice ledger ("+r.status+"). Reopen the journal.");
  value=await r.json();
 }else{
  const raw=localStorage.getItem(KEY);value=raw===null?null:JSON.parse(raw);
 }
 if(value===null)return initialState();
 if(!validState(value))throw new Error("The saved practice ledger cannot be read. It has not been overwritten.");
 return value;
}
export async function writePaper(mode:StoreMode,state:PaperState,expected:number):Promise<void>{
 if(mode==="desktop"){
  const r=await fetch("/paper-terminal-state",{method:"PUT",credentials:"same-origin",headers:{"Content-Type":"application/json","X-Paper-Workspace":"1"},body:JSON.stringify({expected,state})});
  if(r.status===409)throw new Error("Another terminal window changed this ledger. Reload the ledger before continuing.");
  if(!r.ok)throw new Error("Practice ledger could not be saved. No new action was confirmed.");
 }else{
  // One WebView, shared local store across the direct and paired Android entry points.
  const raw=localStorage.getItem(KEY),current=raw===null?null:JSON.parse(raw);
  if(current!==null&&(!validState(current)||current.revision!==expected))throw new Error("The device ledger changed. Reload it before continuing.");
  if(current===null&&expected!==0)throw new Error("The device ledger was removed. Reload before continuing.");
  localStorage.setItem(KEY,JSON.stringify(state));
 }
}
