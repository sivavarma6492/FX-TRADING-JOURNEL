import type {DeepBucket} from "../../lib/api";
export function directionalStats(rows:DeepBucket[]|null){
 if(rows===null)return null;
 const long=rows.find(r=>/^long\b/i.test(r.label)),short=rows.find(r=>/^short\b/i.test(r.label));
 const buy=long?.trades??0,sell=short?.trades??0,total=buy+sell;
 return {long:{trades:buy,share:total?buy/total*100:null,net:long?.net??0,winRate:buy?long?.win_rate??null:null},
 short:{trades:sell,share:total?sell/total*100:null,net:short?.net??0,winRate:sell?short?.win_rate??null:null},
 total,bias:!total?"No closed trades":buy===sell?"Balanced":buy>sell?"Long-leaning":"Short-leaning"};
}
