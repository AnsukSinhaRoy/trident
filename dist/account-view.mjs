import {navSeries, periodStats, periods, fixedCapitalYears, percent, inr, sharedWindow, paperAccount, drawdowns, underwater, RESTATED} from './research.mjs';
import {dailyPnl, expectedShortfall, riskMatch} from './robustness.mjs';
import {downloadCloses} from './export-csv.mjs';
import {calculatePerformance} from './metrics.mjs';
import {performanceURL} from './portfolio.mjs';
import {plot, mark} from './account-chart.mjs';
import {moving, whenSeen, fillBars} from './motion.mjs';
const $ = id => document.getElementById(id);
const date = day => new Date(day).toLocaleDateString('en-GB', {timeZone:'UTC', day:'numeric', month:'short', year:'numeric'});
const fixed = n => n == null ? '—' : n.toFixed(2);
const terms = rows => rows.map(([key, value, note]) => `<div><dt>${key}</dt><dd>${value}</dd>${note ? `<dd class="term-note">${note}</dd>` : ''}</div>`).join('');
const signed = n => (n > 0 ? '+' : '') + percent(n, Math.abs(n) < 0.0005 ? 2 : 1);
const lakh = n => '₹' + (n / 100000).toLocaleString('en-IN', {maximumFractionDigits: 1}) + ' lakh';
const annualLabels = capital => ['Year', 'On balance', 'On ' + lakh(capital), 'Net P&L', 'Opening', 'Closing', 'Max drawdown', 'Sharpe', 'Sortino'];
const bar = (n, scale) => `<span class="${n < 0 ? 'negative' : 'positive'}">${signed(n)}<i style="width:${100*Math.abs(n)/scale}%"></i></span>`;

// The page banner draws the outline of the account on show.
const announce = account => dispatchEvent(new CustomEvent('ceryn:account', {detail: navSeries(account)}));

function annualTable(account, mode) {
  const rows = periods(account, mode);
  const capital = account.start;
  const yearly = fixedCapitalYears(account);
  const labels = annualLabels(capital);
  const scale = Math.max(...rows.flatMap(row => [Math.abs(row.growth), Math.abs(row.net / capital)]), 0.001);
  $('annual-basis').textContent = (mode === 'run'
    ? 'Each year starts on 27 May. The final year includes the closing balance on 27 May 2026. '
    : 'January to December. The first and last years cover only the months in the backtest. ') +
    `“On balance” divides each year's P&L by that year's opening balance. Position sizes do not grow with the balance, so “On ${lakh(capital)}” divides the same P&L by the original capital, as if profits were withdrawn each year.`;
  const body = rows.map((row, i) => {
    const partial = mode === 'calendar' && (i === 0 || i === rows.length - 1);
    const cells = [
      bar(row.growth, scale), bar(row.net / capital, scale),
      inr(row.net), inr(row.start), inr(row.end),
      `${inr(row.drawdown)} <small>${percent(row.drawdownPct)}</small>`, fixed(row.sharpe), fixed(row.sortino)
    ];
    return `<tr><th scope="row">${row.label}${partial ? ' <small>Partial</small>' : ''}</th>` +
      cells.map((cell, j) => `<td data-label="${labels[j+1]}">${cell}</td>`).join('') + '</tr>';
  });
  const foot = mode === 'run' ? `<tfoot><tr><th scope="row">Five years</th>` +
    `<td data-label="${labels[1]}">${signed(yearly.cagr)} <small>CAGR</small></td>` +
    `<td data-label="${labels[2]}">${signed(yearly.average)} <small>Average</small></td>` +
    `<td data-label="${labels[3]}">${inr(yearly.years.reduce((sum, year) => sum + year.net, 0))}</td>` +
    `<td colspan="2"></td><td data-label="${labels[6]}">${percent(yearly.drawdownPct)} <small>of ${lakh(capital)}</small></td><td colspan="2"></td></tr></tfoot>` : '';
  $('annual-table').innerHTML = `<table aria-labelledby="annual-title"><thead><tr>${
    labels.map(label => `<th scope="col">${label}</th>`).join('')
  }</tr></thead><tbody>${body.join('')}</tbody>${foot}</table>`;
  fillBars($('annual-table'));
}

function monthlyReturns(account) {
  const months = periods(account, 'month');
  const up = months.filter(row => row.net > 0).length;
  $('monthly-note').textContent = `${up} of ${months.length} months finished positive. The first and last months are partial. Darker shading marks larger moves.`;
  const names = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  const rows = new Map();
  for (const {label, growth, net} of months) {
    const [year, month] = label.split('-');
    if (!rows.has(year)) rows.set(year, Array(12).fill('<span aria-hidden="true"></span>'));
    const name = names[Number(month)-1];
    const tint = Math.min(34, 6 + Math.abs(growth) * 250);
    const color = growth < 0 ? 'negative' : 'positive';
    const value = signed(growth);
    rows.get(year)[Number(month)-1] =
      `<span style="--tint:${tint}%;--tone:var(--${color})" title="${name} ${year} · ${inr(net)}"><b>${name}</b> ${value}</span>`;
  }
  $('months').innerHTML = '<div class="month-head"><span></span>' + names.map(n => `<span>${n}</span>`).join('') +
    '</div>' + [...rows].map(([year, cells]) => `<div><strong>${year}</strong>${cells.join('')}</div>`).join('');
  const grid = $('months');
  if (!moving() || grid.dataset.filled) return;
  grid.dataset.filled = 'true';
  grid.classList.add('awaiting-marks');
  // The sixty months arrive in the order they happened.
  whenSeen(grid, () => {
    grid.classList.remove('awaiting-marks');
    if (moving()) grid.querySelectorAll('[title]').forEach((cell, i) => cell.animate(
      [{opacity: 0, transform: 'scale(.72)'}, {opacity: 1, transform: 'none'}],
      {duration: 320, delay: i * 14, easing: 'cubic-bezier(.2,.75,.25,1)', fill: 'backwards'}));
  }, .3);
}



function drawdownTable(account, spells) {
  const labels = ['Peak', 'Lowest close', 'Recovered', 'Depth', 'Of peak', 'Of ' + lakh(account.start), 'Sessions'];
  const deepest = spells.slice(0, 5), scale = Math.abs(deepest[0].depth);
  const longest = spells.reduce((a, b) => b.sessions > a.sessions ? b : a);
  const below = underwater(account).filter(([, value]) => value < -.5).length / account.closes.length;
  $('drawdowns-note').textContent = `The account closed below an earlier peak on ${percent(below, 0)} of sessions. ` +
    `Select a row to see it on the chart. The longest wait was ${longest.sessions.toLocaleString('en-IN')} sessions, from ${longest.peak ? date(longest.peak) : 'the opening balance'}` +
    (longest.recovered ? ` to ${date(longest.recovered)}.` : ', and it had not ended when the record did.');
  const rows = deepest.map(spell => {
    const cells = [date(spell.trough), spell.recovered ? date(spell.recovered) : 'Not yet',
      `<span class="negative">${inr(spell.depth)}<i style="width:${100 * spell.depth / -scale}%"></i></span>`,
      percent(spell.ofPeak), percent(spell.ofCapital), spell.sessions.toLocaleString('en-IN')];
    return `<tr><th scope="row"><button type="button" class="spell" aria-pressed="false" aria-label="Show on the chart: drawdown from ${spell.peak ? date(spell.peak) : 'the opening balance'}">${spell.peak ? date(spell.peak) : 'Opening balance'}</button></th>` +
      cells.map((cell, i) => `<td data-label="${labels[i + 1]}">${cell}</td>`).join('') + '</tr>';
  });
  $('drawdowns-table').innerHTML = `<table aria-labelledby="drawdowns-title"><thead><tr>${
    labels.map(label => `<th scope="col">${label}</th>`).join('')
  }</tr></thead><tbody>${rows.join('')}</tbody></table>`;
  fillBars($('drawdowns-table'));
  const buttons = [...$('drawdowns-table').querySelectorAll('.spell')];
  $('drawdowns-table').onclick = event => {
    const row = event.target.closest('tbody tr'), i = row ? row.sectionRowIndex : -1;
    if (i < 0) return;
    const on = buttons[i].getAttribute('aria-pressed') !== 'true', {peak, recovered, depth} = deepest[i];
    buttons.forEach((button, j) => button.setAttribute('aria-pressed', String(on && i === j)));
    if (on && $('chart-mode').querySelector('[value=compare][aria-pressed=true]')) $('chart-mode').querySelector('[value=balance]').click();
    mark(on ? {from: peak, to: recovered, label: inr(depth).replace('-', '−')} : null);
    if (on) document.querySelector('.account-figure').scrollIntoView({block: 'center', behavior: moving() ? 'smooth' : 'instant'});
  };
  return {below, longest};
}

function switchView(id, handler) {
  const group = $(id);
  group.onclick = event => {
    const button = event.target.closest('button');
    if (!button) return;
    for (const item of group.children) item.setAttribute('aria-pressed', String(item === button));
    handler(button.value);
  };
  handler(group.querySelector('[aria-pressed=true]').value);
}

export function showAccount(account, agents, ticks, agent) {
  $('download-closes').onclick = () =>
    downloadCloses([agent.hasResults ? calculatePerformance(agent) : agent], `ceryn-${agent.key}-daily-closes`);
  announce(account);
  const s = periodStats(account);
  const count = account.closes.length;
  $('archive-period').textContent = `${date(s.first)} – ${date(s.last)} · ${count.toLocaleString('en-IN')} sessions`;
  const source = ticks ? (agent.tickReplay ? 'Recorded tick replay · NIFTY options' : 'Recorded sessions · Paper trading')
    : 'Five-year backtest · NIFTY options · One-minute data';
  $('record-source').textContent = source + (ticks ? ' · Simulated fills after costs' : ' · Net of costs') +
    (account.rebased ? ' · Original daily P&L rebased to ₹5 lakh, with trade sizes unchanged.' : '') +
    (account.provisional?.length ? ` · Provisional data for ${account.provisional.map(date).join(', ')}` : '');
  const yearly = ticks ? null : fixedCapitalYears(account);
  $('headlines').innerHTML = terms(ticks ? [
    ['Net return', signed(s.growth), `over ${count} sessions`],
    ['Max drawdown', percent(s.drawdown / s.start), `of ${lakh(s.start)} · ${inr(s.drawdown)}`],
    ['Net P&L', inr(s.net), `on ${lakh(s.start)}`],
    ['Closing balance', inr(s.end), date(s.last)],
    ['Closed trades', account.trades, `${percent(account.wins / account.trades, 0)} profitable`]
  ] : [
    ['Average annual return', percent(yearly.average), `of ${lakh(s.start)}, before compounding`],
    ['Max drawdown', percent(yearly.drawdownPct), `of ${lakh(s.start)} · ${inr(s.drawdown)}`],
    ['Net P&L', inr(s.net), `on ${lakh(s.start)}`],
    ['Net return', signed(s.growth), 'over five years'],
    ['CAGR', percent(s.cagr, 1), 'on the growing balance']
  ]);
  mark(null);
  const peers = agents.filter(v => ticks ? v.hasResults : v.backtest);
  const shared = sharedWindow(peers.map(v => ticks ?
    paperAccount(calculatePerformance(v)) : v.backtest));
  const comparison = peers.map((v,i) => ({name:v.name, key:v.key, account:shared[i]}));
  $('chart-mode').querySelector('[value=compare]').hidden = shared.length < 2;
  switchView('chart-mode', mode => {
    const compare = mode === 'compare';
    plot(compare ? shared[0] : account, comparison, mode, date, agent.key);
    if (compare) {
      const dates = shared[0].closes;
      $('curve-caption').prepend(`Shared sessions · ${date(dates[0][0])} – ${date(dates.at(-1)[0])}. `);
    }
  });
  $('annual').hidden = $('monthly').hidden = ticks;
  if (!ticks) {
    switchView('year-mode', mode => annualTable(account, mode));
    monthlyReturns(account);
  }
  const spells = drawdowns(account);
  $('drawdowns').hidden = !spells.length;
  const wait = spells.length ? drawdownTable(account, spells) : null;
  const losses = account.gains - s.net;
  $('risk-stats').innerHTML = terms([
    ['Sharpe', fixed(s.sharpe)], ['Sortino', fixed(s.sortino)],
    ['Best day', inr(s.best)], ['Worst day', inr(s.worst)],
    ['Average of the worst 5% of days', inr(expectedShortfall(dailyPnl(account)))],
    ['Sessions below a peak', wait ? percent(wait.below, 0) : '—'],
    ['Longest wait for a new peak', wait ? `${wait.longest.sessions.toLocaleString('en-IN')} sessions` : '—'],
    ['Largest drawdown on ' + lakh(account.start), percent(s.drawdown / account.start)],
    ['Closed trades', account.trades.toLocaleString('en-IN')],
    ['Trade win rate', account.trades ? percent(account.wins / account.trades) : '—'],
    ['Profit factor', losses > 0.01 ? fixed(account.gains / losses) : '—'],
    ['Simulated charges', inr(account.fees)]
  ]);
  const record = ticks && agent.hasResults ? calculatePerformance(agent) : null;
  $('risk-note').textContent = `${s.green} up days, ${s.red} down and ${s.flat} flat.` +
    (s.trough ? ` The largest closing drawdown was ${inr(s.drawdown)} (${percent(s.drawdownPct)} of the peak${yearly ? `, ${percent(yearly.drawdownPct)} of starting capital` : ''}) from ${date(s.drawdownPeak)} to ${date(s.trough)}.` : '') +
    (record?.markedSessions && record.drawdown < s.drawdown - 1 ? ` Counting the intraday values that were recorded, the deepest fall was ${inr(record.drawdown)}.` : '') +
    (record ? `${unevenNote(record)} ${RESTATED}` : '');
}

function comparisonTable(versions, rows, ticks) {
  const table = document.createElement('table');
  const header = table.createTHead().insertRow();
  header.append(document.createElement('th'));
  for (const version of versions) {
    const cell = document.createElement('th');
    cell.scope = 'col';
    const link = document.createElement('a');
    link.textContent = version.name;
    link.href = performanceURL(version) + (ticks ? '&view=ticks' : '');
    cell.append(link);
    header.append(cell);
  }
  const body = table.createTBody();
  for (const [name, values] of rows) {
    const tr = body.insertRow();
    const label = document.createElement('th');
    label.textContent = name;
    label.scope = 'row';
    tr.append(label);
    for (const value of values) tr.insertCell().textContent = value;
  }
  return table;
}

// The forward record and the backtest are not always the same bet, so the report says where they differ.
function unevenNote(agent) {
  if (!agent.backtest || !agent.trades?.some(t => t.underlying === 'BANKNIFTY')) return '';
  const {ratio} = riskMatch(dailyPnl(agent.backtest), agent.daily.map(d => d.net)) ?? {};
  return ` ${agent.name}’s forward record includes Bank NIFTY, which its backtest does not${ratio >= 1.5 ? `, and its daily swings were ${ratio.toFixed(1)} times its backtest level` : ''}.`;
}

export function showFamily(versions, ticks) {
  const accounts = sharedWindow(versions.map(v => ticks ?
    paperAccount(calculatePerformance(v)) : v.backtest));
  if (!accounts.length) throw Error('No common dates');
  announce(accounts.at(-1));
  const summaries = accounts.map(periodStats);
  const {first, last} = summaries[0];
  $('archive-period').textContent = `${date(first)} – ${date(last)} · ${accounts[0].closes.length.toLocaleString('en-IN')} shared sessions`;
  const rows = [
    ['Starting NAV', s => inr(s.start)], ['Closing NAV', s => inr(s.end)],
    ['Net P&L', s => inr(s.net)],
    ['Max drawdown', s => inr(s.drawdown)], ['Sharpe', s => fixed(s.sharpe)],
    ['Sortino', s => fixed(s.sortino)]
  ];
  const rebased = versions.filter(v => v.backtest.rebased).map(v => v.name);
  $('record-source').textContent = ticks
    ? 'Recorded ticks · Simulated fills after costs · Comparison ends at the last shared close.'
    : 'Five-year backtests · NIFTY options · Net of costs.' +
      (rebased.length ? ` ${rebased.join(', ')} uses the original daily P&L rebased to ₹5 lakh.` : '');
  $('headlines').hidden = $('chart-mode').hidden = $('monthly').hidden = $('drawdowns').hidden = $('risk-stats').hidden = $('account-actions').hidden = true;
  $('family-summary').hidden = false;
  $('family-summary').replaceChildren(comparisonTable(versions, rows.map(([label, fmt]) => [label, summaries.map(fmt)]), ticks));
  plot(accounts[0], versions.map((v, i) => ({name:v.name, key:v.key, account:accounts[i]})), 'compare', date);
  $('annual').hidden = ticks;
  if (!ticks) switchView('year-mode', mode => {
    const series = accounts.map(a => periods(a, mode));
    $('annual-basis').textContent = mode === 'run' ? 'Closing NAV for each year starting 27 May. The last year includes the close on 27 May 2026.'
      : 'Closing NAV by calendar year. The first and last years are partial.';
    const years = series[0].map(({label}, i) => [label, series.map(rows => inr(rows[i].end))]);
    $('annual-table').replaceChildren(comparisonTable(versions, years, ticks));
    $('annual-table').classList.add('family-years');
  });
  document.querySelector('.account-details h2').textContent = 'Comparison method';
  $('risk-note').textContent = 'Each line shows the return on that account’s opening balance after costs. Drawdown and risk ratios use daily closes on shared dates. Select a model name in the table for its full report.' +
    (ticks ? versions.map(v => unevenNote(calculatePerformance(v))).join('') + ' ' + RESTATED : '');
}
