import {applySurfaces,safeSurfaces,type SurfaceOverrides,type SurfaceKey,type SurfaceStyle} from "./surfacePalette";
import {CATEGORY_COLORS,METRIC_COLORS,applyClayPalette,safeColors,type ColorOverrides} from "./clayPalette";
/** Appearance settings are saved locally and applied before first paint. */
export type ThemeName = "dark" | "light";
export type AccentName = "emerald" | "sky" | "violet" | "amber" | "rose" | "blue" | "teal" | "lime" | "custom";
export type FontColorName = "default" | "white" | "lime" | "cyan" | "violet" | "amber" | "rose" | "custom";

export type SkinName = "premium" | "pro-dark" | "pro-light" | "classic" | "pastel" | "clean" | "aurora" | "prism" | "skyline" | "pearl" | "midnight" | "legacy" | "clay-3d" | "lavender-3d";
export const SKINS: { id: SkinName; label: string; hint: string; mode: ThemeName; accent: AccentName; colors: string[] }[] = [
 {id:"clay-3d",label:"Sculpted 3D · Lime",hint:"Ivory clay blocks, lime accents and dimensional controls",mode:"light",accent:"lime",colors:["#e5e6eb","#faf9f5","#bce51d"]},
 {id:"lavender-3d",label:"Sculpted 3D · Lavender",hint:"Soft violet clay, raised pastel cards and tactile controls",mode:"light",accent:"violet",colors:["#dcd4f2","#fdfaff","#8b5cf6"]},
 {id:"premium",label:"Premium Glass",hint:"Frosted white panels, restrained colours and grouped navigation",mode:"light",accent:"teal",colors:["#f5f7fa","#dfe9e9","#5e9794"]},
 {id:"pro-light",label:"Professional Light",hint:"Crisp, opaque surfaces and legible typography",mode:"light",accent:"teal",colors:["#fff","#e4e9ef","#437d82"]},
 {id:"pro-dark",label:"Professional Dark",hint:"Quiet charcoal and slate panels",mode:"dark",accent:"teal",colors:["#141c27","#273745","#559f9d"]},
 {id:"classic", label:"Classic Navy", hint:"Clear, solid cards from the previous journal",mode:"dark",accent:"blue",colors:["#0c1328","#17234b","#7253f3"]},
 {id:"pastel", label:"Pastel Clay", hint:"Full light clay layout with individually coloured pages and metric cards",mode:"light",accent:"violet",colors:["#f7eee8","#d8c9f3","#a68de1"]},
 {id:"clean", label:"Clean Glass", hint:"Clear frosted surfaces with individual colours for every card and page",mode:"light",accent:"sky",colors:["#e3f1f9","#c1d9f1","#d7c6ec"]},
 {id:"aurora", label:"Aurora Glass", hint:"Dreamy blue and purple light",mode:"dark",accent:"violet",colors:["#253366","#7358b7","#df9ac8"]},
 {id:"prism", label:"Prism 3D Glass", hint:"Iridescent rims and neon reflections",mode:"dark",accent:"violet",colors:["#0c1231","#2c2566","#e07dac"]},
 {id:"skyline",label:"Skyline Glass",hint:"Cool cyan, translucent navy and warm highlights",mode:"dark",accent:"sky",colors:["#102b47","#1b6a88","#f0b38a"]},
 {id:"pearl", label:"Pearl Glass", hint:"Original light liquid glass",mode:"light",accent:"violet",colors:["#f1dfd1","#c9cbd5","#859bab"]},
 {id:"legacy", label:"Legacy Classic · 5.5.1",hint:"Original navy layout, neon icons and blue-violet navigation",mode:"dark",accent:"emerald",colors:["#11182b","#111d43","#6d4df0"]},
 {id:"midnight", label:"Midnight Glass",hint:"Graphite frosted panels",mode:"dark",accent:"violet",colors:["#1a2034","#39445f","#8874bd"]},
];
export const FONT_SIZE_MIN=85, FONT_SIZE_MAX=140, FONT_SIZE_STEP=5;
export const THEMES: { id: ThemeName; label: string; hint: string }[] = [
  { id: "light", label: "Pearl glass", hint: "Light frosted glass, warm highlights and iridescent colour" },
  { id: "dark", label: "Midnight glass", hint: "Deep translucent graphite and violet for low-light use" },
];
export const ACCENTS: { id: AccentName; label: string; color: string }[] = [
  { id: "emerald", label: "Emerald", color: "#10b981" },
  { id: "sky", label: "Sky", color: "#0ea5e9" },
  { id: "violet", label: "Violet", color: "#8b5cf6" },
  { id: "amber", label: "Amber", color: "#f59e0b" },
  { id: "rose", label: "Rose", color: "#e879a0" },
  { id: "blue", label: "Royal blue", color: "#5876ea" },
  { id: "teal", label: "Teal", color: "#14b8a6" },
  { id: "lime", label: "Lime", color: "#b5dd19" },
];

export const FONT_COLORS: { id: FontColorName; label: string; color: string }[] = [
  { id: "default", label: "Default", color: "#e2e8f0" },
  { id: "white", label: "White", color: "#ffffff" },
  { id: "lime", label: "Lime", color: "#bef264" },
  { id: "cyan", label: "Cyan", color: "#67e8f9" },
  { id: "violet", label: "Violet", color: "#c4b5fd" },
  { id: "amber", label: "Amber", color: "#fcd34d" },
  { id: "rose", label: "Rose", color: "#f9a8d4" },
];
const KEY = "sivaaho.appearance";
const IMAGE_KEY = "sivaaho.wallpaper.v1";
export type WallpaperName = "theme" | "pearl" | "aurora" | "ocean" | "dusk" | "custom";
export const WALLPAPERS: {id: Exclude<WallpaperName,"custom">; label: string; preview:string}[] = [
  {id:"theme",label:"Theme default",preview:"linear-gradient(135deg,#252e58,#8376c4,#cedff2)"},
  {id:"pearl",label:"Pearl",preview:"linear-gradient(125deg,#f4dfcf 0%,#c8c9d5 49%,#8ca0b5 74%,#f1d8cc)"},
 {id:"aurora",label:"Aurora",preview:"linear-gradient(125deg,#e3e6fe 0%,#b8a1e7 45%,#8bcbd7 78%,#fef1c7)"},
  {id:"ocean",label:"Ocean",preview:"linear-gradient(125deg,#f3eee2 0%,#a5d9d9 44%,#789fc5 80%,#d3ccea)"},
  {id:"dusk",label:"Dusk",preview:"linear-gradient(125deg,#ffd5bb 0%,#e9b7cf 37%,#a5a4dc 72%,#7186aa)"},
];
function imageRead():string {
  try {const v=localStorage.getItem(IMAGE_KEY)||"";return /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v)&&v.length<2200000?v:"";}catch{return ""}
}
let imageData=imageRead();
export async function prepareWallpaper(file:File,maxDimension=1920):Promise<string> {
  if(!["image/jpeg","image/png","image/webp"].includes(file.type)) throw new Error("Choose a JPG, PNG or WebP image.");
  if(file.size>20_000_000)throw new Error("Please choose an image smaller than 20 MB.");
  const reader=new FileReader();
  const source=await new Promise<string>((resolve,reject)=>{reader.onerror=()=>reject(new Error("Image could not be read."));reader.onload=()=>resolve(String(reader.result));reader.readAsDataURL(file)});
  const img=new Image();img.src=source;
  await new Promise<void>((resolve,reject)=>{if(img.complete&&img.naturalWidth){resolve();return;}img.onload=()=>resolve();img.onerror=()=>reject(new Error("This image could not be decoded."))});
  if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>80_000_000)throw new Error("Image dimensions are too large.");
  const scale=Math.min(1,maxDimension/Math.max(img.naturalWidth,img.naturalHeight));
  const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
  const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Image processing is unavailable.");
  ctx.fillStyle="#d9d5d5";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
  const result=canvas.toDataURL("image/jpeg",.82);
  if(!result.startsWith("data:image/jpeg;base64,")||result.length>2100000)throw new Error("Image could not be saved. Try a smaller file.");
  return result;
}
export type GlassName = "liquid" | "rich" | "subtle" | "solid";
export const GLASS: { id: GlassName; label: string; hint: string }[] = [
  { id: "liquid", label: "Liquid glass", hint: "Glossy cards, bright rims and vivid colour" },
  { id: "rich", label: "Rich glass", hint: "Frosted panels over soft colour glow" },
  { id: "subtle", label: "Subtle", hint: "Lighter blur and calmer background" },
  { id: "solid", label: "Solid", hint: "No blur, best for slower computers" },
];
export interface Appearance {
  surfaceColors: SurfaceOverrides; density: "compact"|"comfortable"; sidebarStyle:"full"|"rail"; cardColor:string; glassRelease: 1; studioRelease: 2; clayRelease: 1; categoryColors: ColorOverrides; metricColors: ColorOverrides; skin: SkinName; wallpaper: WallpaperName; photoShade: number;
  theme: ThemeName; accent: AccentName; glass: GlassName; fontColor: FontColorName; boldLabels: boolean;
  profileName: string; profileTitle: string; opacity: number; radius: number; blur: number; glow: boolean;
  motion: boolean; premiumMotion: boolean; kineticMode:"cinematic"|"subtle"; fontSize: number; spacing: number; customAccent: string; customFont: string; welcome: boolean; avatar: string;
}
const clamp=(v:unknown,lo:number,hi:number,fallback:number)=>typeof v==="number"&&Number.isFinite(v)?Math.min(hi,Math.max(lo,v)):fallback;
const hex=(v:unknown,fallback:string)=>typeof v==="string"&&/^#[0-9a-fA-F]{6}$/.test(v)?v:fallback;
const avatarOK=(v:unknown):v is string=>typeof v==="string"&&v.length<=300000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v);
function defaults(skin:SkinName): Partial<Appearance> {
  const p=SKINS.find(s=>s.id===skin)!;
  const clear=skin==="classic"||skin==="pastel"||skin==="pro-light"||skin==="pro-dark"||skin==="clay-3d"||skin==="lavender-3d";
  return {skin, density:"comfortable", sidebarStyle:"full",cardColor:"", theme:p.mode,accent:p.accent,wallpaper:"theme",glass:skin==="legacy"?"rich":clear?"solid":"liquid",
    opacity:clear?100:skin==="clean"?84:86,radius:skin==="legacy"?20:skin==="classic"?14:skin==="pastel"?23:22,blur:skin==="legacy"?18:clear?0:skin==="clean"?24:20,
    glow:skin==="legacy"||skin==="prism"||skin==="skyline"||skin==="aurora",motion:false,premiumMotion:true,kineticMode:"cinematic",fontColor:"default",fontSize:100,spacing:14,photoShade:55,boldLabels:false};
}
function read(): Appearance {
  let v:any={};
  try { v=JSON.parse(localStorage.getItem(KEY)??"{}")||{}; } catch {}
  const upgraded=v.studioRelease===2;
  const clay=v.clayRelease===1;
  const skin:SkinName=clay&&SKINS.some(p=>p.id===v.skin)?v.skin:"clean";
  const d=defaults(skin) as Appearance;
  return {...d,density:v.density==="compact"?"compact":"comfortable",sidebarStyle:v.sidebarStyle==="rail"?"rail":"full",cardColor:hex(v.cardColor,""),surfaceColors:safeSurfaces(v.surfaceColors),glassRelease:1,studioRelease:2,clayRelease:1,categoryColors:safeColors(v.categoryColors,CATEGORY_COLORS),metricColors:safeColors(v.metricColors,METRIC_COLORS),
    wallpaper:clay&&(v.wallpaper==="custom"&&imageData||WALLPAPERS.some(w=>w.id===v.wallpaper))?v.wallpaper:"theme",
    theme:clay&&(v.theme==="light"||v.theme==="dark")?v.theme:d.theme,
    accent:clay&&(v.accent==="custom"||ACCENTS.some(c=>c.id===v.accent))?v.accent:d.accent,
    fontColor:clay&&(v.fontColor==="custom"||FONT_COLORS.some(c=>c.id===v.fontColor))?v.fontColor:"default",
    glass:clay&&GLASS.some(g=>g.id===v.glass)?v.glass:d.glass,
    opacity:clay?clamp(v.opacity,70,100,d.opacity):d.opacity,radius:clay?clamp(v.radius,4,30,d.radius):d.radius,
    blur:clay?clamp(v.blur,0,32,d.blur):d.blur,fontSize:upgraded?clamp(v.fontSize,FONT_SIZE_MIN,FONT_SIZE_MAX,100):100,
    spacing:upgraded?clamp(v.spacing,8,24,14):14,photoShade:upgraded?clamp(v.photoShade,0,80,55):55,
    glow:clay?v.glow===true:d.glow,motion:upgraded&&v.motion===true,premiumMotion:v.premiumMotion!==false,kineticMode:v.kineticMode==="subtle"?"subtle":"cinematic",boldLabels:upgraded&&v.boldLabels===true,
    profileName:typeof v.profileName==="string"&&v.profileName.trim()?v.profileName.slice(0,40):"Siva Saaho",
    profileTitle:typeof v.profileTitle==="string"&&v.profileTitle.trim()?v.profileTitle.slice(0,40):"Pro Trader",
    customAccent:hex(v.customAccent,"#7759db"),customFont:hex(v.customFont,"#d6e3f7"),
    welcome:clay?v.welcome!==false:skin!=="classic",avatar:avatarOK(v.avatar)?v.avatar:"",
  };
}

let current = read();
const listeners = new Set<() => void>();

function apply(a: Appearance) {
  const root=document.documentElement;
  applyClayPalette(root,a.categoryColors,a.metricColors);
  applySurfaces(root,a.surfaceColors,a.theme);
  root.dataset.density=a.density;root.dataset.sidebarStyle=a.sidebarStyle;
  root.dataset.skin=a.skin;root.dataset.glow=String(a.glow);root.dataset.motion=String(a.motion);root.dataset.premiumMotion=String(a.premiumMotion);root.dataset.kineticMode=a.kineticMode;
  root.style.setProperty("--panel-alpha",String(a.glass==="solid"?1:a.opacity/100));
  root.style.setProperty("--studio-radius",a.radius+"px");
  root.style.setProperty("--studio-blur",(a.glass==="solid"?0:a.blur)+"px");
  root.style.setProperty("--studio-spacing",a.spacing+"px");
  root.style.fontSize=a.fontSize+"%";
  root.style.setProperty("--font-scale",String(a.fontSize/100));
  root.dataset.fontLarge=String(a.fontSize>110);
  const rgb=(color:string)=>[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
  // Keep selected colors readable by bringing low-contrast choices toward the theme foreground.
  const readable=(c:number[],light:boolean)=>{
    const blend=(t:number)=>c.map(x=>Math.round(x*(1-t)+(light?20:250)*t));
    const lum=(x:number[])=>x.map(y=>y/255).map(y=>y<=.04045?y/12.92:((y+.055)/1.055)**2.4).reduce((v,y,i)=>v+[.2126,.7152,.0722][i]*y,0);
    const bg=light ? .86 : .05;
    for(let t=0;t<=1.001;t+=.05){const b=blend(t),l=lum(b);if((Math.max(l,bg)+.05)/(Math.min(l,bg)+.05)>=4.5)return b.join(" ");}
    return light?"20 20 20":"250 250 250";
  };
  const accent=rgb(a.accent==="custom"?a.customAccent:ACCENTS.find(c=>c.id===a.accent)!.color);
  root.style.setProperty("--accent",accent.join(" "));
  root.style.setProperty("--accent-soft",readable(accent,a.theme==="light"));
  root.style.setProperty("--accent-button",readable(accent,true));
  if(a.cardColor){const v=rgb(a.cardColor);const dark=a.theme==="dark";const base=dark?[28,38,49]:[248,250,252]; const c=v.map((x,i)=>Math.round(base[i]*.78+x*.22));root.style.setProperty("--pro-custom-card",c.join(" "));}else root.style.removeProperty("--pro-custom-card");
  const custom=a.fontColor==="custom"?a.customFont:FONT_COLORS.find(c=>c.id===a.fontColor)?.color||"#e2e8f0";
  if(a.fontColor!=="default") root.style.setProperty("--studio-font",readable(rgb(custom),a.theme==="light"));
  else root.style.removeProperty("--studio-font");
  root.dataset.theme = a.theme;
  document.documentElement.dataset.accent = a.accent;
  document.documentElement.dataset.glass = a.glass;
  document.documentElement.dataset.fontColor = a.fontColor;
  document.documentElement.dataset.boldLabels = String(a.boldLabels);
  document.documentElement.style.colorScheme = a.theme;
  document.documentElement.dataset.wallpaper = a.wallpaper;
  document.documentElement.style.setProperty("--photo-shade",String(a.photoShade/100));
  if(a.wallpaper==="custom"&&imageData)document.documentElement.style.setProperty("--wallpaper-image", 'url("'+imageData+'")');
  else document.documentElement.style.removeProperty("--wallpaper-image");
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content",a.theme==="light"?"#e0dadb":"#252c3d");
}

export const themeStore = {
  get: () => current,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  init: () => {apply(current);try{localStorage.setItem(KEY,JSON.stringify(current))}catch{/* storage unavailable */}},
  image: () => imageData,
  setImage(data:string) {
    if(!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(data)||data.length>2100000)throw new Error("Invalid wallpaper format.");
    try{localStorage.setItem(IMAGE_KEY,data)}catch{throw new Error("Not enough device storage to save the image. Try a smaller image.")}
    imageData=data;this.set({wallpaper:"custom"});
  },
  clearImage() {
    localStorage.removeItem(IMAGE_KEY);imageData="";this.set({wallpaper:"theme"});
  },
  set(patch: Partial<Appearance>) {
    current = { ...current, ...patch };
    current.fontSize=clamp(current.fontSize,FONT_SIZE_MIN,FONT_SIZE_MAX,100);
    current.surfaceColors=safeSurfaces(current.surfaceColors);
    current.categoryColors=safeColors(current.categoryColors,CATEGORY_COLORS);current.metricColors=safeColors(current.metricColors,METRIC_COLORS);
    apply(current);
    try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* private mode */ }
    listeners.forEach((l) => l());
  },
  setSurface(key:SurfaceKey,style:SurfaceStyle) { this.set({surfaceColors:{...current.surfaceColors,[key]:style}}); },
  resetSurface(key:SurfaceKey) { const next={...current.surfaceColors};delete next[key];this.set({surfaceColors:next}); },
  setFontSize(size:number) { this.set({fontSize:clamp(size,FONT_SIZE_MIN,FONT_SIZE_MAX,100)}); },
  chooseSkin(skin:SkinName) {
    this.set({...defaults(skin),wallpaper:current.wallpaper,photoShade:current.photoShade,premiumMotion:current.premiumMotion,kineticMode:current.kineticMode,fontSize:current.fontSize,fontColor:current.fontColor,boldLabels:current.boldLabels,welcome:skin==="legacy"?false:skin==="pastel"||skin==="clean"||skin==="clay-3d"||skin==="lavender-3d"?true:current.welcome});
  },
  resetAppearance() { this.set({...defaults("clean"),surfaceColors:{},categoryColors:{},metricColors:{},customAccent:"#7759db",customFont:"#d6e3f7",wallpaper:"theme"}); },
  toggle() { this.chooseSkin(current.theme==="dark"?"pastel":"classic"); },
  setAvatar(data:string) {
    if(!avatarOK(data))throw new Error("Avatar image is too large.");
    this.set({avatar:data});
  },
};
