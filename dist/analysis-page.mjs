import {icon} from './menus.mjs';
import {withResearch, paperAccount} from './research.mjs';
import {showAccount, showFamily} from './account-view.mjs?v=fixed-capital';
import {calculatePerformance} from './metrics.mjs?v=session-net';
import {researchMetrics} from './research-metrics.mjs';
import {readAgents,selectAgent,performanceURL,ledgerURL,configureAgentPicker} from './portfolio.mjs?v=ceryn';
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
let currentAgent;
let pending = false;
const query = new URLSearchParams(location.search);
const requestedAgent = query.get('agent');
const tickView = query.get('view') === 'ticks' || (!requestedAgent && !query.has('view')) ||
  ['#daily','#sensitivity','#expectancy','#holding','#expiry'].includes(location.hash);
const summary = $('analysis-stats');
const plots = new Map([[$('daily-chart'), 'bars'], [$('sensitivity-chart'), 'line']]);
const chartLayout = new WeakMap();

// Reserve both slots in CSS, then draw each plot just ahead of the viewport.
const resize = new ResizeObserver(entries => {
  for (const {target} of entries) drawChart(target);
});
const nearby = new IntersectionObserver(entries => {
  for (const {target, isIntersecting} of entries) {
    if (!isIntersecting) continue;
    nearby.unobserve(target);
    resize.observe(target);
    drawChart(target);
  }
}, {rootMargin: '320px 0px'});

function drawChart(el) {
  if (!current) return;
  const mode = plots.get(el);
  const rows = current.daily;
  const w = Math.max(220, el.clientWidth);
  const old = chartLayout.get(el);
  if (old?.w === w && old.rows === rows) return;
  chartLayout.set(el, {w, rows});
  const h=w<450?265:330;const left=w<450?43:57,right=w-10,top=18,bottom=h-29;
  const vals=mode==='bars'?rows.map(d=>d.net):[0,...rows.flatMap(d=>[d.full,d.adjusted])];
  const min=Math.min(0,...vals),max=Math.max(0,...vals);const rough=Math.max(1,(max-min)/5);const power=10**Math.floor(Math.log10(rough));const step=([1,2,2.5,5,10].find(x=>x*power>=rough)||10)*power;
  const lo=Math.floor(min/step)*step,hi=Math.max(lo+step,Math.ceil(max/step)*step);const y=v=>bottom-(v-lo)/(hi-lo)*(bottom-top);
  const dx=(right-left)/Math.max(1,rows.length);const x=i=>left+(i+.5)*dx;const lineX=i=>left+i*dx;
  const ticks=[];for(let v=lo;v<=hi+step*.001;v+=step)ticks.push(`<line x1="${left}" y1="${y(v)}" x2="${right}" y2="${y(v)}" class="${v===0?'zero-grid':'plot-grid'}"/><text x="${left-7}" y="${y(v)+4}" text-anchor="end">${compact(v)}</text>`);
  const count=w<450?3:6;const indexes=[...new Set(Array.from({length:count},(_,i)=>Math.round(i*(rows.length-1)/(count-1))))];
  const labels=indexes.map((i,j)=>`<text x="${mode==='bars'?x(i):lineX(i+1)}" y="${h-7}" text-anchor="${j===0?'start':j===indexes.length-1?'end':'middle'}">${shortDate(rows[i].day)}</text>`);
  let marks='';
  if (mode === 'bars') marks = rows.map((d, i) => {
    const v = y(d.net), zero = y(0);
    const tone = d.excluded ? 'exceptional' : d.net < 0 ? 'negative' : 'positive';
    return `<a class="daily-session-link" href="${ledgerURL(currentAgent, d.day).replaceAll('&', '&amp;')}" data-index="${i}" aria-label="View trades for ${dayLabel(d.day)}. Net P&amp;L ${money(d.net)}${d.excluded ? '. Contains flagged trades.' : ''}">
      <title>${dayLabel(d.day)} · ${money(d.net)}</title>
      <rect class="daily-bar ${tone}" x="${x(i)-Math.max(.6,dx*.36)}" y="${Math.min(v,zero)}" width="${Math.max(1,dx*.72)}" height="${Math.max(1,Math.abs(v-zero))}"/>
      <rect x="${lineX(i)}" y="${top}" width="${dx}" height="${bottom-top}" fill="transparent"/>
    </a>`;
  }).join('');
  else {const path=key=>`M ${lineX(0)} ${y(0)} `+rows.map((d,i)=>`L ${lineX(i+1)} ${y(d[key])}`).join(' ');marks=`<path d="${path('full')}" class="series-full"/><path d="${path('adjusted')}" class="series-adjusted"/>`+rows.map((d,i)=>`<rect class="chart-hit" tabindex="0" role="img" data-index="${i}" aria-label="${dayLabel(d.day)}: all ${money(d.full)}, excluding flagged trades ${money(d.adjusted)}" x="${lineX(i)}" y="${top}" width="${dx}" height="${bottom-top}"><title>${dayLabel(d.day)}: all ${money(d.full)}; adjusted ${money(d.adjusted)}</title></rect>`).join('');}
  el.innerHTML=`<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="group" aria-label="${mode==='bars'?'Daily net profit and loss':'Cumulative profit comparison'}">${ticks.join('')}${marks}${labels.join('')}</svg>`;
  if (!old && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    el.animate([{opacity: .45}, {opacity: 1}], {duration: 220, easing: 'ease-out'});
  }
  const reading=$(mode==='bars'?'daily-reading':'sensitivity-reading');
  function read(e){const node=e.target.closest('[data-index]');if(!node)return;const d=rows[Number(node.dataset.index)];reading.textContent=mode==='bars'?`${dayLabel(d.day)} · ${money(d.net)}${d.excluded?` · ${d.excludedCount} flagged · adjusted ${money(d.adjustedNet)}`:''}`:`${dayLabel(d.day)} · Full ${money(d.full)} · Adjusted ${money(d.adjusted)}`;}
  if(el._chartRead){el.removeEventListener('pointerover',el._chartRead);el.removeEventListener('focusin',el._chartRead);el.removeEventListener('pointerdown',el._chartRead);}el._chartRead=read;el.addEventListener('pointerover',read);el.addEventListener('focusin',read);el.addEventListener('pointerdown',read);
}
function table(headers,rows,caption){return `<table class="analysis-table"><caption class="sr-only">${caption}</caption><thead><tr>${headers.map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map((v,i)=>i===0?`<th scope="row">${v}</th>`:`<td data-label="${headers[i]}">${v}</td>`).join('')}</tr>`).join('')}</tbody></table>`;}
function groupTable(groups,caption){return table(['Group','Trades','Win rate','Net P&amp;L','Avg / trade'],groups.map(g=>[g.label,g.count,g.winRate==null?'—':`<div class="rate-cell"><span>${pct(g.winRate)}</span><span class="rate-track"><i style="width:${g.winRate*100}%"></i></span></div>`,g.count?signed(g.net):'—',g.count?signed(g.mean):'—']),caption);}
function render(p,m){
  current=m;const n=p.trades.length;const first=m.daily[0].day,last=m.daily.at(-1).day;
  if (!p.backtest) $('archive-period').textContent=`${dayLabel(first)} – ${dayLabel(last)} · ${m.daily.length} sessions`;
  const values = [money(m.full), pct(p.net / p.startingCapital), money(p.drawdown), n];
  summary.querySelectorAll('dd').forEach((value, i) => { value.textContent = values[i]; });
  $('daily-insight').textContent = `${m.positiveDays} of ${m.daily.length} recorded sessions finished with a net gain. The chart includes days with zero trades.`;
  $('expectancy-lead').textContent = n
    ? `${pct(p.winRate)} of closed trades were profitable after simulated charges. Compare the mean payoff with the median.`
    : 'Compare the mean payoff with the median trade outcome.';
  $('daily-table').innerHTML=table(['Session','Net P&amp;L','Adjusted net','Flagged trades','Cumulative'],m.daily.map(d=>[`<a href="${ledgerURL(p,d.day).replaceAll('&','&amp;')}">${dayLabel(d.day)}</a>`,signed(d.net),signed(d.adjustedNet),d.excludedCount,money(d.full)]),'Daily profit and loss');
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
  for (const plot of plots.keys()) {
    if (chartLayout.has(plot)) drawChart(plot);
    else nearby.observe(plot);
  }
}

async function load() {
  if (pending) return;
  pending = true;
  try {
    const response = await fetch('data/portfolio.json', {cache: 'no-cache'});
    if (!response.ok) throw Error('Archive unavailable');
    const text = await response.text();
    if (text === lastText) {
      if (current || !$('account').hidden) $('analysis-error').hidden = true;
      return;
    }
    let agents = readAgents(text);
    let historiesAvailable = true;
    try { agents = await withResearch(agents); }
    catch { historiesAvailable = false; }
    const agent = selectAgent(agents, requestedAgent);
    const profile = tickView && agent?.hasResults ? calculatePerformance(agent) : null;
    configureAgentPicker($('report-agent-picker'), agents, agent, next => performanceURL(next) + (tickView ? '&view=ticks' : ''));
    if (agent) document.querySelector('.nav-performance').href = performanceURL(agent) + (tickView ? '&view=ticks' : '');
    $('report-agent-name').textContent = agent?.name ?? 'Model';
    document.title = `${agent?.name ?? 'Model'} performance · Ceryn`;
    $('account').hidden = $('record-tabs').hidden = $('report-ledger').hidden = $('report-content').hidden = true;
    $('analysis-error').hidden = true;
    if (!historiesAvailable && !(tickView && agent?.hasResults)) {
      throw Error('Historical records unavailable');
    }
    if (agent?.backtest) {
      const ticks = Boolean(tickView && agent.hasResults);
      const family = agents.filter(v => v.family === agent.family && v.backtest && (!ticks || v.hasResults));
      const comparing = query.get('compare') === 'family' && family.length > 1;
      const link = $('family-link');
      const single = performanceURL(agent);
      const multiple = single + '&compare=family';
      link.hidden = family.length < 2;
      link.textContent = comparing ? 'View ' + agent.name : 'Compare ' + agent.family + ' versions';
      link.insertAdjacentHTML('afterbegin', icon(comparing ? 'previous' : 'compare'));
      link.href = (comparing ? single : multiple) + (ticks ? '&view=ticks' : '');
      const account = ticks ? paperAccount(profile) : agent.backtest;
      $('record-tabs').hidden = false;
      $('history-link').href = comparing ? multiple : single;
      $('replay-link').href = (comparing ? multiple : single) + '&view=ticks';
      if (comparing) {
        $('report-agent-name').textContent = agent.family + ' family';
        document.title = agent.family + ' model comparison · Ceryn';
        $('report-agent-picker').hidden = true;
        showFamily(family, ticks);
        $('account').hidden = false;
        $(ticks ? 'replay-link' : 'history-link').setAttribute('aria-current', 'page');
        lastText = text;
        return;
      }
      $('replay-link').hidden = !agent.hasResults;
      $(ticks ? 'replay-link' : 'history-link').setAttribute('aria-current', 'page');
      $('account').hidden = false;
      showAccount(account, agents, Boolean(ticks), agent);
      if (!ticks || !agent.hasResults) {
        lastText = text;
        return;
      }
    }
    if (!agent?.hasResults) {
      current = null;
      $('archive-period').textContent = 'Research archive';
      $('report-ledger').hidden = true;
      $('report-content').hidden = true;
      $('analysis-error').textContent = agent ? 'No recorded sessions for this model yet.'
        : agents.length ? 'This model is not in the research archive.' : 'No agent records are available yet.';
      $('analysis-error').hidden = false;
      lastText = text;
      return;
    }
    currentAgent = profile ?? calculatePerformance(agent);
    $('report-ledger').href = ledgerURL(currentAgent);
    $('latest-trades').href = ledgerURL(currentAgent, currentAgent.daily.at(-1).day);
    $('latest-trades').textContent = 'View trades for ' + dayLabel(currentAgent.daily.at(-1).day);
    document.querySelector('.analysis-disclosure').textContent =
      (agent.tickReplay ? 'Tick replay' : 'Paper trading') + ' · Net P&L after simulated charges';
    $('report-ledger').hidden = false;
    $('report-content').hidden = false;
    summary.hidden = Boolean(agent.backtest);
    render(currentAgent, researchMetrics(currentAgent));
    $('analysis-error').hidden = true;
    lastText = text;
  } catch {
    $('analysis-error').hidden = false;
    $('analysis-error').textContent = current || !$('account').hidden
      ? 'Could not refresh the archive. Showing the last loaded snapshot.'
      : 'The performance archive could not be loaded.';
    if (!current && $('account').hidden) {
      $('archive-period').textContent = 'Archive unavailable';
      $('expiry-link').hidden = true;
    }
  } finally {
    pending = false;
    summary.removeAttribute('aria-busy');
  }
}
void load();
if (tickView) setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 60000);
