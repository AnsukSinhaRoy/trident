import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readAgents} from '../dist/portfolio.mjs';
import {calculatePerformance} from '../dist/metrics.mjs';
import {researchNotes, correlation, returnDistribution, RETURN_BINS} from '../dist/notes-metrics.mjs';
import {closesCsv} from '../dist/export-csv.mjs';

const data = name => readFileSync(new URL('../dist/data/' + name + '.json', import.meta.url), 'utf8');
const research = JSON.parse(data('research'));
const agents = readAgents(data('portfolio')).map(calculatePerformance)
  .map(a => ({...a, backtest: research.find(r => r.id === a.key)?.backtest}));
const notes = researchNotes(agents);
const model = key => notes.models.find(m => m.key === key);

test('correlation is bounded and symmetric', () => {
  assert.equal(correlation([1, 2, 3, 4], [2, 4, 6, 8]).toFixed(12), '1.000000000000');
  assert.equal(correlation([1, 2, 3, 4], [8, 6, 4, 2]).toFixed(12), '-1.000000000000');
  assert.equal(correlation([1, 2], [1, 2]), null);
  for (const p of notes.pairs) assert.ok(p.rho >= -1 && p.rho <= 1);
});

test('payoff distribution bins every trade exactly once', () => {
  for (const m of notes.models.filter(m => m.forward)) {
    const d = m.forward.distribution;
    assert.equal(d.bins.length, RETURN_BINS.length);
    assert.equal(d.bins.reduce((s, b) => s + b.count, 0), d.count);
    assert.equal(d.count, m.forward.trades);
  }
  // Results are scaled by the average loss (here 50), never by premium or price.
  const d = returnDistribution([{net: -40}, {net: -60}, {net: 100}]);
  assert.deepEqual([d.worst, d.median, d.best], [-1.2, -0.8, 2]);
});

test('backtest notes agree with the published five-year figures', () => {
  const t2 = model('trident-2').backtest;
  assert.equal(t2.sessions, 1233);
  assert.equal((100 * t2.cagr).toFixed(2), '57.42');
  assert.equal(t2.trades, 1630);
  assert.ok(Math.abs(t2.tstat - t2.sharpe * Math.sqrt(1232 / 252)) < 1e-12);
  assert.equal(notes.totals.backtestTrades, 1476 + 1630 + 2110);
});

test('forward notes reconcile with the ledger totals', () => {
  for (const a of agents) {
    const f = model(a.key).forward;
    assert.equal(f.trades, a.trades.length);
    assert.ok(Math.abs(f.net - a.net) < 0.01);
    assert.ok(Math.abs(f.netExTopFive + [...a.daily.map(d => d.net)].sort((x, y) => y - x).slice(0, 5).reduce((s, v) => s + v, 0) - a.net) < 0.01);
    // Shares are published to three decimals, so the parts can miss the total by a few tenths of a percent.
    const parts = Object.values(f.breakdown).reduce((s, v) => s + v, 0);
    assert.ok(Math.abs(parts / a.fees - 1) < 0.004, `${a.key} charge mix covers the total`);
  }
  assert.ok(Math.abs(notes.totals.fees - agents.reduce((s, a) => s + a.fees, 0)) < 0.01);
});

test('fixed-capital years reconcile with the five-year backtest', async () => {
  const {fixedCapitalYears, periodStats} = await import('../dist/research.mjs');
  for (const {id, backtest} of research) {
    const f = fixedCapitalYears(backtest);
    assert.equal(f.years.length, 5, id);
    const net = f.years.reduce((s, y) => s + y.net, 0);
    assert.ok(Math.abs(net - periodStats(backtest).net) < 0.01, id);
    assert.ok(Math.abs(f.average - net / backtest.start / 5) < 1e-12, id);
    assert.ok(f.average >= f.compounded, id);
  }
  const t2 = fixedCapitalYears(research.find(r => r.id === 'trident-2').backtest);
  assert.equal((100 * t2.average).toFixed(1), '173.6');
  assert.equal((100 * t2.drawdownPct).toFixed(1), '-66.5');
});

// The fixed-capital view assumes position sizes do not grow with the balance.
// If a future export compounds, daily P&L would scale with equity and this check fails.
test('backtest daily P&L does not scale with the balance', () => {
  for (const {id, backtest} of research) {
    const {start, closes} = backtest;
    const half = Math.floor(closes.length / 2);
    const moves = closes.map(([, v], i) => Math.abs(v - (i ? closes[i - 1][1] : start)));
    const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
    const growth = mean(closes.slice(half).map(c => c[1])) / mean(closes.slice(0, half).map(c => c[1]));
    const pnl = mean(moves.slice(half)) / mean(moves.slice(0, half));
    assert.ok(pnl < Math.max(1.5, growth * 0.75), `${id}: P&L ratio ${pnl.toFixed(2)}, balance ratio ${growth.toFixed(2)}`);
  }
});

test('the forward comparison reports unequal risk before it reports a rank', () => {
  const risk = key => model(key).tests.risk;
  assert.equal(risk('trident-1').ratio.toFixed(1), '3.2');
  assert.equal(risk('trident-1').calmer, 1);
  assert.ok(risk('trident-1').observed > risk('trident-1').max);
  for (const m of notes.models) {
    const {cone, window} = m.tests;
    assert.ok(Math.abs(cone.recorded.path.at(-1) - m.forward.growth) < 1e-9, m.key);
    assert.ok(Math.abs(window.observed - m.forward.growth) < 1e-9, m.key);
    assert.equal(cone.recorded.path.length, m.forward.sessions);
  }
});

test('blends cover the same sessions and keep single models at their own Sharpe ratio', () => {
  const at = keys => notes.blends.find(b => b.keys.join() === keys).sharpe;
  assert.deepEqual([at('trident-2'), at('kestrel-1'), at('trident-2,kestrel-1'), at('trident-1,trident-2,kestrel-1')]
    .map(v => v.toFixed(2)), ['1.59', '1.73', '1.75', '1.51']);
});

test('equal-risk figures change size but not quality', () => {
  for (const m of notes.models) {
    const r = m.backtest.equalRisk;
    // A published year averages 246.6 sessions, while the Sharpe ratio assumes 252.
    assert.ok(Math.abs(r.annual / .1 - r.sharpe * m.backtest.sessions / 5 / 252) < 1e-9, m.key);
    assert.ok(Math.abs(r.drawdown / r.annual - m.backtest.drawdownCapital / m.backtest.averageAnnual) < 1e-9, m.key);
  }
  assert.deepEqual(notes.models.map(m => (100 * m.backtest.equalRisk.drawdown).toFixed(1)), ['-19.4', '-6.0', '-8.6']);
});

test('the drawdown claim is checked at several block lengths', () => {
  for (const m of notes.models) {
    const {blocks, drawdown} = m.tests;
    assert.deepEqual(blocks.map(b => b.block), [5, 10, 20, 60]);
    assert.equal(blocks[1].deeperShare, drawdown.deeperShare);
  }
});

test('the slow tests can be left for later without changing the rest of the notes', () => {
  const quick = researchNotes(agents, {tests: false});
  assert.ok(quick.models.every(m => m.tests === null));
  assert.deepEqual(quick.models.map(m => m.backtest), notes.models.map(m => m.backtest));
});

test('the exported closes hold daily balances only and add up to the published result', () => {
  const [head, ...rows] = closesCsv(agents).trim().split('\r\n').map(line => line.split(','));
  assert.deepEqual(head, ['record', 'date', 'model', 'closing_balance_inr', 'net_pnl_inr']);
  assert.ok(rows.every(row => row.length === head.length && /^\d{4}-\d\d-\d\d$/.test(row[1])));
  for (const agent of agents.filter(a => a.backtest)) {
    const own = rows.filter(row => row[0] === 'backtest' && row[2] === agent.name);
    assert.equal(own.length, agent.backtest.closes.length);
    const total = own.reduce((sum, row) => sum + Number(row[4]), 0);
    assert.ok(Math.abs(total - (agent.backtest.closes.at(-1)[1] - agent.backtest.start)) < 1);
  }
});
