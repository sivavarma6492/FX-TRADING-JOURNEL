/** Optional layout-area colours. Theme tokens, category tints, and journal data stay separate. */
export const SURFACES = {
 sidebar: {label:"Sidebar background",hint:"The full sidebar behind your account and navigation. On a phone, this colours the bottom navigation bar."},
 workspace:{label:"Main workspace background",hint:"The canvas behind journal content. Lower opacity reveals the selected wallpaper."},
 toolbar:{label:"Top toolbar",hint:"The header containing search, pairing, appearance and profile controls."},
 navigation:{label:"Navigation buttons",hint:"Uniform menu fill. Reset this area to restore individual category colours."},
 selection:{label:"Selected menu highlight",hint:"The active page only, independently of other navigation buttons."}
} as const;
export type SurfaceKey=keyof typeof SURFACES;
export type SurfaceStyle={start:string;end:string;gradient:boolean;opacity:number;angle:number};
export type SurfaceOverrides=Partial<Record<SurfaceKey,SurfaceStyle>>;
export const SURFACE_KEYS=Object.keys(SURFACES) as SurfaceKey[];
const validHex=(s:unknown):s is string=>typeof s==="string"&&/^#[0-9a-fA-F]{6}$/.test(s);
function finite(v:unknown,min:number,max:number,fallback:number){return typeof v==="number"&&Number.isFinite(v)?Math.round(Math.min(max,Math.max(min,v))):fallback;}
export function safeSurfaces(value:unknown):SurfaceOverrides{
 const out:SurfaceOverrides={};
 if(!value||typeof value!=="object")return out;
 const candidate=value as Record<string,unknown>;
 for(const key of SURFACE_KEYS){
  const raw=candidate[key];if(!raw||typeof raw!=="object")continue;
  const x=raw as Record<string,unknown>;
  if(!validHex(x.start)||!validHex(x.end))continue;
  out[key]={start:x.start.toLowerCase(),end:x.end.toLowerCase(),gradient:x.gradient===true,opacity:finite(x.opacity,45,100,90),angle:finite(x.angle,0,360,145)};
 }
 return out;
}
const lightDefaults:Record<SurfaceKey,[string,string]>={
 sidebar:["#ffffff","#d7e2ef"],workspace:["#f6fbff","#dbe9f6"],toolbar:["#ffffff","#e6f3fa"],
 navigation:["#e3e9f5","#c5d7ee"],selection:["#c3d3f5","#aa93dc"]
};
const darkDefaults:Record<SurfaceKey,[string,string]>={
 sidebar:["#151d35","#202945"],workspace:["#0b1024","#1c294c"],toolbar:["#141d3b","#27254e"],
 navigation:["#192440","#26375d"],selection:["#2546a8","#5036a0"]
};
export function defaultSurface(key:SurfaceKey,skin:string,theme:"dark"|"light"):SurfaceStyle{
 let pair=(theme==="light"?lightDefaults:darkDefaults)[key];
 if(skin==="pastel"){
  const clay:Record<SurfaceKey,[string,string]>={sidebar:["#d2c0f0","#b29add"],workspace:["#fffaf5","#f7eee8"],toolbar:["#fff9f4","#f2e6ee"],navigation:["#f5edf7","#dcd0ef"],selection:["#fffdf7","#d7c4f1"]};
  if(theme==="light")pair=clay[key];
 }
 if(theme==="light"&&(skin==="clay-3d"||skin==="lavender-3d")){
  const lavender=skin==="lavender-3d";
  const sculpt:Record<SurfaceKey,[string,string]>={sidebar:lavender?["#f2eaff","#d8c6f1"]:["#ffffff","#e9e8e5"],workspace:lavender?["#f8f4fe","#ddd5f0"]:["#f4f4f2","#dedfe5"],toolbar:["#ffffff","#eae8ef"],navigation:["#ffffff","#e8e6e9"],selection:lavender?["#c6a9ff","#a991f5"]:["#e2f874","#b6dd1d"]};
  pair=sculpt[key];
 }
 return {start:pair[0],end:pair[1],gradient:true,opacity:90,angle:145};
}
type RGB=[number,number,number];
const rgb=(hex:string):RGB=>[parseInt(hex.slice(1,3),16),parseInt(hex.slice(3,5),16),parseInt(hex.slice(5,7),16)];
const blend=(a:RGB,b:RGB,t:number):RGB=>a.map((n,i)=>Math.round(n*(1-t)+b[i]*t)) as RGB;
const luminance=(v:RGB)=>v.map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((sum,n,i)=>sum+n*[.2126,.7152,.0722][i],0);
export function contrast(a:RGB,b:RGB){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
const asHex=(v:RGB)=>"#"+v.map(n=>n.toString(16).padStart(2,"0")).join("");
/** Keep established light/dark text colours readable. Exact colour is retained when it passes. */
export function surfacePaint(style:SurfaceStyle,theme:"light"|"dark"){
 const light=theme==="light";
 const base:RGB=light?[247,246,251]:[11,16,34];
 const foreground:RGB=light?[39,49,70]:[238,242,250];
 const muted:RGB=light?[69,80,98]:[177,190,210];
 function adjusted(c:RGB):RGB{
  // Check both endpoint colours and their composited equivalents on the theme canvas.
  for(let i=0;i<=100;i++){
   const candidate=blend(c,base,i/100);
   const composed=blend(base,candidate,style.opacity/100);
   if(contrast(candidate,muted)>=4.5&&contrast(composed,muted)>=4.5)return candidate;
  }
  return base;
 }
 let start=adjusted(rgb(style.start));
 let end=style.gradient?adjusted(rgb(style.end)):start;
 // Contrast at the two endpoints is not enough: differently coloured stops
 // can make the middle darker than either endpoint. Test the whole gradient
 // and blend only as much as necessary toward the theme canvas.
 const pass=(x:RGB,y:RGB)=>Array.from({length:21},(_,i)=>blend(x,y,i/20)).every(c=>
  contrast(c,muted)>=4.52&&contrast(blend(base,c,style.opacity/100),muted)>=4.52);
 for(let i=0;i<=100;i++){
  const x=blend(start,base,i/100),y=blend(end,base,i/100);
  if(pass(x,y)){start=x;end=y;break;}
 }
 const a=style.opacity/100;
 const rgba=(c:RGB)=>"rgba("+c.join(",")+","+a+")";
 return {
  fill:"linear-gradient("+style.angle+"deg,"+rgba(start)+","+rgba(end)+")",
  ink:asHex(foreground),muted:asHex(muted),base:asHex(base),
  adjustedStart:asHex(start),adjustedEnd:asHex(end),
  rawStart:style.start,rawEnd:style.gradient?style.end:style.start
 };
}
export function applySurfaces(root:HTMLElement,values:SurfaceOverrides,theme:"light"|"dark"){
 for(const key of SURFACE_KEYS){
  const style=values[key];
  const attr="surface"+key[0].toUpperCase()+key.slice(1);
  root.dataset[attr]=String(!!style);
  if(style){
   const p=surfacePaint(style,theme);
   root.style.setProperty("--surface-"+key+"-fill",p.fill);
   root.style.setProperty("--surface-"+key+"-ink",p.ink);
   root.style.setProperty("--surface-"+key+"-muted",p.muted);
  }else{
   for(const token of ["fill","ink","muted"])root.style.removeProperty("--surface-"+key+"-"+token);
  }
 }
}
