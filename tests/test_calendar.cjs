// Isolated synthetic parser fixtures only. No real news or price series.
const assert=require("node:assert/strict");
const {parseCalendar,filterCalendar}=require(process.argv[2]);
const data=parseCalendar(JSON.stringify([
 {title:"Test event B",country:"USD",date:"2026-01-01T13:30:00+00:00",impact:"High",forecast:"fixture"},
 {title:"Test event A",country:"EUR",date:"2026-01-01T10:00:00+00:00",impact:"Medium"}
]));
assert.equal(data[0].currency,"EUR");
assert.equal(filterCalendar(data,"USD","high",false,0).length,1);
assert.equal(filterCalendar(data,"all","all",true,Date.parse("2026-01-01T11:00:00Z")).length,1);
assert.equal(filterCalendar(data,"EUR","all",false,0)[0].actual,"");
assert.throws(()=>parseCalendar(JSON.stringify([{title:"Invalid",country:"USD",date:"2026-01-01T13:30:00"}])));
assert.throws(()=>parseCalendar("{}"));
console.log("PASS calendar sorting, explicit timezone, missing figures, impact/currency and upcoming filters.");
