/** Accept only Spotify content links; discard tracking query, fragments and credentials. */
export type SpotifyContent={kind:string;id:string;url:string;embed:string};
const types=new Set(["playlist","track","album","episode","show","artist"]);
export function parseSpotify(value:string):SpotifyContent|null{
 let parts:string[];
 const v=value.trim();
 if(v.startsWith("spotify:"))parts=v.split(":").slice(1);
 else {
  try{
   const u=new URL(v);
   if(u.protocol!=="https:"||u.hostname!=="open.spotify.com"||u.port||u.username||u.password)return null;
   parts=u.pathname.split("/").filter(Boolean);
   if(/^intl-[a-z]{2}(?:-[a-z]{2})?$/i.test(parts[0]??""))parts.shift();
   if(parts[0]==="embed")parts.shift();
  }catch{return null}
 }
 if(parts.length!==2||!types.has(parts[0])||!/^[A-Za-z0-9]{22}$/.test(parts[1]))return null;
 const [kind,id]=parts;
 return {kind,id,url:"https://open.spotify.com/"+kind+"/"+id,embed:"https://open.spotify.com/embed/"+kind+"/"+id};
}
