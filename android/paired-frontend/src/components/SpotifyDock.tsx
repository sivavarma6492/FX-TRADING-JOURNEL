import {useState,useEffect,useRef} from "react";
import {createPortal} from "react-dom";
import {Headphones,ExternalLink,Link2,X,Minus,Trash2,Copy} from "lucide-react";
import {parseSpotify} from "./spotifyLink";
import "./premium-motion.css";

const STORE="fxj.spotify.content.v1";
const HOME="https://open.spotify.com/";
function remembered(){try{return parseSpotify(localStorage.getItem(STORE)??"")}catch{return null}}
export default function SpotifyDock(){
 const [open,setOpen]=useState(false),[content,setContent]=useState(remembered),[loaded,setLoaded]=useState(false),[input,setInput]=useState(()=>remembered()?.url??""),[error,setError]=useState(""),[note,setNote]=useState("");
 const native=typeof window!=="undefined"&&"JournalFiles" in window;
 const anchor=useRef<HTMLButtonElement>(null);
 const copyBox=useRef<HTMLInputElement>(null);
 const dialog=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(!open)return;const key=(e:KeyboardEvent)=>{if(e.key==="Escape"){setOpen(false);anchor.current?.focus()}};document.addEventListener("keydown",key);return()=>document.removeEventListener("keydown",key)},[open]);
 function load(){const c=parseSpotify(input);if(!c){setError("Paste a Spotify playlist, album, track, artist, show or episode link.");return}setError("");setNote("");setContent(c);setInput(c.url);setLoaded(!native);try{localStorage.setItem(STORE,c.url)}catch{}}
 function forget(){setLoaded(false);setInput("");setContent(null);setError("");setNote("");try{localStorage.removeItem(STORE)}catch{}}
 async function copy(){const url=content?.url??HOME;try{await navigator.clipboard.writeText(url);setNote("Link copied. Open it in Spotify.")}catch{copyBox.current?.focus();copyBox.current?.select();setNote("Select and copy the displayed link.")}}
 return <>
  <button ref={anchor} className="spotify-trigger rounded-full p-2 hover:bg-white/10" aria-label="Spotify listening panel" title="Spotify listening panel" aria-expanded={open} onClick={()=>{setOpen(!open);setNote("")}}><Headphones size={20}/>{loaded&&<i className="spotify-connected-dot"/>}</button>
  {createPortal(<section ref={dialog} hidden={!open} className="spotify-dock" aria-label="Spotify listening panel">
   <header className="spotify-dock-head"><div className="spotify-emblem"><Headphones size={23}/></div><div className="flex-1 min-w-0"><h2>Spotify</h2><p>Listen while journaling</p></div><button className="spotify-icon" title="Hide player (keep loaded)" aria-label="Hide player" onClick={()=>{setOpen(false);anchor.current?.focus()}}><Minus size={20}/></button><button className="spotify-icon" title="Stop and close Spotify player" aria-label="Stop and close player" onClick={()=>{setLoaded(false);setOpen(false);anchor.current?.focus()}}><X size={20}/></button></header>
   <form className="spotify-form" onSubmit={e=>{e.preventDefault();load()}}><label>Spotify share link<input autoComplete="off" spellCheck={false} value={input} onChange={e=>setInput(e.target.value)} placeholder="Paste your Spotify link" maxLength={350}/></label><button type="submit" className="spotify-primary"><Link2 size={16}/>{native?"Save link":"Load player"}</button></form>
   {error&&<p className="spotify-error" role="alert">{error}</p>}
   {content&&loaded&&!native&&<iframe key={content.embed} src={content.embed} title="Official Spotify player" width="100%" height={content.kind==="track"||content.kind==="episode"?152:352} allow="encrypted-media; fullscreen; picture-in-picture" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox" referrerPolicy="no-referrer" loading="eager" className="spotify-player"/>}
   <div className="spotify-actions">{native?<><input ref={copyBox} className="spotify-copy-link" aria-label="Spotify link" readOnly value={content?.url??HOME}/><button onClick={()=>void copy()} className="spotify-secondary"><Copy size={15}/>Copy Spotify link</button></>:<a href={content?.url??HOME} target="_blank" rel="noopener noreferrer" className="spotify-secondary"><ExternalLink size={15}/>Open Spotify</a>}{content&&<button className="spotify-secondary" onClick={forget}><Trash2 size={15}/>Forget link</button>}</div>
   <p className="spotify-note">{native?"Open the link in the Spotify app or your browser for playback. The native journal does not host Spotify's player.":"Use your Spotify account in Spotify. Playback availability, previews, sign-in and subscription requirements are controlled by Spotify. Hide to keep the player loaded; close to stop it. No Spotify credentials are stored by SAAHO."}</p>
   <p className="spotify-note">Use Share → Copy link in Spotify. {note}</p>
  </section>,document.body)}
 </>
}
