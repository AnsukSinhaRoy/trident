import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dailyPnl, maxDrawdown, neweyWest, resample, normalCdf, deflatedSharpe, trialsSurvived,
  removalCurve, sessionsToErase, halves, windowRank, robustness} from '../dist/robustness.mjs';
import {periodStats, fixedCapitalYears} from '../dist/research.mjs';

const research = JSON.parse(readFileSync(new URL('../dist/data/research.json', import.meta.url), 'utf8'));
const accounts = new Map(research.map(r => [r.id, r.backtest]));

// Deterministic normal noise, so that the statistics can be checked against a known truth.
function noise(n, seed) {
  let s = seed;
  const u = () => (s = s * 48271 % 2147483647) / 2147483647;
  return Array.from({length: n}, () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u()));
}

test('daily P&L and drawdown agree with the published account statistics', () => {
  for (const [id, account] of accounts) {
    const pnl = dailyPnl(account), s = periodStats(account);
    assert.ok(Math.abs(pnl.reduce((a, b) => a + b, 0) - s.net) < 0.01, id);
    assert.ok(Math.abs(maxDrawdown(pnl) - s.drawdown) < 0.01, id);
    const r = robustness({backtest: account});
    assert.ok(Math.abs(r.annual.observed - fixedCapitalYears(account).average) < 1e-9, id);
    assert.ok(Math.abs(r.drawdown.observed - fixedCapitalYears(account).drawdownPct) < 1e-9, id);
  }
});

test('normal distribution matches reference values', () => {
  for (const [z, p] of [[0, .5], [1.96, .9750021], [-1.6448536, .05], [3, .9986501]]) {
    assert.ok(Math.abs(normalCdf(z) - p) < 1e-6);
  }
});

test('Newey-West matches the plain t without correlation and shrinks it with positive correlation', () => {
  const x = noise(4000, 11).map(v => v + .05);
  const m = x.reduce((a, b) => a + b) / x.length;
  const plain = m / Math.sqrt(x.reduce((s, v) => s + (v - m) ** 2, 0) / x.length / x.length);
  assert.ok(Math.abs(neweyWest(x, 0) - plain) < 1e-9);
  assert.ok(Math.abs(neweyWest(x) - plain) < .35);
  let prior = 0;
  const ar = noise(4000, 12).map(v => (prior = .6 * prior + v) + .15);
  assert.ok(neweyWest(ar, 20) < .7 * neweyWest(ar, 0));
});

test('bootstrap is reproducible, ordered and covers a known mean', () => {
  const options = {capital: 1, years: 5};
  const [id, account] = [...accounts][1];
  const a = resample(dailyPnl(account), {capital: account.start, years: 5, paths: 300});
  assert.deepEqual(a, resample(dailyPnl(account), {capital: account.start, years: 5, paths: 300}), id);
  for (const r of [a.annual, a.drawdown]) assert.ok(r.lo < r.mid && r.mid < r.hi);
  let covered = 0;
  for (let i = 0; i < 100; i++) {
    const r = resample(noise(400, 1000 + i * 7).map(v => v + .1), {...options, paths: 200}).annual;
    covered += Number(r.lo <= .1 * 400 / 5 && .1 * 400 / 5 <= r.hi);
  }
  assert.ok(covered >= 85, `95% interval covered the truth ${covered} times in 100`);
});

test('deflated Sharpe falls with more trials and does not reward the best of many noise series', () => {
  for (const account of accounts.values()) {
    const p = deflatedSharpe(dailyPnl(account));
    const curve = [1, 2, 3, 10, 100, 1000].map(p);
    assert.ok(curve.every((v, i) => v >= 0 && v <= 1 && (!i || v < curve[i - 1])));
  }
  // Best of 50 pure-noise strategies, repeated 60 times: rarely significant once deflated.
  let naive = 0, deflated = 0;
  for (let k = 0; k < 60; k++) {
    const series = Array.from({length: 50}, (_, i) => noise(500, 1 + k * 977 + i * 31));
    const probabilities = series.map(deflatedSharpe);
    const best = probabilities.reduce((b, p) => p(1) > b(1) ? p : b);
    naive += Number(best(1) > .95);
    deflated += Number(best(50) > .95);
  }
  assert.ok(naive > 45, `selection makes noise look significant (${naive} of 60)`);
  assert.ok(deflated <= 9, `deflation removes most of it (${deflated} of 60)`);
  const pnl = dailyPnl(accounts.get('trident-2')), n = trialsSurvived(pnl), p = deflatedSharpe(pnl);
  assert.ok(p(n) >= .95 && p(n + 1) < .95);
  assert.equal(trialsSurvived(dailyPnl(accounts.get('trident-1'))), 0);
});

test('removal, halves and window ranks follow their definitions', () => {
  assert.deepEqual(removalCurve([4, -2, 3, 5], 2), [1, .5, .1]);
  assert.equal(sessionsToErase([4, -2, 3, 5]), 3);
  assert.equal(sessionsToErase([-1, 1]), null);
  for (const account of accounts.values()) {
    const pnl = dailyPnl(account), k = sessionsToErase(pnl), curve = removalCurve(pnl, k);
    assert.ok(curve[k] <= 0 && curve[k - 1] > 0);
  }
  assert.equal(halves([3, 5, 1, 3]).ratio, .5);
  const w = windowRank([1, 2, 3, 4], 2, 5);
  assert.deepEqual([w.count, w.below], [3, 1 / 3]);
});
