// Research notes: fills narrative slots with figures recomputed from the published archives.
import {readAgents} from './portfolio.mjs?v=ledger';
import {calculatePerformance} from './metrics.mjs?v=session-net';
import {withResearch} from './research.mjs';
import {researchNotes} from './notes-metrics.mjs?v=3';

const $ = id => document.getElementById(id);
const cash = new Intl.NumberFormat('en-IN', {style: 'currency', currency: 'INR', maximumFractionDigits: 0});
const count = new Intl.NumberFormat('en-IN');
const dated = new Intl.DateTimeFormat('en-GB', {day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'});
const dayMonth = new Intl.DateTimeFormat('en-GB', {day: 'numeric', month: 'short', timeZone: 'UTC'});
const money = n => n == null ? '—' : cash.format(n).replace('-', '−');
const pct = (n, d = 1) => n == null ? '—' : `${n < 0 ? '−' : ''}${Math.abs(n * 100).toFixed(d)}%`;
const signedPct = (n, d = 0) => n == null ? '—' : `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n * 100).toFixed(d)}%`;
const num = (n, d = 2) => n == null ? '—' : (n < 0 ? '−' : '') + Math.abs(n).toFixed(d);
const times = n => n == null ? '—' : `${n.toFixed(2)}×`;
const minutes = n => n == null ? '—' : n < 60 ? `${Math.round(n)} min` : `${Math.floor(n / 60)} h ${String(Math.round(n % 60)).padStart(2, '0')} min`;
const tone = n => n > 0 ? 'gain' : n < 0 ? 'loss' : '';
const span = (n, text) => `<span class="${tone(n)}">${text}</span>`;
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const range = (xs, f) => {
  const v = xs.filter(x => x != null);
  if (!v.length) return '—';
  const lo = Math.min(...v), hi = Math.max(...v);
  return f(lo) === f(hi) ? f(lo) : `${f(lo)}–${f(hi)}`;
};
const fill = (name, html, root = document) => {
  for (const el of root.querySelectorAll(`[data-fill="${name}"]`)) el.innerHTML = html;
};
const marketLabel = m => m === 'BANKNIFTY' ? 'Bank NIFTY' : m;
const sizeLabel = lots => !lots ? '—' : lots[0] === lots[1] ? `Fixed · ${lots[0]} lots` : `${lots[0]}–${lots[1]} lots`;

function table(head, rows, caption) {
  return `<table class="analysis-table notes-table">${caption ? `<caption class="sr-only">${esc(caption)}</caption>` : ''}
    <thead><tr>${head.map((h, i) => `<th scope="col"${i ? ' class="num"' : ''}>${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(r => r.group ? `<tr class="group-row"><th scope="rowgroup" colspan="${head.length}">${r.group}</th></tr>` :
      `<tr><th scope="row">${r[0]}</th>${r.slice(1).map((c, i) => `<td class="num" data-label="${esc(head[i + 1].replace(/&amp;/g, '&'))}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

function render(notes) {
  const {models, pairs, totals} = notes;
  const byKey = new Map(models.map(m => [m.key, m]));
  const live = models.filter(m => m.forward);
  const tests = models.filter(m => m.backtest);
  const t1 = byKey.get('trident-1'), t2 = byKey.get('trident-2'), k1 = byKey.get('kestrel-1');
  const window = notes.first ? `${dayMonth.format(new Date(notes.first))} – ${dated.format(new Date(notes.last))}` : '';

  // At a glance
  fill('backtestTrades', count.format(totals.backtestTrades));
  fill('sessions', count.format(notes.sessions));
  fill('window', `${esc(window)} · recorded order books`);
  fill('fees', money(totals.fees));
  fill('feeTrades', `Across ${count.format(totals.trades)} forward trades, deducted from every result`);
  $('notes-glance').removeAttribute('aria-busy');
  $('notes-asof').textContent = notes.last ? `Record through ${dated.format(new Date(notes.last))} · ${notes.sessions} forward sessions` : 'No forward record published';

  // Principles
  fill('asymmetry', `<b>Evidence</b> Forward win rates of ${range(live.map(m => m.forward.winRate), v => pct(v, 0))}, with average wins ${range(live.map(m => m.forward.payoff), v => v.toFixed(1) + '×')} the size of average losses.`);
  const tridentWorst = Math.min(...live.filter(m => m.family === 'Trident').map(m => m.forward.distribution.worst ?? 0));
  fill('bounded', `<b>Evidence</b> The worst Trident trade in the forward record lost ${pct(-tridentWorst, 0)} of its entry premium.`);
  if (t1?.backtest && t2?.backtest) fill('costs', `<b>Evidence</b> Over five years, charges consumed ${pct(t1.backtest.chargeShare, 0)} of Trident 1's pre-cost profit, against ${pct(t2.backtest.chargeShare, 0)} for Trident 2.`);
  fill('sameTest', `<b>Evidence</b> ${count.format(totals.backtestTrades)} backtest trades across ${tests.length} models, each over the same ${count.format(tests[0]?.backtest.sessions ?? 0)} sessions.`);

  // Evolution
  for (const card of document.querySelectorAll('.evolution-card')) {
    const m = byKey.get(card.dataset.model);
    if (!m) { card.hidden = true; continue; }
    const f = m.forward, b = m.backtest;
    card.querySelector('.evolution-facts').innerHTML = [
      ['Markets', f ? f.markets.map(marketLabel).join(' · ') : '—'],
      ['Position size', f ? sizeLabel(f.lots) : '—'],
      ['Median hold', f ? minutes(f.medianHold) : '—'],
      ['Avg. annual return', b ? pct(b.averageAnnual) : '—'],
      ['Worst drawdown', b ? pct(b.drawdownCapital) + ' of capital' : '—'],
      ['Backtest Sharpe', b ? num(b.sharpe) : '—']
    ].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  }
  const pair = (a, b) => pairs.find(p => (p.a === a && p.b === b) || (p.a === b && p.b === a));
  if (t1?.backtest) fill('lesson', `A five-year Sharpe of ${num(t1.backtest.sharpe)} (t ≈ ${num(t1.backtest.tstat, 1)}), a drawdown of ${pct(-t1.backtest.drawdownCapital, 0)} of starting capital, and charges that consumed ${pct(t1.backtest.chargeShare, 0)} of pre-cost profit. Positive, but not distinguishable from noise — the case for a revision.`, document.querySelector('[data-model="trident-1"]'));
  const p12 = pair('trident-1', 'trident-2');
  if (t1?.backtest && t2?.backtest && p12) fill('lesson', `Over the same ${p12.days} forward sessions its daily P&amp;L correlates only ${num(p12.rho)} with Trident 1, so the revision changed behaviour rather than re-tuning parameters. Backtest Sharpe rose from ${num(t1.backtest.sharpe)} to ${num(t2.backtest.sharpe)}, and ${t2.backtest.years.filter(y => y.ret > 0).length} of its ${t2.backtest.years.length} backtest years were profitable on the original capital, against ${t1.backtest.years.filter(y => y.ret > 0).length} of ${t1.backtest.years.length} for Trident 1.`, document.querySelector('[data-model="trident-2"]'));
  const p2k = pair('trident-2', 'kestrel-1');
  if (p2k) {
    const kTrades = p2k.a === 'kestrel-1' ? p2k.aTrades : p2k.bTrades;
    fill('lesson', `In the forward record it shares ${p2k.shared} of its ${kTrades} trades with Trident 2, and their daily P&amp;L correlation is ${num(p2k.rho)}. For now it is better read as a different allocation around similar signals than as an independent source of return.`, document.querySelector('[data-model="kestrel-1"]'));
  }
  const cols = models.map(m => esc(m.name));
  const row = (label, f) => [label, ...models.map(f)];
  $('evolution-table').innerHTML = table(['', ...cols], [
    {group: 'Five-year backtest'},
    row('Average annual return on starting capital', m => m.backtest ? pct(m.backtest.averageAnnual) : '—'),
    row('Worst year on starting capital', m => m.backtest ? span(Math.min(...m.backtest.years.map(y => y.ret)), pct(Math.min(...m.backtest.years.map(y => y.ret)))) : '—'),
    row('Max drawdown ÷ starting capital', m => m.backtest ? span(-1, pct(m.backtest.drawdownCapital)) : '—'),
    row('CAGR on the growing balance', m => m.backtest ? pct(m.backtest.cagr) : '—'),
    row('Max drawdown ÷ peak balance', m => m.backtest ? span(-1, pct(m.backtest.drawdownPct)) : '—'),
    row('Sharpe', m => m.backtest ? num(m.backtest.sharpe) : '—'),
    row('Trades', m => m.backtest ? count.format(m.backtest.trades) : '—'),
    row('Win rate', m => m.backtest ? pct(m.backtest.winRate) : '—'),
    row('Average win ÷ average loss', m => m.backtest ? times(m.backtest.payoff) : '—'),
    row('Charges ÷ pre-cost profit', m => m.backtest ? pct(m.backtest.chargeShare) : '—'),
    {group: `Forward record · ${esc(window)}`},
    row('Net return', m => m.forward ? span(m.forward.growth, pct(m.forward.growth)) : '—'),
    row('Trades', m => m.forward ? count.format(m.forward.trades) : '—'),
    row('Win rate', m => m.forward ? pct(m.forward.winRate) : '—'),
    row('Average win ÷ average loss', m => m.forward ? times(m.forward.payoff) : '—'),
    row('Median holding time', m => m.forward ? minutes(m.forward.medianHold) : '—'),
    row('Position size', m => m.forward ? sizeLabel(m.forward.lots) : '—'),
    row('Markets', m => m.forward ? m.forward.markets.map(marketLabel).join(', ') : '—')
  ], 'Backtest and forward metrics by model');

  // Limitations
  const maxT = Math.max(...live.map(m => m.forward.tstat ?? 0));
  fill('shortSample', `${notes.sessions} sessions (${esc(window)}), largely one market regime. No model's forward t-statistic has reached 2 yet (highest: ${num(maxT, 1)}).`);

  // Finding 1: payoff distribution
  const medians = live.map(m => m.forward.distribution.median);
  const bests = live.map(m => m.forward.distribution.best);
  fill('f1', `The median trade nets between ${signedPct(Math.min(...medians), 1)} and ${signedPct(Math.max(...medians), 1)} of its entry premium — roughly break-even. Losses cluster in a narrow band, while the best trades return up to ${signedPct(Math.max(...bests))}. The result is earned by a minority of trades on the right of this chart.`);
  setupDistribution(live);

  // Finding 2: concentration
  const shares = live.map(m => m.forward.topFiveShare);
  fill('f2', `For every model, the five best sessions account for ${range(shares, v => pct(v, 0))} of forward net P&amp;L; without them the record is ${live.every(m => m.forward.netExTopFive < 0) ? 'negative' : 'roughly flat'}. Losing sessions also outnumber winning ones. The edge, if it is real, is in how much the good days pay rather than how often they occur.`);
  $('concentration-table').innerHTML = table(['Model', 'Net P&amp;L', 'Best session', 'Best 5 sessions', 'Net without best 5', 'Up / down sessions'],
    live.map(m => [esc(m.name), span(m.forward.net, money(m.forward.net)), pct(m.forward.topOneShare, 0), pct(m.forward.topFiveShare, 0), span(m.forward.netExTopFive, money(m.forward.netExTopFive)), `${m.forward.positiveSessions} / ${m.forward.negativeSessions}`]),
    'Share of forward net P&L from the best sessions');

  // Finding 3: significance
  const needed = m => m.forward?.sharpe > 0 ? Math.max(0, Math.ceil(252 * (2 / m.forward.sharpe) ** 2) - m.forward.sessions) : null;
  const strong = tests.filter(m => m.backtest.tstat >= 3).map(m => m.name);
  const weak = tests.filter(m => m.backtest.tstat < 2).map(m => `${m.name} (t ≈ ${num(m.backtest.tstat, 1)})`);
  fill('f3', `Over five years, ${strong.length ? `${strong.join(' and ')} clear${strong.length === 1 ? 's' : ''} t ≈ 3, the stricter bar Harvey, Liu and Zhu (2016) propose when many strategies have been tried` : 'no model clears t ≈ 3'}${weak.length ? `; ${weak.join(', ')} does not` : ''}. The forward record is still too short to stand on its own: at current Sharpe ratios the models need roughly ${range(live.map(needed), v => String(v))} more sessions to reach t = 2.`);
  $('significance-table').innerHTML = table(['Model', 'Backtest Sharpe', 'Backtest t', 'Forward Sharpe', 'Forward t', 'Sessions to t = 2'],
    models.map(m => [esc(m.name), num(m.backtest?.sharpe), num(m.backtest?.tstat, 1), num(m.forward?.sharpe), num(m.forward?.tstat, 1), needed(m) == null ? '—' : needed(m) === 0 ? 'Reached' : `+${needed(m)}`]),
    'Sharpe ratios and t-statistics');

  // Finding 4: consistency
  const both = models.filter(m => m.forward && m.backtest);
  const busier = both.filter(m => m.forward.tradesPerSession > m.backtest.tradesPerSession).length;
  const anchor = t2 ?? both[0];
  fill('f4', anchor ? `${esc(anchor.name)}'s win rate is ${pct(anchor.backtest.winRate)} over five years and ${pct(anchor.forward.winRate)} forward, with average win-to-loss ratios of ${times(anchor.backtest.payoff)} and ${times(anchor.forward.payoff)}. ${busier === both.length ? 'Every model' : `${busier} of ${both.length} models`} trade${busier === 1 ? 's' : ''} more often per session forward than in the backtest — a difference I am monitoring rather than explaining away.` : '');
  $('consistency-table').innerHTML = table(['Model', 'Win rate', 'Win ÷ loss', 'Trades per session'],
    both.map(m => [esc(m.name), `${pct(m.backtest.winRate)} → ${pct(m.forward.winRate)}`, `${times(m.backtest.payoff)} → ${times(m.forward.payoff)}`, `${num(m.backtest.tradesPerSession)} → ${num(m.forward.tradesPerSession)}`]),
    'Backtest to forward comparison');
  $('consistency-table').insertAdjacentHTML('beforeend', '<p class="section-note">Backtest → forward record.</p>');

  // Finding 5: correlation
  if (p12 && p2k) fill('f5', `Trident 1 and Trident 2 are close to uncorrelated day to day (ρ = ${num(p12.rho)}) and share no trades, so the two Trident versions are genuinely different bets. Kestrel 1 and Trident 2 move almost together (ρ = ${num(p2k.rho)}). Three models therefore represent closer to two independent return streams, which matters for anyone thinking of running them side by side.`);
  $('correlation-table').innerHTML = table(['Pair', 'Daily P&amp;L correlation', 'Shared trades'],
    pairs.map(p => [`${esc(p.aName)} · ${esc(p.bName)}`, num(p.rho), `${p.shared} of ${Math.min(p.aTrades, p.bTrades)}`]), 'Correlation between models');

  // Finding 6: costs
  const labels = {stt: 'STT', exchange_transaction: 'Exchange charges', brokerage: 'Brokerage', gst: 'GST', stamp_duty: 'Stamp duty', sebi: 'SEBI fees'};
  const parts = Object.entries(totals.breakdown).filter(([k]) => labels[k]).sort((a, b) => b[1] - a[1]);
  const whole = parts.reduce((s, [, v]) => s + v, 0);
  const share = k => (totals.breakdown[k] ?? 0) / whole;
  fill('f6', `Charges took ${pct(totals.fees / totals.gross)} of gross forward P&amp;L across the three models (${money(totals.fees)}). STT alone is about ${pct(share('stt'), 0)} of charges because it is levied on sell-side premium, so every exit pays it; exchange charges (${pct(share('exchange_transaction'), 0)}) and brokerage (${pct(share('brokerage'), 0)}) follow. Fewer, larger trades are cheaper than many small ones.`);
  fill('itemised', `the split covers the ${count.format(totals.itemised)} of ${count.format(totals.trades)} trades whose charges are itemised`);
  $('cost-bars').innerHTML = `<dl>${parts.map(([k, v]) => `<div><dt>${labels[k]}</dt><dd><span class="cost-track"><i style="width:${(v / parts[0][1] * 100).toFixed(1)}%"></i></span><span class="cost-value">${money(v)} <small>${pct(v / whole)}</small></span></dd></div>`).join('')}</dl>`;
}

function setupDistribution(live) {
  const switcher = $('dist-model');
  const plot = $('dist-chart');
  let current = live.find(m => m.key === 'trident-2') ?? live[0];
  switcher.innerHTML = live.map(m => `<button type="button" value="${esc(m.key)}" aria-pressed="${m === current}">${esc(m.name)}</button>`).join('');
  switcher.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    current = live.find(m => m.key === button.value);
    for (const b of switcher.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b === button));
    draw(true);
  });
  let lastWidth = 0;
  function draw(force) {
    const w = Math.max(260, plot.clientWidth);
    if (!force && w === lastWidth) return;
    lastWidth = w;
    const {bins, count: n, median} = current.forward.distribution;
    const h = w < 450 ? 240 : 300, left = 34, right = w - 6, top = 16, bottom = h - 30;
    const max = Math.max(1, ...bins.map(b => b.count));
    const step = max > 40 ? 10 : max > 16 ? 5 : 2;
    const hi = Math.ceil(max / step) * step;
    const y = v => bottom - v / hi * (bottom - top);
    const slot = (right - left) / bins.length, gap = Math.min(4, slot * .18), bw = slot - gap;
    const x = i => left + i * slot + gap / 2;
    const grid = [];
    for (let v = 0; v <= hi; v += step) grid.push(`<line x1="${left}" x2="${right}" y1="${y(v)}" y2="${y(v)}" class="${v ? 'plot-grid' : 'zero-grid'}"/><text x="${left - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`);
    const zeroIndex = bins.findIndex(b => b.lo === 0);
    const edges = bins.map((b, i) => ({i, v: b.lo})).filter(({v}) => Number.isFinite(v) && Math.round(v * 100) % (w < 450 ? 40 : 20) === 0);
    const xlabels = edges.map(({i, v}) => `<text x="${left + i * slot}" y="${h - 9}" text-anchor="middle">${signedPct(v)}</text>`).join('');
    const bars = bins.map((b, i) => {
      const r = Math.min(4, bw / 2), bh = bottom - y(b.count), x0 = x(i), y0 = y(b.count);
      const shape = b.count ? (bh > r ? `<path d="M${x0},${bottom}V${y0 + r}Q${x0},${y0} ${x0 + r},${y0}H${x0 + bw - r}Q${x0 + bw},${y0} ${x0 + bw},${y0 + r}V${bottom}Z"/>` : `<rect x="${x0}" y="${y0}" width="${bw}" height="${bh}"/>`) : '';
      const label = `${b.label}: ${b.count} ${b.count === 1 ? 'trade' : 'trades'}`;
      return `<g class="dist-bar ${b.lo >= 0 ? 'positive' : 'negative'}" tabindex="0" role="img" aria-label="${esc(label)}" data-label="${esc(label)}"><rect class="hit" x="${left + i * slot}" y="${top}" width="${slot}" height="${bottom - top}"/>${shape}</g>`;
    }).join('');
    const zx = left + zeroIndex * slot;
    plot.innerHTML = `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="group" aria-label="Distribution of ${esc(current.name)} trade outcomes">${grid.join('')}<line class="zero-grid" x1="${zx}" x2="${zx}" y1="${top}" y2="${bottom}" stroke-dasharray="3 3"/>${bars}${xlabels}</svg>`;
    $('dist-caption').textContent = `${current.name} · ${n} trades · median ${signedPct(median, 1)}`;
    $('dist-reading').textContent = 'Hover or focus a bar to read its count.';
    $('dist-table').innerHTML = table(['Net P&amp;L ÷ entry premium', 'Trades'], bins.map(b => [b.label, String(b.count)]), `${current.name} payoff distribution`);
  }
  const read = event => {
    const bar = event.target.closest?.('.dist-bar');
    if (!bar) return;
    $('dist-reading').textContent = bar.dataset.label;
    for (const b of plot.querySelectorAll('.dist-bar')) b.classList.toggle('active', b === bar);
  };
  plot.addEventListener('pointerover', read);
  plot.addEventListener('focusin', read);
  plot.addEventListener('pointerleave', () => plot.querySelectorAll('.dist-bar.active').forEach(b => b.classList.remove('active')));
  new ResizeObserver(() => draw(false)).observe(plot);
  draw(true);
}

(async () => {
  try {
    const response = await fetch('data/portfolio.json', {cache: 'no-cache'});
    if (!response.ok) throw Error('Archive unavailable');
    const agents = readAgents(await response.text()).map(a => a.hasResults ? calculatePerformance(a) : a);
    render(researchNotes(await withResearch(agents)));
  } catch (error) {
    console.error(error);
    $('notes-asof').textContent = 'The published record could not be loaded.';
    $('notes-glance').removeAttribute('aria-busy');
  }
})();
