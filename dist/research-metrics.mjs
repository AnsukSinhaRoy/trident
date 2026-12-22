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
  return {daily,full:full/100,adjusted:adjusted/100,excluded,fullStats,adjustedStats,outlierRule:{median:center===null?null:center/100,mad:mad===null?null:mad/100,threshold:threshold===null?null:threshold/100},positiveDays:daily.filter(d=>d.net>0).length,negativeDays:daily.filter(d=>d.net<0).length};
}
