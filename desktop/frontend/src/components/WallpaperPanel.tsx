import {useRef,useState,useSyncExternalStore} from "react";
import {Check,ImagePlus,Image,RotateCcw,Sun} from "lucide-react";
import {WALLPAPERS,SKINS,prepareWallpaper,themeStore} from "../store/themeStore";

export default function WallpaperPanel(){
 const a=useSyncExternalStore(themeStore.subscribe,themeStore.get);
 const picker=useRef<HTMLInputElement>(null);
 const [busy,setBusy]=useState(false),[status,setStatus]=useState(""),[error,setError]=useState(false);
 const image=themeStore.image();
 async function choose(file?:File){
  if(!file)return;
  setBusy(true);setStatus("");setError(false);
  try{const result=await prepareWallpaper(file);themeStore.setImage(result);setStatus("Background image saved on this device.")}
  catch(e){setError(true);setStatus(e instanceof Error?e.message:"Could not save your image.")}
  finally{setBusy(false);if(picker.current)picker.current.value=""}
 }
 return <section className="wallpaper-panel" aria-label="Journal background">
  <div className="wp-heading"><div><h3><Image size={19}/> Journal background</h3><p>Choose a built-in background or a photo from your device.</p></div></div>
  <div className="wp-preview" aria-label="Current background preview" style={{backgroundImage:a.wallpaper==="custom"&&image?'url("'+image+'")':WALLPAPERS.find(w=>w.id===a.wallpaper)?.preview}}>
    <div className="wp-preview-glass"><span className="wp-preview-icon">✦</span><div><strong>{SKINS.find(s=>s.id===a.skin)?.label}</strong><small>Background preview</small></div><span className="wp-preview-pill">SAAHO</span></div>
  </div>
  <div className="wp-presets" aria-label="Background presets">{WALLPAPERS.map(w=><button type="button" aria-pressed={a.wallpaper===w.id} className={a.wallpaper===w.id?"wp-selected":""} key={w.id} onClick={()=>{themeStore.set({wallpaper:w.id});setStatus("");setError(false)}}><span style={{background:w.preview}} className="wp-swatch">{a.wallpaper===w.id&&<Check size={18}/>}</span><span>{w.label}</span></button>)}</div>
  <div className="wp-actions">
    <input className="wp-file" ref={picker} type="file" accept="image/png,image/jpeg,image/webp" aria-label="Choose background image" onChange={e=>void choose(e.target.files?.[0])}/>
    <button className="wp-upload" disabled={busy} type="button" onClick={()=>picker.current?.click()}><ImagePlus size={17}/>{busy?"Preparing image…":"Choose image"}</button>
    {image&&a.wallpaper!=="custom"&&<button type="button" onClick={()=>themeStore.set({wallpaper:"custom"})}><Image size={16}/> Use saved photo</button>}
    <button type="button" onClick={()=>{try{themeStore.clearImage();setStatus("Default background restored.");setError(false)}catch{setStatus("Unable to remove the saved image.");setError(true)}}}><RotateCcw size={15}/> Reset background</button>
  </div>
  {a.wallpaper==="custom"&&<label className="wp-shade"><Sun size={17}/> Photo overlay <span>{a.photoShade}%</span><input type="range" min="0" max="80" step="1" aria-label="Photo overlay" value={a.photoShade} onChange={e=>themeStore.set({photoShade:Number(e.target.value)})}/></label>}
  <p className="wp-note">JPG, PNG or WebP · up to 20 MB. Photos are resized and stored locally; nothing is uploaded. Set separately on PC and phone.</p>
  {status&&<p role={error?"alert":"status"} className={error?"wp-error":"wp-ok"}>{status}</p>}
 </section>
}
