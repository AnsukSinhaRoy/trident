// Derived analytics only; the original performance calculations and archive are unchanged.
// A one-sided, robust scale rule; never excludes losses or changes original records.
const MAD_SCALE = 1.4826, CUTOFF = 3;
const medianOf = xs => { if(!xs.length)return null; const a=[...xs].sort((x,y)=>x-y); return (a[Math.floor((a.length-1)/2)]+a[Math.ceil((a.length-1)/2)])/2; };
const meanOf = xs => xs.length?sum(xs)/xs.length:null;
function tradeStats(trades){
  const values=trades.map(t=>cents(t.net)), wins=values.filter(x=>x>0), losses=values.filter(x=>x<0), n=values.length;
  const rupees=x=>x===null?null:x/100;
  const pWin=n?wins.length/n:null,pLoss=n?losses.length/n:null;
  const meanWin=rupees(meanOf(wins)),meanLoss=rupees(meanOf(losses));
  return {n,wins:wins.length,losses:losses.length,flat:n-wins.length-losses.length,pWin,pLoss,meanWin,meanLoss,
    median:rupees(medianOf(values)),medianWin:rupees(medianOf(wins)),medianLoss:rupees(medianOf(losses)),
    expectancy:n?pWin*(meanWin??0)+pLoss*(meanLoss??0):null,net:sum(values)/100};
}
const sum = xs => xs.reduce((a,b)=>a+b,0);
const cents = n => Math.round(n*100);
const dateFormat = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'});
const entryDay = epoch => { const p=Object.fromEntries(dateFormat.formatToParts(new Date(epoch*1000)).map(x=>[x.type,x.value])); return `${p.year}-${p.month}-${p.day}`; };
function dte(t) {
  if(typeof t.expiry !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(t.expiry) || !Number.isFinite(t.entry)) return null;
  const e=Date.parse(t.expiry); if(!Number.isFinite(e) || new Date(e).toISOString().slice(0,10)!==t.expiry) return null;
  const days=(e-Date.parse(entryDay(t.entry)))/86400000; return Number.isInteger(days)&&days>=0?days:null;
}
function group(trades,bins,measure){return bins.map(([label,min,max])=>{const ts=trades.filter(t=>{const x=measure(t);return x!==null&&x>=min&&x<max;}); const net=sum(ts.map(t=>cents(t.net)))/100; return {label,count:ts.length,net,winRate:ts.length?ts.filter(t=>t.net>0).length/ts.length:null,mean:ts.length?net/ts.length:null};});}
export function researchMetrics(profile){
  const values=profile.trades.map(t=>cents(t.net));
  const center=medianOf(values),mad=center===null?null:medianOf(values.map(x=>Math.abs(x-center)));
  const threshold=mad>0?center+CUTOFF*MAD_SCALE*mad:null;
  const isOutlier=t=>threshold!==null&&cents(t.net)>0&&cents(t.net)>threshold;
  const excluded=profile.trades.filter(isOutlier).sort((a,b)=>b.net-a.net);
  const retained=profile.trades.filter(t=>!isOutlier(t));
  const fullStats=tradeStats(profile.trades),adjustedStats=tradeStats(retained);
  const byDay=new Map(profile.daily.map(d=>[d.day,{net:0,removed:0,count:0}]));
  for(const t of profile.trades){const d=byDay.get(t.day);d.net+=cents(t.net);if(isOutlier(t)){d.removed+=cents(t.net);d.count++;}}
  let full=0,adjusted=0;
  const daily=[...byDay].map(([day,d])=>{full+=d.net;adjusted+=d.net-d.removed;return {day,net:d.net/100,full:full/100,adjusted:adjusted/100,adjustedNet:(d.net-d.removed)/100,removed:d.removed/100,excludedCount:d.count,excluded:d.count>0};});
  const valid=t=>Number.isFinite(t.entry)&&Number.isFinite(t.exit)&&t.exit>=t.entry;
  const minutes=t=>valid(t)?(t.exit-t.entry)/60:null;
  const times=profile.trades.map(minutes).filter(x=>x!==null).sort((a,b)=>a-b);
  const median=times.length?(times[Math.floor((times.length-1)/2)]+times[Math.ceil((times.length-1)/2)])/2:null;
  const holding=group(profile.trades,[['< 15 min',0,15],['15–< 30 min',15,30],['30–< 60 min',30,60],['1–< 2 hr',60,120],['2–< 4 hr',120,240],['4 hr or more',240,Infinity]],minutes);
  const expiry=group(profile.trades,[['0 DTE',0,1],['1 DTE',1,2],['2–3 DTE',2,4],['4–7 DTE',4,8],['8+ DTE',8,Infinity]],dte);
  return {daily,full:full/100,adjusted:adjusted/100,excluded,fullStats,adjustedStats,outlierRule:{median:center===null?null:center/100,mad:mad===null?null:mad/100,threshold:threshold===null?null:threshold/100},positiveDays:daily.filter(d=>d.net>0).length,negativeDays:daily.filter(d=>d.net<0).length,holding,holdingCount:times.length,median,mean:times.length?sum(times)/times.length:null,expiry,expiryCount:sum(expiry.map(x=>x.count))};
}
