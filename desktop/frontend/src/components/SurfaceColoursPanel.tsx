import {useState,useSyncExternalStore,type CSSProperties} from "react";
import {Check,RotateCcw,PanelsTopLeft,PanelLeft,LayoutDashboard,PanelTop,MousePointer2,Menu} from "lucide-react";
import {themeStore} from "../store/themeStore";
import {SURFACES,SURFACE_KEYS,defaultSurface,surfacePaint,type SurfaceKey,type SurfaceStyle} from "../store/surfacePalette";

const ICONS={sidebar:PanelLeft,workspace:LayoutDashboard,toolbar:PanelTop,navigation:Menu,selection:MousePointer2};
const SWATCHES=["#d5b7f4","#85cdd8","#81d1ad","#f9cc9a","#e9adc2","#96b0ed","#192b4d","#f8f7f4"];
export default function SurfaceColoursPanel(){
 const a=useSyncExternalStore(themeStore.subscribe,themeStore.get);
 const [selected,setSelected]=useState<SurfaceKey>("sidebar");
 const values=a.surfaceColors;
 const override=values[selected];
 const current=override||defaultSurface(selected,a.skin,a.theme);
 const paint=surfacePaint(current,a.theme);
 const customPaint=(key:SurfaceKey)=>{
   const style=values[key]||defaultSurface(key,a.skin,a.theme);
   const p=surfacePaint(style,a.theme);
   return {backgroundImage:p.fill,color:p.ink,"--preview-muted":p.muted} as CSSProperties;
 };
 function update(patch:Partial<SurfaceStyle>){themeStore.setSurface(selected,{...current,...patch});}
 const reset=()=>themeStore.resetSurface(selected);
 return <section className="studio-group surface-studio mt-4" aria-label="Interface colours">
  <div className="surface-heading">
   <div><h3 className="font-extrabold text-title flex items-center gap-2"><PanelsTopLeft size={19}/> Interface colours</h3><p className="studio-hint">Change individual backgrounds without switching themes. Changes appear immediately.</p></div>
   <button type="button" className="studio-action" disabled={!Object.keys(values).length} onClick={()=>themeStore.set({surfaceColors:{}})}><RotateCcw size={15}/> Reset all areas</button>
  </div>
  <div className="surface-area-tabs" role="group" aria-label="Select interface area">
   {SURFACE_KEYS.map(key=>{
     const Icon=ICONS[key];return <button key={key} type="button" aria-pressed={selected===key} onClick={()=>setSelected(key)} className="surface-area-tab">
       <span className="surface-area-icon" style={customPaint(key)}><Icon size={20}/></span>
       <strong>{SURFACES[key].label}</strong>
       <small>{values[key]?"Custom":"Theme default"}{values[key]&&<Check size={12}/>}</small>
     </button>;
   })}
  </div>
  <div className="surface-workbench">
   <div className="surface-editor">
    <div className="surface-editor-heading"><div><h4 className="font-bold text-title">{SURFACES[selected].label}</h4><p className="studio-hint">{SURFACES[selected].hint}</p></div><button type="button" className="studio-action" disabled={!override} onClick={reset}><RotateCcw size={14}/> Reset area</button></div>
    <label className="studio-tog surface-toggle"><span>Use custom colours</span><input type="checkbox" checked={!!override} onChange={e=>e.target.checked?update({}):reset()}/></label>
    <div className="surface-mode range-switch" role="group" aria-label="Background style">
      <button type="button" aria-pressed={!current.gradient} onClick={()=>update({gradient:false})}>Solid colour</button>
      <button type="button" aria-pressed={current.gradient} onClick={()=>update({gradient:true})}>Gradient</button>
    </div>
    <div className="surface-colour-inputs">
      <label><span>{current.gradient?"Start colour":"Background colour"}</span><span className="surface-picker"><input type="color" aria-label={SURFACES[selected].label+" start colour"} value={current.start} onChange={e=>update({start:e.target.value})}/><span>{current.start.toUpperCase()}</span></span></label>
      {current.gradient&&<label><span>End colour</span><span className="surface-picker"><input type="color" aria-label={SURFACES[selected].label+" end colour"} value={current.end} onChange={e=>update({end:e.target.value})}/><span>{current.end.toUpperCase()}</span></span></label>}
    </div>
    <div className="surface-swatches" role="group" aria-label="Quick background colours">
     {SWATCHES.map(c=><button key={c} type="button" aria-label={"Set background colour "+c} title={c} style={{background:c}} onClick={()=>update({start:c,...(!current.gradient?{end:c}:{})})} aria-pressed={current.start===c}/>)}
    </div>
    <label className="studio-slider"><span>Background opacity</span><strong>{current.opacity}%</strong><input type="range" aria-label={SURFACES[selected].label+" opacity"} min={45} max={100} value={current.opacity} onChange={e=>update({opacity:Number(e.target.value)})}/></label>
    {current.gradient&&<label className="studio-slider"><span>Gradient direction</span><strong>{current.angle}°</strong><input type="range" aria-label={SURFACES[selected].label+" gradient direction"} min={0} max={360} step={5} value={current.angle} onChange={e=>update({angle:Number(e.target.value)})}/></label>}
    <div className="surface-swatch-detail" style={{backgroundColor:paint.base,backgroundImage:paint.fill,color:paint.ink}}>Applied colour preview <strong>{paint.adjustedStart.toUpperCase()}{current.gradient?" / "+paint.adjustedEnd.toUpperCase():""}</strong></div>
    <p className="studio-hint">Colours may be lightened or darkened for readable text. Wallpaper and glass blur can affect the final tint.</p>
   </div>
   <div className="surface-preview-area">
    <div className="surface-preview-header"><h4 className="font-bold text-title">Layout preview</h4><span className="studio-hint">{a.theme==="light"?"Light":"Dark"} theme</span></div>
    <div className="surface-mini" style={{backgroundColor:paint.base}}>
      <div className="surface-mini-side" style={customPaint("sidebar")}>
       <div className="surface-mini-brand">SAAHO</div>
       <div className="surface-mini-nav" style={customPaint("navigation")}><LayoutDashboard size={13}/> Dashboard</div>
       <div className="surface-mini-nav" style={customPaint("selection")}><PanelLeft size={13}/> Trade journal</div>
       <div className="surface-mini-nav" style={customPaint("navigation")}><Menu size={13}/> Appearance</div>
      </div>
      <div className="surface-mini-main" style={customPaint("workspace")}>
       <div className="surface-mini-top" style={customPaint("toolbar")}><span>Search journal</span><span>●</span></div>
       <strong className="surface-mini-title">Account overview</strong>
       <div className="surface-mini-cards"><div>Balance<span>Equity</span></div><div>Risk<span>Performance</span></div></div>
       <div className="surface-mini-sheet">Trading journal<div/><div/><div/></div>
      </div>
    </div>
    <p className="studio-hint">Preview illustrates layout colours. Your real journal and your data remain unchanged.</p>
   </div>
  </div>
 </section>;
}
