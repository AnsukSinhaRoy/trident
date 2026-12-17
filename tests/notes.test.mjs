import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readAgents} from '../dist/portfolio.mjs';
import {calculatePerformance} from '../dist/metrics.mjs';
import {researchNotes, correlation, returnDistribution, RETURN_BINS} from '../dist/notes-metrics.mjs';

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
  const t = {net: -50, fills: [{stage: 'entry', units: 10, price: 10}, {stage: 'exit', units: 10, price: 5}]};
  assert.equal(returnDistribution([t]).median, -0.5);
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
    const itemised = a.trades.filter(t => Object.keys(t.chargeBreakdown ?? {}).length);
    assert.equal(f.itemised, itemised.length);
    const parts = Object.values(f.breakdown).reduce((s, v) => s + v, 0);
    const charged = itemised.reduce((s, t) => s + t.charges, 0);
    assert.ok(Math.abs(parts - charged) < itemised.length * 0.01 + 1, `${a.key} itemised components sum to their charges`);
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
