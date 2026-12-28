import {useRef,useSyncExternalStore} from "react";
import {Music2,Play,Pause,X,FolderOpen} from "lucide-react";
import {themeStore} from "../store/themeStore";
type State={name:string;playing:boolean;error:string};
let state:State={name:"",playing:false,error:""}, audio:HTMLAudioElement|undefined, url="";
const listeners=new Set<()=>void>();
function update(p:Partial<State>){state={...state,...p};listeners.forEach(f=>f());}
function stop(){if(audio){audio.pause();audio.removeAttribute("src");audio.load();audio=undefined;}if(url)URL.revokeObjectURL(url);url="";update({name:"",playing:false,error:""})}
function play(){void audio?.play().catch(()=>update({playing:false,error:"Tap Play again, or choose a supported audio file."}));}
function choose(file?:File){if(!file)return;stop();url=URL.createObjectURL(file);audio=new Audio(url);audio.addEventListener("play",()=>update({playing:true,error:""}));audio.addEventListener("pause",()=>update({playing:false}));audio.addEventListener("ended",()=>update({playing:false}));audio.addEventListener("error",()=>update({playing:false,error:"This audio format could not be played."}));update({name:file.name});play();}
function useMusic(){return useSyncExternalStore(f=>{listeners.add(f);return()=>{listeners.delete(f)}},()=>state)}
export function MusicControls({small=false}:{small?:boolean}){
 const s=useMusic(),picker=useRef<HTMLInputElement>(null);
 return <div className="music-controls flex flex-wrap items-center gap-2 mt-2">
  <input ref={picker} type="file" accept="audio/*" aria-label="Choose local audio" className="sr-only" onChange={e=>{choose(e.target.files?.[0]);e.target.value=""}}/>
  <button className="studio-action" onClick={()=>picker.current?.click()}><FolderOpen size={15}/>{small?"Change":"Choose audio"}</button>
  {s.name&&<><span className="min-w-0 max-w-[180px] truncate text-xs" title={s.name}>{s.name}</span><button className="studio-action" aria-label={s.playing?"Pause audio":"Play audio"} onClick={()=>s.playing?audio?.pause():play()}>{s.playing?<Pause size={15}/>:<Play size={15}/>}</button><button className="studio-action" aria-label="Stop audio" onClick={stop}><X size={15}/></button></>}
  {s.error&&<span role="status" className="studio-hint">{s.error}</span>}
 </div>;
}
export function MusicStrip(){const s=useMusic();return s.name?<div className="music-strip flex items-center gap-3"><Music2 size={17}/><MusicControls small/></div>:null;}
export default function WelcomeCard(){const a=useSyncExternalStore(themeStore.subscribe,themeStore.get);const hour=new Date().getHours();if(!a.welcome)return null;return <div className="welcome-card"><span className="profile-avatar">{a.avatar?<img src={a.avatar} alt="Profile"/>:a.profileName.slice(0,1).toUpperCase()}</span><div className="min-w-0 flex-1"><h2>Good {hour<12?"morning":hour<18?"afternoon":"evening"}, {a.profileName.split(" ")[0]||"Trader"}!</h2><p className="studio-hint">Review your trades and stay focused.</p><MusicControls/></div></div>}
