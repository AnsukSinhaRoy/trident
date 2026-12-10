import {calculatePerformance} from './metrics.mjs';
import {researchMetrics} from './research-metrics.mjs';
const $=id=>document.getElementById(id);
const cash=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:2,maximumFractionDigits:2});
const money=n=>n==null?'—':cash.format(n);
const pct=n=>n==null?'—':`${(n*100).toFixed(1)}%`;
const date=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const dayLabel=d=>date.format(new Date(d));
const shortDate=d=>dayLabel(d).replace(/ \d{4}$/,'');
const duration=n=>n==null?'—':n<60?`${n.toFixed(1)} min`:`${Math.floor(n/60)}h ${Math.floor(n%60)}m`;
const terms=xs=>xs.map(([a,b])=>`<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
const tone=n=>n>0?'gain':n<0?'loss':'';
const signed=n=>`<span class="${tone(n)}">${money(n)}</span>`;
const compact=n=>n===0?'0':Math.abs(n)>=100000?`${+(n/100000).toFixed(1)}L`:Math.abs(n)>=1000?`${+(n/1000).toFixed(1)}k`:String(Math.round(n));
let current=null,lastText='';
const chartSeen=new WeakSet(), chartLayout=new WeakMap();
const chartObserver=new IntersectionObserver(entries=>{for(const e of entries){if(!e.isIntersecting||!e.target.querySelector('svg'))continue;chartObserver.unobserve(e.target);chartSeen.add(e.target);if(matchMedia('(prefers-reduced-motion: reduce)').matches)continue;e.target.classList.add('is-animating');setTimeout(()=>e.target.classList.remove('is-animating'),1100);}}, {threshold:.12});
function chart(target, rows, mode){
  const el=$(target); const w=Math.max(220,Math.round(el.clientWidth));const old=chartLayout.get(el);if(old?.w===w&&old.rows===rows)return;chartLayout.set(el,{w,rows});const h=w<450?265:330;const left=w<450?43:57,right=w-10,top=18,bottom=h-29;
  const vals=mode==='bars'?rows.map(d=>d.net):[0,...rows.flatMap(d=>[d.full,d.adjusted])];
  const min=Math.min(0,...vals),max=Math.max(0,...vals);const rough=Math.max(1,(max-min)/5);const power=10**Math.floor(Math.log10(rough));const step=([1,2,2.5,5,10].find(x=>x*power>=rough)||10)*power;
  const lo=Math.floor(min/step)*step,hi=Math.max(lo+step,Math.ceil(max/step)*step);const y=v=>bottom-(v-lo)/(hi-lo)*(bottom-top);
  const dx=(right-left)/Math.max(1,rows.length);const x=i=>left+(i+.5)*dx;const lineX=i=>left+i*dx;
  const ticks=[];for(let v=lo;v<=hi+step*.001;v+=step)ticks.push(`<line x1="${left}" y1="${y(v)}" x2="${right}" y2="${y(v)}" class="${v===0?'zero-grid':'plot-grid'}"/><text x="${left-7}" y="${y(v)+4}" text-anchor="end">${compact(v)}</text>`);
  const count=w<450?3:6;const indexes=[...new Set(Array.from({length:count},(_,i)=>Math.round(i*(rows.length-1)/(count-1))))];
  const labels=indexes.map((i,j)=>`<text x="${mode==='bars'?x(i):lineX(i+1)}" y="${h-7}" text-anchor="${j===0?'start':j===indexes.length-1?'end':'middle'}">${shortDate(rows[i].day)}</text>`);
  let marks='';
  if(mode==='bars')marks=rows.map((d,i)=>{const v=y(d.net),zero=y(0);return `<rect style="--motion-index:${Math.min(i,35)}" class="daily-bar ${d.excluded?'exceptional':d.net<0?'negative':'positive'}" tabindex="0" role="img" aria-label="${dayLabel(d.day)}: ${money(d.net)}${d.excluded?', contains flagged trades':''}" data-index="${i}" x="${x(i)-Math.max(.6,dx*.36)}" y="${Math.min(v,zero)}" width="${Math.max(1,dx*.72)}" height="${Math.max(1,Math.abs(v-zero))}"><title>${dayLabel(d.day)}: ${money(d.net)}</title></rect>`}).join('');
  else {const path=key=>`M ${lineX(0)} ${y(0)} `+rows.map((d,i)=>`L ${lineX(i+1)} ${y(d[key])}`).join(' ');marks=`<path d="${path('full')}" class="series-full"/><path d="${path('adjusted')}" class="series-adjusted"/>`+rows.map((d,i)=>`<rect class="chart-hit" tabindex="0" role="img" data-index="${i}" aria-label="${dayLabel(d.day)}: all ${money(d.full)}, excluding flagged trades ${money(d.adjusted)}" x="${lineX(i)}" y="${top}" width="${dx}" height="${bottom-top}"><title>${dayLabel(d.day)}: all ${money(d.full)}; adjusted ${money(d.adjusted)}</title></rect>`).join('');}
  el.innerHTML=`<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="group" aria-label="${mode==='bars'?'Daily net profit and loss':'Cumulative profit comparison'}">${ticks.join('')}${marks}${labels.join('')}</svg>`;
  if(!chartSeen.has(el))chartObserver.observe(el);
  else el.classList.remove('is-animating');
  const reading=$(mode==='bars'?'daily-reading':'sensitivity-reading');
  function read(e){const node=e.target.closest('[data-index]');if(!node)return;const d=rows[Number(node.dataset.index)];reading.textContent=mode==='bars'?`${dayLabel(d.day)} · ${money(d.net)}${d.excluded?` · ${d.excludedCount} flagged · adjusted ${money(d.adjustedNet)}`:''}`:`${dayLabel(d.day)} · Full ${money(d.full)} · Adjusted ${money(d.adjusted)}`;}
  if(el._chartRead){el.removeEventListener('pointerover',el._chartRead);el.removeEventListener('focusin',el._chartRead);el.removeEventListener('pointerdown',el._chartRead);}el._chartRead=read;el.addEventListener('pointerover',read);el.addEventListener('focusin',read);el.addEventListener('pointerdown',read);
}
function table(headers,rows,caption){return `<table class="analysis-table"><caption class="sr-only">${caption}</caption><thead><tr>${headers.map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map((v,i)=>i===0?`<th scope="row">${v}</th>`:`<td data-label="${headers[i]}">${v}</td>`).join('')}</tr>`).join('')}</tbody></table>`;}
function groupTable(groups,caption){return table(['Group','Trades','Win rate','Net P&amp;L','Avg / trade'],groups.map(g=>[g.label,g.count,g.winRate==null?'—':`<div class="rate-cell"><span>${pct(g.winRate)}</span><span class="rate-track"><i style="width:${g.winRate*100}%"></i></span></div>`,g.count?signed(g.net):'—',g.count?signed(g.mean):'—']),caption);}
function charts(){if(!current)return;chart('daily-chart',current.daily,'bars');chart('sensitivity-chart',current.daily,'line');}
function render(p,m,capital){
  current=m;const n=p.trades.length;const first=m.daily[0].day,last=m.daily.at(-1).day;
  $('archive-period').textContent=`${dayLabel(first)} – ${dayLabel(last)} · ${m.daily.length} sessions`;
  $('analysis-stats').innerHTML=terms([['Net P&L',money(m.full)],['Closed trades',n],['Profitable sessions',`${m.positiveDays} / ${m.daily.length}`],['Trade win rate',pct(p.winRate)]]);
  $('daily-table').innerHTML=table(['Session','Net P&amp;L','Adjusted net','Flagged trades','Cumulative'],m.daily.map(d=>[dayLabel(d.day),signed(d.net),signed(d.adjustedNet),d.excludedCount,money(d.full)]),'Daily profit and loss');
  const removed=m.full-m.adjusted; const share=m.full!==0?removed/m.full:null;const retained=m.full!==0?m.adjusted/m.full:null;
  const f=m.fullStats,a=m.adjustedStats,r=m.outlierRule;
  $('sensitivity-stats').innerHTML=terms([['All trades',money(m.full)],['Flagged trades',`${m.excluded.length} / ${n}`],['Excluded net gains',money(removed)],['Share of full net P&L retained',pct(retained)],['Remaining net P&L',money(m.adjusted)]]);
  $('sensitivity-insight').textContent=!m.excluded.length?'No positive trades meet the exclusion rule in this snapshot.':`${m.excluded.length} trades were flagged. The remaining ${a.n} trades produced ${money(m.adjusted)} in net P&L${m.adjusted>0?', still profitable after exclusion':''}. ${share!==null&&m.full>0?`Flagged trades contributed ${pct(share)} of the original net profit. `:''}All losses and unflagged wins remain included.`;
  $('rule-stats').innerHTML=terms([['Full-sample median',money(r.median)],['Median absolute deviation',money(r.mad)],['Upper cutoff',r.threshold===null?'Not defined':money(r.threshold)]]);
  $('excluded-details').hidden=!m.excluded.length;
  $('excluded-title').textContent=`Inspect ${m.excluded.length} flagged trades`;
  $('excluded-table').innerHTML=table(['Session','Trade net P&amp;L','Multiple of MAD above median'],m.excluded.map(t=>[dayLabel(t.day),signed(t.net),((t.net-r.median)/r.mad).toFixed(2)+'×']),'Flagged individual trades, sorted by net payoff');
  $('expectancy-headlines').innerHTML=terms([['All trades',signed(f.expectancy)],['Without flagged trades',signed(a.expectancy)]]);
  $('median-headlines').innerHTML=terms([['All trades',signed(f.median)],['Without flagged trades',signed(a.median)]]);
  $('expectancy-equation').textContent=f.n?`${pct(f.pWin)} × ${money(f.meanWin??0)} + ${pct(f.pLoss)} × (${money(f.meanLoss??0)}) ≈ ${money(f.expectancy)} per trade (display values rounded).`:'No closed trades in this snapshot.';
  $('expectancy-insight').textContent=a.n?`After exclusion, the median across all retained trades is ${money(a.median)}; the median winning trade is ${money(a.medianWin)}. The adjusted mean is ${money(a.expectancy)} per trade. The mean and median describe different aspects of the trade outcomes.`:'No retained trades available.';
  const row=(label,key,fmt=money)=>[label,fmt(f[key]),fmt(a[key])];
  $('expectancy-table').innerHTML=table(['Statistic','Full sample','Without flagged trades'],[row('Closed trades','n',String),row('Winning trades','wins',String),row('Losing trades','losses',String),row('Break-even trades','flat',String),row('Win probability','pWin',pct),row('Loss probability','pLoss',pct),row('Mean winning payoff','meanWin'),row('Mean losing payoff','meanLoss'),row('Empirical expectancy / trade','expectancy'),row('Median net P&L / trade','median'),row('Median winning payoff','medianWin'),row('Median losing payoff','medianLoss'),row('Total net P&L','net')],'Trade outcome statistics');
  $('holding-stats').innerHTML=terms([['Median holding time',duration(m.median)],['Mean holding time',duration(m.mean)],['Valid timestamps',`${m.holdingCount} / ${n}`]]);
  $('holding-table').innerHTML=`<div class="analysis-table-wrap">${groupTable(m.holding,'Performance by holding period')}</div>`;
  const short=m.holding.slice(0,3), long=m.holding.slice(3);
  const shortN=short.reduce((a,g)=>a+g.count,0),longN=long.reduce((a,g)=>a+g.count,0);
  const winRate=gs=>gs.reduce((a,g)=>a+(g.winRate??0)*g.count,0);
  $('holding-insight').textContent=shortN&&longN?`In this archive, trades held under an hour had a ${pct(winRate(short)/shortN)} win rate (${shortN} trades), versus ${pct(winRate(long)/longN)} for trades held at least an hour (${longN} trades). Holding time is an observed outcome, not an independently controlled variable; this does not establish that longer holds improve performance.`:'Holding-period comparisons need trades in both duration groups.';
  $('expiry').hidden=!m.expiryCount;$('expiry-link').hidden=!m.expiryCount;
  $('behaviour-pair').classList.toggle('single-analysis',!m.expiryCount);
  if(m.expiryCount)$('expiry-content').innerHTML=`<p class="data-coverage">Contract expiry coverage <strong>${m.expiryCount} / ${n} trades</strong></p><div class="analysis-table-wrap">${groupTable(m.expiry,'Performance by days to expiry')}</div>`;
  charts();
}
async function load(){try{const r=await fetch('data/portfolio.json',{cache:'no-cache'});if(!r.ok)throw Error('Archive unavailable');const text=await r.text();if(text===lastText)return;const s=JSON.parse(text);const raw=s.profiles?.find(p=>p.id==='trident');if(s.version!==2||!raw?.sessions?.length||!s.startingCapital)throw Error('Invalid archive');const p=calculatePerformance(raw);render(p,researchMetrics(p),s.startingCapital);lastText=text;$('analysis-error').hidden=true;}catch(e){$('analysis-error').hidden=false;$('analysis-error').textContent=current?'Could not refresh the archive. Showing the last loaded snapshot.':'The performance archive could not be loaded.';if(!current)$('archive-period').textContent='Archive unavailable';}}
let timer;new ResizeObserver(()=>{clearTimeout(timer);timer=setTimeout(charts,100)}).observe($('daily-chart'));
void load();setInterval(()=>{if(document.visibilityState==='visible')void load()},60000);
