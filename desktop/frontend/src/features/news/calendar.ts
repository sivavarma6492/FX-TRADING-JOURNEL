// Read only a user-selected, official weekly JSON export. No scraping or network copy.
export type CalendarEvent={title:string;currency:string;date:number;impact:string;actual:string;forecast:string;previous:string};
const field=(v:unknown,max=160):string=>typeof v==="string"?v.trim().slice(0,max):typeof v==="number"&&Number.isFinite(v)?String(v):"";
export function parseCalendar(text:string):CalendarEvent[]{
  const raw:unknown=JSON.parse(text.replace(/^\uFEFF/,""));
  if(!Array.isArray(raw)||raw.length>10000)throw new Error("Choose the weekly JSON calendar exported from Forex Factory.");
  const events:CalendarEvent[]=[];
  for(const row of raw){
    if(!row||typeof row!=="object"||Array.isArray(row))throw new Error("The selected calendar contains an invalid event.");
    const r=row as Record<string,unknown>,title=field(r.title,240),currency=field(r.country??r.currency,12).toUpperCase(),date=field(r.date,80);
    // Require a date with an explicit timezone. Do not guess event times or zones.
    const time=/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)$/.test(date)?Date.parse(date):NaN;
    if(!title||!currency||!Number.isFinite(time))throw new Error("One or more events have no valid title, currency or timezone-aware date. Download a fresh weekly JSON export.");
    events.push({title,currency,date:time,impact:field(r.impact,32)||"Unspecified",actual:field(r.actual),forecast:field(r.forecast),previous:field(r.previous)});
  }
  return events.sort((a,b)=>a.date-b.date);
}
export function filterCalendar(events:CalendarEvent[],currency:string,impact:string,upcoming:boolean,now:number){
  return events.filter(e=>(currency==="all"||e.currency===currency)&&(impact==="all"||e.impact.toLowerCase()===impact)&&(!upcoming||e.date>=now));
}
