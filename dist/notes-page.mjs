// Research notes: fills narrative slots with figures recomputed from the published archives.
import {readAgents} from './portfolio.mjs';
import {calculatePerformance} from './metrics.mjs';
import {withResearch, RESTATED} from './research.mjs';
import {researchNotes, modelTests} from './notes-metrics.mjs';
import {intervalChart, lineChart, fanChart, depthChart, trimChart, slopeChart, verdictIcons} from './notes-charts.mjs';
import {setupLab} from './notes-lab.mjs';
import {setupDeal} from './notes-deal.mjs';
import {downloadCloses} from './export-csv.mjs';
import {moving, whenSeen, rise, fillBars} from './motion.mjs';

const $ = id => document.getElementById(id);
const cash = new Intl.NumberFormat('en-IN', {style: 'currency', currency: 'INR', maximumFractionDigits: 0});
const count = new Intl.NumberFormat('en-IN');
const dated = new Intl.DateTimeFormat('en-GB', {day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'});
const calendarMonth = new Intl.DateTimeFormat('en-GB', {month: 'short', year: 'numeric', timeZone: 'UTC'});
const dayMonth = new Intl.DateTimeFormat('en-GB', {day: 'numeric', month: 'short', timeZone: 'UTC'});
const money = n => n == null ? '—' : cash.format(n).replace('-', '−');
const pct = (n, d = 1) => n == null ? '—' : `${n < 0 ? '−' : ''}${Math.abs(n * 100).toFixed(d)}%`;
const num = (n, d = 2) => n == null ? '—' : (n < 0 ? '−' : '') + Math.abs(n).toFixed(d);
const times = n => n == null ? '—' : `${n.toFixed(2)}×`;
const signedTimes = (n, d = 1) => n == null ? '—' : `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(d)}×`;
const list = xs => xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`;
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
  fill('window', `${esc(window)} · one live record, two replays`);
  fill('fees', money(totals.fees));
  fill('feeTrades', `Across ${count.format(totals.trades)} forward trades, deducted from every result`);
  $('notes-glance').removeAttribute('aria-busy');
  $('notes-asof').textContent = notes.last ? `Record through ${dated.format(new Date(notes.last))} · ${notes.sessions} forward sessions` : 'No forward record published';

  // Abstract and equal-risk comparison
  const convincing = tests.filter(m => m.backtest.tstat >= 3).length;
  fill('abstract', `Over five years of past data, ${convincing} of the ${tests.length} agents did better than luck easily explains. In every case, though, a small number of days made nearly all the money, and the ${notes.sessions} sessions since September are too few to settle it.`);
  fill('restated', RESTATED);
  $('risk-table').innerHTML = table(['Model', 'Return a year', 'Worst year', 'Max drawdown', 'Sharpe', 'Scaled by'],
    tests.map(m => { const r = m.backtest.equalRisk; return [esc(m.name), pct(r.annual), span(r.worstYear, pct(r.worstYear)), span(-1, pct(r.drawdown)), num(r.sharpe), `${num(r.scale)}×`]; }), 'Backtests scaled to the same volatility');
  $('shape-table').innerHTML = table(['Model', 'Skew', 'Kurtosis', 'Worst 5% of days', 'Lag-1 correlation'],
    tests.map(m => { const s = m.backtest.shape; return [esc(m.name), num(s.skew, 1), num(s.kurtosis, 0), pct(s.shortfall), num(Math.round(s.lagOne * 100) / 100 || 0)]; }), 'Shape of daily backtest results');

  // Principles
  fill('asymmetry', `<b>So far</b> Since September the agents have won ${range(live.map(m => m.forward.winRate), v => pct(v, 0))} of their trades, and an average win has been ${range(live.map(m => m.forward.payoff), v => v.toFixed(1) + '×')} an average loss.`);
  const tridentWorst = Math.min(...live.filter(m => m.family === 'Trident').map(m => m.forward.distribution.worst ?? 0));
  fill('bounded', `<b>So far</b> Knowing the worst case does not make it small. The worst Trident trade since September lost ${times(-tridentWorst)} the average loss.`);
  if (t1?.backtest && t2?.backtest) fill('costs', `<b>So far</b> Over five years, charges ate ${pct(t1.backtest.chargeShare, 0)} of what Trident 1 made before costs. For Trident 2 it was ${pct(t2.backtest.chargeShare, 0)}.`);
  fill('sameTest', `<b>So far</b> ${count.format(totals.backtestTrades)} backtest trades across ${tests.length} agents, over the same ${count.format(tests[0]?.backtest.sessions ?? 0)} sessions.`);

  // Evolution
  for (const card of document.querySelectorAll('.evolution-card')) {
    const m = byKey.get(card.dataset.model);
    if (!m) { card.hidden = true; continue; }
    const f = m.forward, b = m.backtest;
    card.querySelector('.evolution-facts').innerHTML = [
      ['Since 7 September', !f ? '—' : m.replay ? 'Replay' : 'Live paper'],
      ['Markets', f ? f.markets.map(marketLabel).join(' · ') : '—'],
      ['Profitable years', b ? `${b.years.filter(y => y.ret > 0).length} of ${b.years.length}` : '—'],
      ['Backtest t', b ? num(b.tstat, 1) : '—'],
      ['Avg. annual return', b ? pct(b.averageAnnual) : '—'],
      ['Worst drawdown', b ? pct(b.drawdownCapital) + ' of capital' : '—'],
      ['Backtest Sharpe', b ? num(b.sharpe) : '—']
    ].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  }
  const pair = (a, b) => pairs.find(p => (p.a === a && p.b === b) || (p.a === b && p.b === a));
  if (t1?.backtest) fill('lesson', `It made money over five years, with a Sharpe of ${num(t1.backtest.sharpe)} (t ≈ ${num(t1.backtest.tstat, 1)}). It was also down ${pct(-t1.backtest.drawdownCapital, 0)} of its starting capital at one point, and charges took ${pct(t1.backtest.chargeShare, 0)} of the profit. That is within reach of luck, and it led to a second version.`, document.querySelector('[data-model="trident-1"]'));
  const p12 = pair('trident-1', 'trident-2');
  if (t1?.backtest && t2?.backtest && p12) fill('lesson', `The five-year Sharpe went from ${num(t1.backtest.sharpe)} to ${num(t2.backtest.sharpe)}, and ${t2.backtest.years.filter(y => y.ret > 0).length} of ${t2.backtest.years.length} years made money. It also behaves differently from Trident 1: their daily results have a correlation of ${num(p12.backtestRho)} over five years and ${num(p12.rho)} since September.`, document.querySelector('[data-model="trident-2"]'));
  const p2k = pair('trident-2', 'kestrel-1');
  if (p2k) {
    fill('lesson', `Good on its own. Its daily results, however, have a correlation of ${num(p2k.backtestRho)} with Trident 2 over five years, and ${num(p2k.rho)} since September. It is closer to a relative of Trident 2 than a new idea.`, document.querySelector('[data-model="kestrel-1"]'));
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
    row('How it ran', m => m.forward ? m.replay ? 'Replay' : 'Live paper' : '—'),
    row('Net return', m => m.forward ? span(m.forward.growth, pct(m.forward.growth)) : '—'),
    row('Trades', m => m.forward ? count.format(m.forward.trades) : '—'),
    row('Win rate', m => m.forward ? pct(m.forward.winRate) : '—'),
    row('Average win ÷ average loss', m => m.forward ? times(m.forward.payoff) : '—'),
    row('Markets', m => m.forward ? m.forward.markets.map(marketLabel).join(', ') : '—')
  ], 'Backtest and forward metrics by model');

  // Limitations
  const maxT = Math.max(...live.map(m => m.forward.tstat ?? 0));
  fill('shortSample', `I have ${notes.sessions} sessions (${esc(window)}), mostly in one kind of market. None of the agents has a t-statistic of 2 on this record yet. The highest is ${num(maxT, 1)}.`);

  // Finding 1: payoff distribution
  const medians = live.map(m => m.forward.distribution.median);
  const bests = live.map(m => m.forward.distribution.best);
  fill('f1', `I measured every trade against that agent’s average loss. The middle trade comes out between ${signedTimes(Math.min(...medians))} and ${signedTimes(Math.max(...medians))}, so close to nothing. The worst loss was ${times(-Math.min(...live.map(m => m.forward.distribution.worst)))} the average and the best win was ${times(Math.max(...bests))}. The few trades on the far right of the chart are where the money came from.`);
  setupDistribution(live);

  // Finding 2: concentration
  const shares = live.map(m => m.forward.topFiveShare);
  fill('f2', `Take away each agent’s five best sessions and ${range(shares, v => pct(v, 0))} of its profit goes with them. ${live.every(m => m.forward.netExTopFive < 0) ? 'All of them would be losing money' : live.some(m => m.forward.netExTopFive < 0) ? `${live.filter(m => m.forward.netExTopFive < 0).map(m => esc(m.name)).join(' and ')} would be losing money` : 'What is left is positive but much smaller'}. There have been more losing days than winning ones too.`);
  $('concentration-table').innerHTML = table(['Model', 'Net P&amp;L', 'Best session', 'Best 5 sessions', 'Net without best 5', 'Up / down sessions'],
    live.map(m => [esc(m.name), span(m.forward.net, money(m.forward.net)), pct(m.forward.topOneShare, 0), pct(m.forward.topFiveShare, 0), span(m.forward.netExTopFive, money(m.forward.netExTopFive)), `${m.forward.positiveSessions} / ${m.forward.negativeSessions}`]),
    'Share of forward net P&L from the best sessions');

  trimChart($('concentration-chart'), $('concentration-reading'), {format: money, label: 'Forward net P&L with and without the five best sessions, by model',
    rows: live.map(m => ({key: m.key, name: m.name, all: m.forward.net, left: m.forward.netExTopFive})),
    describe: r => `${r.name}: ${money(r.all)} in full, ${money(r.left)} without its five best sessions`});

  // Finding 3: significance
  const needed = m => m.forward?.sharpe > 0 ? Math.max(0, Math.ceil(252 * (2 / m.forward.sharpe) ** 2) - m.forward.sessions) : null;
  const strong = tests.filter(m => m.backtest.tstat >= 3).map(m => m.name);
  const weak = tests.filter(m => m.backtest.tstat < 2).map(m => `${m.name} (t ≈ ${num(m.backtest.tstat, 1)})`);
  fill('f3', `${strong.length ? `Over five years, ${strong.join(' and ')} clear${strong.length === 1 ? 's' : ''} t ≈ 3. That is the stricter bar Harvey, Liu and Zhu (2016) suggest when a lot of strategies have been tried` : 'No agent clears t ≈ 3 over five years'}${weak.length ? `. ${weak.join(', ')} does not come close` : ''}. The newer record cannot stand on its own yet. If the agents carry on as they are, they need another ${range(live.map(needed), v => String(v))} sessions to reach t = 2. Clustering of good and bad days could flatter the five-year figures, but adjusting for it changes little: ${tests.map(m => `${num(m.backtest.robustT, 1)} for ${esc(m.name)}`).join(', ')}.`);
  $('significance-table').innerHTML = table(['Model', 'Backtest t', 'Adjusted t', 'Forward t', 'Adjusted t', 'Sessions to t = 2'],
    models.map(m => [esc(m.name), num(m.backtest?.tstat, 1), num(m.backtest?.robustT, 1), num(m.forward?.tstat, 1), num(m.forward?.robustT, 1), needed(m) == null ? '—' : needed(m) === 0 ? 'Reached' : `+${needed(m)}`]),
    't-statistics before and after adjusting for serial correlation');

  // Finding 4: consistency
  const both = models.filter(m => m.forward && m.backtest);
  const busier = both.filter(m => m.forward.tradesPerSession > m.backtest.tradesPerSession).length;
  const anchor = t2 ?? both[0];
  fill('f4', anchor ? `${esc(anchor.name)} won ${pct(anchor.backtest.winRate)} of its trades in the backtest and ${pct(anchor.forward.winRate)} since. Its average win went from ${times(anchor.backtest.payoff)} to ${times(anchor.forward.payoff)} its average loss. ${busier === both.length ? 'Every agent is' : `${busier} of ${both.length} agents are`} also trading more often than in the backtest, and the reason is not clear yet.` : '');
  $('consistency-table').innerHTML = table(['Model', 'Win rate', 'Win ÷ loss', 'Trades per session'],
    both.map(m => [esc(m.name), `${pct(m.backtest.winRate)} → ${pct(m.forward.winRate)}`, `${times(m.backtest.payoff)} → ${times(m.forward.payoff)}`, `${num(m.backtest.tradesPerSession)} → ${num(m.forward.tradesPerSession)}`]),
    'Backtest to forward comparison');
  const slope = (title, format, f) => ({title, format, rows: both.map(m => ({key: m.key, name: m.name, from: f(m.backtest), to: f(m.forward)}))});
  slopeChart($('consistency-chart'), $('consistency-reading'), {ends: ['Backtest', 'Forward'], label: 'Trade behaviour in the backtest and in the forward record',
    panels: [slope('Win rate', v => pct(v), n => n.winRate), slope('Average win ÷ average loss', times, n => n.payoff), slope('Trades per session', v => num(v), n => n.tradesPerSession)],
    describe: (panel, r) => `${panel.title}, ${r.name}: ${panel.format(r.from)} in the backtest, ${panel.format(r.to)} forward`});
  $('consistency-key').innerHTML = both.map(m => `<span><i class="swatch line-key ${esc(m.key)}"></i>${esc(m.name)}</span>`).join(' ');

  // Finding 5: correlation
  if (p12 && p2k) fill('f5', `Since September, Trident 1 and Trident 2 look almost unrelated (ρ = ${num(p12.rho)}). Over five years the figure is ${num(p12.backtestRho)}, and the longer record is the better guide. Kestrel 1 and Trident 2 are close on both (${num(p2k.backtestRho)} and ${num(p2k.rho)}). That makes three agents, but closer to two ideas.`);
  $('correlation-table').innerHTML = table(['Pair', 'Five-year ρ', 'Forward ρ'],
    pairs.map(p => [`${esc(p.aName)} · ${esc(p.bName)}`, num(p.backtestRho), num(p.rho)]), 'Correlation between models');

  const names = new Map(models.map(m => [m.key, m.name]));
  const blended = keys => notes.blends.find(b => b.keys.join() === keys)?.sharpe;
  const duo = blended('trident-2,kestrel-1'), trio = blended('trident-1,trident-2,kestrel-1'), alone = blended('kestrel-1');
  if (duo && trio && alone) document.querySelector('[data-fill="f5"]').insertAdjacentHTML('beforeend',
    ` Running Trident 2 and Kestrel 1 together at equal risk gives a five-year Sharpe of ${num(duo)}. Kestrel 1 manages ${num(alone)} by itself.`);
  // Wrong turns
  if (t1?.backtest) fill('w1', `Trident 1 made money over the five years. With a t-statistic of ${num(t1.backtest.tstat, 1)}, that cannot be told apart from luck. It is still running, as a baseline for the others.`);
  if (p2k) fill('w2', `Kestrel 1 was meant to add something the Trident agents did not have. Its daily results have a correlation of ${num(p2k.backtestRho)} with Trident 2 over five years, and ${num(p2k.rho)} since September. The question of a second source of return is still open.`);
  if (duo && trio && alone) fill('w3', `Running agents together should smooth the results. Putting Trident 2 with Kestrel 1 barely moved the five-year Sharpe, from ${num(alone)} to ${num(duo)}. Adding Trident 1 as well pulled it down to ${num(trio)}.`);
  const more = models.filter(m => m.forward && m.backtest).map(m => `${esc(m.name)} went from ${num(m.backtest.tradesPerSession)} to ${num(m.forward.tradesPerSession)}`);
  fill('w6', `The agents trade more often now than they did in the backtest. In trades per session, ${list(more)}. It could be the market, or the finer data they now run on. The two have not been separated yet.`);
  $('blend-table').innerHTML = table(['Held', 'Five-year Sharpe'], notes.blends.map(b => [esc(b.keys.map(k => names.get(k)).join(' + ')), num(b.sharpe)]), 'Sharpe ratio of the models alone and combined');

  // Finding 6: costs
  const labels = {stt: 'STT', exchange_transaction: 'Exchange charges', brokerage: 'Brokerage', gst: 'GST', stamp_duty: 'Stamp duty', sebi: 'SEBI fees'};
  const parts = Object.entries(totals.breakdown).filter(([k]) => labels[k]).sort((a, b) => b[1] - a[1]);
  const whole = parts.reduce((s, [, v]) => s + v, 0);
  const share = k => (totals.breakdown[k] ?? 0) / whole;
  fill('f6', `Charges took ${pct(totals.fees / totals.gross)} of what the three agents made before costs since September, or ${money(totals.fees)}. About ${pct(share('stt'), 0)} of that is STT, a tax on every sale. To wipe out the five-year profit, charges would have to be ${list(tests.map(m => `${num(m.backtest.chargeMultiple, 1)} times as large for ${esc(m.name)}`))}.`);
  fill('itemised', `totals are rounded to ₹100 per model, and the split is estimated from the ${count.format(totals.itemised)} of ${count.format(totals.trades)} trades whose charges are itemised`);
  $('cost-bars').innerHTML = `<dl>${parts.map(([k, v]) => `<div><dt>${labels[k]}</dt><dd><span class="cost-track"><i style="width:${(v / parts[0][1] * 100).toFixed(1)}%"></i></span><span class="cost-value">${money(v)} <small>${pct(v / whole)}</small></span></dd></div>`).join('')}</dl>`;
  fillBars($('cost-bars'));
}

function verdict(name, kind, text) {
  for (const el of document.querySelectorAll(`[data-verdict="${name}"]`)) {
    el.className = `verdict ${kind}`;
    el.innerHTML = verdictIcons[kind] + esc(text);
  }
}

// Robustness tests and the one-minute summary that draws on them.
function renderTests({models, pairs, sessions}) {
  const tested = models.filter(m => m.tests), live = tested.filter(m => m.forward && m.tests.window);
  const names = ms => list(ms.map(m => esc(m.name)));
  const lead = tested.find(m => m.key === 'trident-2') ?? tested[0];
  if (!lead) return;
  const T = m => m.tests;
  const whole = v => pct(v, 0);

  // Test 1: sampling error
  const clear = tested.filter(m => T(m).annual.lo > 0), unclear = tested.filter(m => T(m).annual.lo <= 0);
  fill('t1', `${clear.length ? `For ${names(clear)}, mostly yes: the whole 95% range is above zero` : 'Not clearly for any of them'}${unclear.length ? `. For ${names(unclear)}, no: ${unclear.map(m => `${whole(T(m).annual.lossShare)} of the reshuffled histories lose money`).join('; ')}` : ''}. The ranges are wide. ${esc(lead.name)} made ${whole(T(lead).annual.observed)} a year, but anything from ${whole(T(lead).annual.lo)} to ${whole(T(lead).annual.hi)} would fit the same data. The direction is better supported than the size.`);
  verdict('t1', !unclear.length ? 'yes' : clear.length ? 'mixed' : 'no', `${clear.length} of ${tested.length} hold`);
  intervalChart($('t1-chart'), $('t1-reading'), {label: 'Average annual return with 95% range, by model', format: whole,
    rows: tested.map(m => ({key: m.key, name: m.name, ...T(m).annual})),
    describe: r => `${r.name}: published ${whole(r.observed)} a year, 95% range ${whole(r.lo)} to ${whole(r.hi)}`});
  $('t1-table').innerHTML = table(['Model', 'Published', '95% range', 'Histories that lose money'],
    tested.map(m => [esc(m.name), whole(T(m).annual.observed), `${whole(T(m).annual.lo)} to ${whole(T(m).annual.hi)}`, pct(T(m).annual.lossShare)]), 'Resampled average annual return');

  // Test 2: selection
  const survive = tested.filter(m => T(m).trials > 0), fail = tested.filter(m => !T(m).trials);
  fill('t2', `${survive.length ? `If you try enough ideas, one of them will look good by accident. These results stay above 95% confidence if I tried no more than about ${list(survive.map(m => `${count.format(T(m).trials)} independent ideas for ${esc(m.name)}`))}. Past that, luck is a fair explanation` : 'None of the agents reaches 95% confidence'}.${fail.length ? ` ${names(fail)} ${fail.length === 1 ? 'does' : 'do'} not get there even as a first try.` : ''} The count should include everything I threw away along the way. I am not publishing that number, so the whole curve is shown and can be read at any count.`);
  verdict('t2', !survive.length ? 'no' : 'mixed', survive.length ? 'Depends how many' : 'No');
  const trials = [1, 2, 3, 5, 7, 10, 15, 20, 30, 50, 70, 100, 150, 200, 300, 500, 700, 1000];
  const curve = f => tested.map(m => ({key: m.key, name: m.name, values: f(m)}));
  const chances = curve(m => trials.map(T(m).probability));
  lineChart($('t2-chart'), $('t2-reading'), {label: 'Confidence in the result by number of strategies tried', series: chances, xs: trials,
    xTicks: [1, 10, 100, 1000], xFormat: count.format, xScale: Math.log, yMin: 0, yMax: 1, yFormat: whole,
    reference: {value: .95, label: '95% confidence'},
    describe: (n, i) => `Best of ${count.format(n)}: ${chances.map(s => `${s.name} ${whole(s.values[i])}`).join(' · ')}`});
  $('t2-table').innerHTML = table(['Strategies tried', ...chances.map(s => esc(s.name))],
    [1, 3, 10, 30, 100, 300, 1000].map(n => [count.format(n), ...chances.map(s => whole(s.values[trials.indexOf(n)]))]), 'Deflated Sharpe ratio by number of strategies tried');

  // Test 3: drawdown
  // Called flattering only if it holds whichever block length the resampling uses.
  const deeper = m => T(m).blocks.map(b => b.deeperShare);
  const flattering = tested.filter(m => Math.min(...deeper(m)) > .5);
  const spread = `${whole(Math.min(...deeper(lead)))} to ${whole(Math.max(...deeper(lead)))}`;
  fill('t3', `${esc(lead.name)} was down ${whole(-T(lead).drawdown.observed)} of its starting capital at its worst. With the days reshuffled, ${whole(T(lead).drawdown.deeperShare)} of the histories fall further than that, and one in twenty falls more than ${whole(-T(lead).drawdown.lo)}${T(lead).drawdown.lo < -1 ? ', which is the entire account and more' : ''}. The exact share depends on the <a href="#appendix">block length</a>, and runs from ${spread}.`);
  verdict('t3', 'mixed', flattering.length ? 'Possibly' : 'About typical');
  $('block-table').innerHTML = table(['Model · average block', '95% range of annual return', 'Median drawdown', 'Histories with a deeper drawdown'],
    tested.flatMap(m => T(m).blocks.map(b => [`${esc(m.name)} · ${b.block} sessions`, `${whole(b.lo)} to ${whole(b.hi)}`, whole(b.drawdown), whole(b.deeperShare)])), 'Resampling results by block length');
  intervalChart($('t3-chart'), $('t3-reading'), {label: 'Maximum drawdown as a share of starting capital, by model', format: whole,
    rows: tested.map(m => ({key: m.key, name: m.name, ...T(m).drawdown})),
    describe: r => `${r.name}: recorded ${whole(r.observed)}, median ${whole(r.mid)}, 90% range ${whole(r.lo)} to ${whole(r.hi)}`});
  $('t3-table').innerHTML = table(['Model', 'Recorded', 'Median history', 'Worst 1 in 20', 'Histories that were deeper'],
    tested.map(m => [esc(m.name), ...['observed', 'mid', 'lo'].map(k => whole(T(m).drawdown[k])), whole(T(m).drawdown.deeperShare)]), 'Resampled maximum drawdown');

  // Test 4: dependence on the best sessions
  const erase = m => T(m).erase;
  fill('t4', `Take out the best ${erase(lead)} of ${count.format(T(lead).sessions)} sessions and ${esc(lead.name)} made nothing in five years. The same happens after ${list(tested.filter(m => m !== lead).map(m => `${erase(m)} for ${esc(m.name)}`))}. Missing one of those days, through a dropped data feed for example, could cost a large part of a year’s profit.`);
  verdict('t4', 'no', 'Very few');
  const steps = T(lead).removal.map((_, i) => i), kept = curve(m => T(m).removal);
  lineChart($('t4-chart'), $('t4-reading'), {label: 'Share of five-year profit left after removing the best sessions', series: kept, xs: steps,
    xTicks: steps.filter(k => k % 10 === 0), xFormat: String, yMin: -.5, yMax: 1, yFormat: whole,
    describe: (k, i) => `Without the best ${k}: ${kept.map(s => `${s.name} ${whole(s.values[i])}`).join(' · ')}`});
  $('t4-table').innerHTML = table(['Best sessions removed', ...kept.map(s => esc(s.name))],
    steps.filter(k => k % 5 === 0).map(k => [String(k), ...kept.map(s => whole(s.values[k]))]), 'Profit left after removing the best sessions');

  // Test 5: stability through time
  const recent = T(lead).rolling.at(-1).value, overall = T(lead).sharpe;
  const weaker = tested.filter(m => T(m).halves.ratio < 1), settled = tested.filter(m => Math.abs(T(m).halves.tstat) >= 2);
  fill('t5', `${weaker.length === tested.length ? 'All of them' : weaker.length ? names(weaker) : 'None of them'} earned less per session in the second half of the backtest: ${list(tested.map(m => `${esc(m.name)} kept ${whole(T(m).halves.ratio)}`))}. ${settled.length ? `For ${names(settled)} the drop is clear.` : 'The drops are small enough, next to the noise, that chance cannot be ruled out.'} Still, ${esc(lead.name)} had a Sharpe of ${num(recent)} over its last 252 sessions and ${num(overall)} over all five years. The lower number is the safer guide to what comes next.`);
  verdict('t5', weaker.length ? 'mixed' : 'yes', weaker.length ? 'Not sure yet' : 'No sign of it');
  const trailing = lead.tests.rolling.map(p => p.index), days = lead.tests.waiting.depth.map(([day]) => day);
  const monthYear = i => calendarMonth.format(new Date(days[i]));
  const rolling = curve(m => T(m).rolling.map(p => p.value)), everyValue = rolling.flatMap(s => s.values);
  lineChart($('t5-chart'), $('t5-reading'), {label: 'Sharpe ratio over the previous year, by model', series: rolling, xs: trailing,
    xTicks: Array.from({length: 4}, (_, i) => trailing[Math.round((i + .5) * (trailing.length - 1) / 4)]), xFormat: monthYear,
    yMin: Math.floor(Math.min(...everyValue)), yMax: Math.ceil(Math.max(...everyValue)), yFormat: v => num(v, 1),
    describe: (v, i) => `Year to ${monthYear(v)}: ${rolling.map(s => `${s.name} ${num(s.values[i], 1)}`).join(' · ')}`});
  $('t5-years').innerHTML = tested.map(m => {
    const peak = Math.max(...m.backtest.years.map(y => Math.abs(y.ret)));
    return `<section><h4>${esc(m.name)}</h4><dl>${m.backtest.years.map(y => `<div><dt>${esc(y.label)}</dt><dd><span class="year-track"><i class="${y.ret < 0 ? 'negative' : 'positive'}" style="width:${(Math.abs(y.ret) / peak * 100).toFixed(1)}%"></i></span><b>${whole(y.ret)}</b></dd></div>`).join('')}</dl></section>`;
  }).join('');
  fillBars($('t5-years'));

  // Tests 6 and 7: forward record against history, then against history at the same risk
  const hot = live.filter(m => T(m).risk.ratio >= 1.5 && T(m).risk.calmer > .95);
  if (live.length) {
    const top = [...live].sort((a, b) => T(b).window.below - T(a).window.below)[0];
    const extreme = T(top).window.below > .95;
    const beat = v => v === 1 ? 'all of them' : whole(v);
    fill('t6', `I compared each agent with every stretch of the same length in its own backtest. ${list(live.map(m => `${esc(m.name)} beat ${beat(T(m).window.below)}`))}. ${extreme ? `${esc(top.name)} is too far out to take at face value. ${hot.includes(top) ? 'The <a href="#test-7">next test</a> shows it was taking far more risk than before.' : 'A return towards the middle is more likely than not.'}` : 'That is in line with the backtest.'}`);
    verdict('t6', extreme ? 'mixed' : 'yes', extreme ? 'Unusually high' : 'About as expected');
    setupCone(live, lead);
    $('t6-table').innerHTML = table(['Model', 'Forward return', 'Median window', '90% of windows', 'Windows beaten', 'Losing windows', 'At backtest risk'],
      live.map(m => [esc(m.name), whole(T(m).window.observed), whole(T(m).window.mid), `${whole(T(m).window.lo)} to ${whole(T(m).window.hi)}`, whole(T(m).window.below), whole(T(m).window.losing), whole(T(m).cone.matched.path.at(-1))]), 'Forward return against backtest windows');
    fill('windowLength', String(sessions));
    fill('windowCount', count.format(T(live[0]).window.count));

    const even = live.filter(m => !hot.includes(m)), ratio = m => `${T(m).risk.ratio.toFixed(1)} times`;
    const level = m => Math.abs(T(m).risk.ratio - 1) < .15 ? `${esc(m.name)} ran at about its usual level` : `${esc(m.name)} ran at ${ratio(m)} its usual level`;
    fill('t7', hot.length ? `${names(hot)} was not. ${hot.map(m => `Its daily swings were ${ratio(m)} as large as in the backtest, at ${pct(T(m).risk.observed)} of starting capital. ${T(m).risk.calmer === 1 ? `The wildest ${sessions}-session stretch in five years only reached ${pct(T(m).risk.max)}` : `That is above ${whole(T(m).risk.calmer)} of past stretches`}`).join('. ')}. The two returns cannot be set side by side.${even.length ? ` ${list(even.map(level))}.` : ''}` : 'More or less. All of them moved about as much as they did in the backtest.');
    const still = hot.filter(m => T(m).risk.sharpeBelow > .95);
    fill('t7b', `The Sharpe ratio does not depend on size, so it allows a comparison. ${list(live.map(m => `${esc(m.name)} beat ${beat(T(m).risk.sharpeBelow)}`))} of past stretches.${still.length ? ` ${names(still)} still looks unusually good after that. Extra risk explains some of it. The rest is unexplained.` : ''}`);
    verdict('t7', hot.length ? 'no' : 'yes', hot.length ? `Not for ${list(hot.map(m => m.name))}` : 'Comparable');
    intervalChart($('t7-chart'), $('t7-reading'), {label: 'Daily volatility of the forward record against backtest windows', format: v => pct(v, Number.isInteger(+(v * 100).toFixed(6)) ? 0 : 1),
      rows: live.map(m => ({key: m.key, name: m.name, ...T(m).risk})),
      describe: r => `${r.name}: forward ${pct(r.observed)} a day, median window ${pct(r.mid)}, 90% of windows ${pct(r.lo)} to ${pct(r.hi)}`});
    $('t7-table').innerHTML = table(['Model', 'Forward daily swing', 'Most volatile window', 'Forward ÷ backtest', 'Forward Sharpe', 'Windows beaten on Sharpe'],
      live.map(m => [esc(m.name), pct(T(m).risk.observed), pct(T(m).risk.max), times(T(m).risk.ratio), num(T(m).risk.sharpe), whole(T(m).risk.sharpeBelow)]), 'Forward risk against backtest windows');
    if (hot.length) fill('riskLimit', `${hot.map(m => `${esc(m.name)} has swung ${ratio(m)} as much since September as it did in the backtest`).join('; ')}, so part of its return is simply more risk.${hot.filter(m => m.forward.markets.includes('BANKNIFTY')).map(m => ` ${esc(m.name)} has also been trading Bank NIFTY, which its backtest did not include.`).join('')} I <a href="#test-7">measured this</a> further down.`);
  }

  // Test 8: time below a previous peak
  const wait = m => T(m).waiting, stuck = tested.filter(m => wait(m).open?.sessions >= 100), done = tested.filter(m => !stuck.includes(m));
  const since = day => calendarMonth.format(new Date(day));
  fill('t8', `${stuck.map(m => `${esc(m.name)} finished the backtest ${count.format(wait(m).open.sessions)} sessions below the peak it set in ${since(wait(m).open.peak)}, and it still had not recovered`).join('. ')}${stuck.length ? '. ' : ''}${done.length ? `The longest wait was ${list(done.map(m => `${count.format(wait(m).longest.sessions)} sessions for ${esc(m.name)}`))}. ` : ''}Sitting below an old high is the usual state of things. It was true on ${list(tested.map((m, i) => `${whole(wait(m).below)}${i ? '' : ' of days'} for ${esc(m.name)}`))}.`);
  verdict('t8', 'no', `Up to ${count.format(Math.max(...tested.map(m => wait(m).longest.sessions)))} sessions`);
  // Weekly points keep the lowest close of each week, so no trough is smoothed away.
  const weeks = Array.from({length: Math.ceil(days.length / 5)}, (_, i) => [i * 5, Math.min(days.length, i * 5 + 5)]);
  const depths = tested.map(m => ({key: m.key, name: m.name, values: weeks.map(([a, b]) => Math.min(...wait(m).depth.slice(a, b).map(([, v]) => v)))}));
  depthChart($('t8-chart'), $('t8-reading'), {rows: depths, days: weeks.map(([a]) => days[a]), format: whole,
    label: 'Distance below the previous peak in the five-year backtest, by model',
    describe: i => `Week of ${dated.format(new Date(days[weeks[i][0]]))}: ${depths.map(r => `${r.name} ${whole(r.values[i])}`).join(' · ')}`});
  $('t8-table').innerHTML = table(['Model', 'Longest wait', 'From peak', 'Recovered', 'Sessions below a peak'],
    tested.map(m => { const w = wait(m).longest; return [esc(m.name), `${count.format(w.sessions)} sessions`, dated.format(new Date(w.peak)), w.recovered ? dated.format(new Date(w.recovered)) : 'Not yet', whole(wait(m).below)]; }), 'Longest time below a previous peak');

  // Wrong turns that need the slower tests
  const jump = hot[0];
  if (jump) fill('w4', `${esc(jump.name)} is up ${whole(jump.forward.growth)} since September, better than any stretch of that length in its backtest. Its days were also swinging ${T(jump).risk.ratio.toFixed(1)} times as much as before, so much of that is extra risk. It is also the weakest of the three over five years.`);
  else fill('w4', 'Nothing in the newer record stands out this way at the moment.');
  fill('w5', `An earlier version of this page said ${esc(lead.name)} had been lucky with its drawdown, because ${whole(T(lead).drawdown.deeperShare)} of reshuffled histories were worse. With other block lengths in the shuffle, the share runs from ${spread}. It still leans the same way, but the single number depended on a setting.`);

  // One-minute version
  const significant = tested.filter(m => m.backtest.tstat >= 3 && T(m).annual.lo > 0), rest = tested.filter(m => !significant.includes(m));
  fill('q1', `${significant.length ? `${names(significant)} probably did, unless a great many ideas were tried to get there.` : 'Not convincingly.'}${rest.length && significant.length ? ` ${names(rest)} cannot be told apart from luck.` : ''}`);
  verdict('q1', !significant.length ? 'no' : rest.length ? 'mixed' : 'yes', `${significant.length} of ${tested.length} models`);
  const forward = models.filter(m => m.forward), confirmed = forward.filter(m => m.forward.tstat >= 2), up = forward.filter(m => m.forward.net > 0);
  fill('q2', `${up.length === forward.length ? `All ${forward.length}` : `${up.length} of ${forward.length}`} agents are up after ${sessions} sessions, ${confirmed.length ? `and ${names(confirmed)} ${confirmed.length === 1 ? 'has' : 'have'} passed the usual bar for significance` : 'but that is too short to mean much'}.${hot.length ? ` ${names(hot)} was also taking far more risk than in its backtest.` : ''}`);
  verdict('q2', confirmed.length ? 'mixed' : 'no', confirmed.length ? 'Partly' : 'Not yet');
  fill('q3', `Very few. Without its best ${erase(lead)} days out of ${count.format(T(lead).sessions)}, ${esc(lead.name)} would have made nothing in five years.`);
  verdict('q3', 'no', 'Very few');
  fill('q4', `Yes. With the same days shuffled, ${esc(lead.name)} falls further than it really did in ${spread} of cases, depending on the shuffle.`);
  verdict('q4', 'mixed', flattering.includes(lead) ? 'Quite likely' : 'Possible');
  fill('q5', weaker.length ? `Maybe. ${weaker.length === tested.length ? 'All of them' : names(weaker)} earned less in the later years, though ${settled.length ? 'only some of the drops are clear' : 'chance cannot be ruled out'}. ${esc(lead.name)} had a Sharpe of ${num(recent)} over the last 252 sessions and ${num(overall)} over all five years.` : 'No sign of it yet.');
  verdict('q5', weaker.length ? 'mixed' : 'yes', weaker.length ? 'Not sure yet' : 'No sign');
  if (stuck.length) document.querySelector('[data-fill="q4"]').insertAdjacentHTML('beforeend', ` ${names(stuck)} finished the backtest still below a peak from ${since(wait(stuck[0]).open.peak)}.`);
  const closest = [...pairs].sort((a, b) => b.backtestRho - a.backtestRho)[0];
  if (closest) {
    fill('q6', `Not really. ${esc(closest.aName)} and ${esc(closest.bName)} move together most of the time, so closer to two.`);
    verdict('q6', 'mixed', 'About two');
  }
  $('minute').removeAttribute('aria-busy');
}

function setupCone(live, lead) {
  let model = live.includes(lead) ? lead : live[0], basis = 'recorded', chart;
  const switcher = $('cone-model');
  switcher.innerHTML = live.map(m => `<button type="button" value="${esc(m.key)}" aria-pressed="${m === model}">${esc(m.name)}</button>`).join('');
  const press = (group, value) => { for (const b of group.children) b.setAttribute('aria-pressed', String(b.value === value)); };
  function draw() {
    const cone = model.tests.cone[basis], days = model.forward.days, whole = v => pct(v, 0);
    const text = `${model.name} ${model.replay ? 'replay' : 'live paper record'}, ${basis === 'recorded' ? 'as recorded' : 'at backtest risk'}`;
    const options = {cone, model: model.key, format: whole, labels: days.map(d => dayMonth.format(new Date(d))),
      label: `${text}: forward record against the range its backtest implies`,
      describe: i => `${dayMonth.format(new Date(days[i]))}: forward ${whole(cone.path[i])} · middle half ${whole(cone.p25[i])} to ${whole(cone.p75[i])} · 90% of paths ${whole(cone.p5[i])} to ${whole(cone.p95[i])}`};
    if (chart) chart(options); else chart = fanChart($('t6-chart'), $('t6-reading'), options);
    $('cone-key').className = `swatch line-key ${model.key}`;
    $('cone-name').textContent = text;
    $('t6-reading').textContent = `Ends at ${whole(cone.path.at(-1))}, above ${whole(cone.below)} of simulated paths.`;
  }
  switcher.addEventListener('click', event => {
    const next = live.find(m => m.key === event.target.closest('button')?.value);
    if (next) { model = next; press(switcher, next.key); draw(); }
  });
  $('cone-basis').addEventListener('click', event => {
    const next = event.target.closest('button')?.value;
    if (next) { basis = next; press($('cone-basis'), next); draw(); }
  });
  draw();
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
  let lastWidth = 0, base = 0, waiting = moving();
  const climb = (y, spread) => rise([...plot.querySelectorAll('.dist-bar > :nth-child(2)')], y, {spread});
  if (waiting) {
    plot.classList.add('awaiting-bars');
    whenSeen(plot, () => { waiting = false; plot.classList.remove('awaiting-bars'); if (moving()) climb(base, 620); });
  }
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
    const edges = bins.map((b, i) => ({i, v: b.lo})).filter(({v}) => Number.isFinite(v) && v % (w < 450 ? 2 : 1) === 0);
    const xlabels = edges.map(({i, v}) => `<text x="${left + i * slot}" y="${h - 9}" text-anchor="middle">${signedTimes(v, 0)}</text>`).join('');
    const bars = bins.map((b, i) => {
      const r = Math.min(4, bw / 2), bh = bottom - y(b.count), x0 = x(i), y0 = y(b.count);
      const shape = b.count ? (bh > r ? `<path d="M${x0},${bottom}V${y0 + r}Q${x0},${y0} ${x0 + r},${y0}H${x0 + bw - r}Q${x0 + bw},${y0} ${x0 + bw},${y0 + r}V${bottom}Z"/>` : `<rect x="${x0}" y="${y0}" width="${bw}" height="${bh}"/>`) : '';
      const label = `${b.label}: ${b.count} ${b.count === 1 ? 'trade' : 'trades'}`;
      return `<g class="dist-bar ${b.lo >= 0 ? 'positive' : 'negative'}" tabindex="0" role="img" aria-label="${esc(label)}" data-label="${esc(label)}"><rect class="hit" x="${left + i * slot}" y="${top}" width="${slot}" height="${bottom - top}"/>${shape}</g>`;
    }).join('');
    const zx = left + zeroIndex * slot;
    plot.innerHTML = `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="group" aria-label="Distribution of ${esc(current.name)} trade outcomes">${grid.join('')}<line class="zero-grid" x1="${zx}" x2="${zx}" y1="${top}" y2="${bottom}" stroke-dasharray="3 3"/>${bars}${xlabels}</svg>`;
    if (force && !waiting && moving()) climb(bottom, 220);
    base = bottom;
    $('dist-caption').textContent = `${current.name} · ${n} trades · median ${signedTimes(median)}`;
    $('dist-reading').textContent = 'Hover or focus a bar to read its count.';
    $('dist-table').innerHTML = table(['Net P&amp;L ÷ average loss', 'Trades'], bins.map(b => [b.label, String(b.count)]), `${current.name} payoff distribution`);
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

// A link may point at evidence inside a closed section.
function openTo(hash) {
  const target = hash.length > 1 && $(hash.slice(1));
  if (!target) return null;
  for (let el = target.closest('details:not([open])'); el; el = el.parentElement.closest('details:not([open])')) el.open = true;
  return target;
}
addEventListener('click', event => { const link = event.target.closest?.('a[href^="#"]'); if (link) openTo(link.hash); });
addEventListener('hashchange', () => openTo(location.hash)?.scrollIntoView({behavior: 'instant'}));

// Details are opened for paper, where they cannot be clicked, and restored afterwards.
let closed = [];
addEventListener('beforeprint', () => {
  closed = [...document.querySelectorAll('main details:not([open])')];
  for (const el of closed) el.open = true;
});
addEventListener('afterprint', () => { for (const el of closed) el.open = false; });

let touched = false;
for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) addEventListener(type, () => { touched = true; }, {once: true, passive: true});

(async () => {
  try {
    const response = await fetch('data/portfolio.json', {cache: 'no-cache'});
    if (!response.ok) throw Error('Archive unavailable');
    const agents = await withResearch(readAgents(await response.text()).map(a => a.hasResults ? calculatePerformance(a) : a));
    const notes = researchNotes(agents, {tests: false});
    render(notes);
    setupLab(agents);
    setupDeal(agents);
    $('download-csv').addEventListener('click', () => downloadCloses(agents));
    $('save-pdf').addEventListener('click', () => print());
    // The resampling tests take a moment, so let the page paint and respond between models.
    for (const model of notes.models) {
      await new Promise(resolve => setTimeout(resolve));
      model.tests = modelTests(agents.find(a => a.key === model.key));
    }
    renderTests(notes);
    // The figures above a linked section arrive after the browser has jumped to it.
    const target = openTo(location.hash);
    if (!touched) target?.scrollIntoView({behavior: 'instant'});
  } catch (error) {
    console.error(error);
    $('notes-asof').textContent = 'The published record could not be loaded.';
    $('notes-glance').removeAttribute('aria-busy');
    $('minute').hidden = true;
  }
})();
