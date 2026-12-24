import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dailyPnl, maxDrawdown, neweyWest, resample, normalCdf, deflatedSharpe, trialsSurvived,
  removalCurve, sessionsToErase, halves, windowRank, robustness, pnlSharpe, riskMatch, forwardCone, rollingSharpe,
  expectedShortfall, blendSharpe, stress, breakingPoints} from '../dist/robustness.mjs';
import {periodStats, fixedCapitalYears, drawdowns, underwater} from '../dist/research.mjs';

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

test('risk match separates a bigger bet from a better one', () => {
  const history = noise(1200, 5).map(v => v + .05);
  const window = noise(80, 640).map(v => v + .05);
  const same = riskMatch(history, window), tripled = riskMatch(history, window.map(v => 3 * v));
  assert.ok(Math.abs(tripled.ratio / same.ratio - 3) < 1e-9);
  assert.equal(tripled.calmer, 1);
  // Tripling the size changes neither the Sharpe ratio nor its rank.
  assert.ok(Math.abs(tripled.sharpe - same.sharpe) < 1e-9);
  assert.equal(tripled.sharpeBelow, same.sharpeBelow);
});

test('forward cone is ordered, widens with time and contains a typical path', () => {
  const history = noise(1200, 5).map(v => v + .05);
  let inside = 0;
  for (let k = 0; k < 60; k++) {
    const c = forwardCone(history, noise(60, 9000 + 13 * k).map(v => v + .05), {capital: 1, paths: 400});
    assert.ok(c.p5.every((v, i) => v <= c.p25[i] && c.p25[i] <= c.p50[i] && c.p50[i] <= c.p75[i] && c.p75[i] <= c.p95[i]));
    assert.ok(c.p95.at(-1) - c.p5.at(-1) > c.p95[4] - c.p5[4]);
    inside += Number(c.path.at(-1) >= c.p5.at(-1) && c.path.at(-1) <= c.p95.at(-1));
  }
  assert.ok(inside >= 46, `90% band held the outcome ${inside} times in 60`);
  const pnl = dailyPnl(accounts.get('trident-2'));
  const forward = pnl.slice(0, 71);
  const plain = forwardCone(pnl, forward, {capital: 1}), half = forwardCone(pnl, forward, {capital: 1, scale: 2});
  assert.deepEqual(plain.p50, half.p50);
  assert.ok(Math.abs(plain.path.at(-1) - 2 * half.path.at(-1)) < 1e-6);
});

test('rolling Sharpe ends on the last session and matches a direct calculation', () => {
  const pnl = dailyPnl(accounts.get('kestrel-1')), points = rollingSharpe(pnl);
  assert.equal(points.at(-1).index, pnl.length - 1);
  assert.ok(points[0].index >= 251);
  assert.equal(points.at(-1).value, pnlSharpe(pnl.slice(-252)));
  assert.equal(expectedShortfall([5, -10, -20, 1], .5), -15);
});

test('drawdown spells agree with the published maximum and never overlap', () => {
  const spells = drawdowns({start: 100, closes: [['a', 110], ['b', 90], ['c', 105], ['d', 110], ['e', 120], ['f', 115]]});
  assert.deepEqual(spells.map(s => [s.peak, s.trough, s.recovered, s.depth, s.sessions]),
    [['a', 'b', 'd', -20, 3], ['e', 'f', null, -5, 1]]);
  for (const [id, account] of accounts) {
    const all = drawdowns(account), s = periodStats(account);
    assert.ok(Math.abs(all[0].depth - s.drawdown) < .01, id);
    assert.deepEqual([all[0].peak, all[0].trough], [s.drawdownPeak, s.trough], id);
    assert.ok(all.filter(spell => !spell.recovered).length <= 1, id);
    assert.ok(all.reduce((sum, spell) => sum + spell.sessions, 0) <= account.closes.length, id);
    assert.ok(Math.abs(Math.min(...underwater(account).map(([, v]) => v)) - s.drawdown) < .01, id);
  }
  const open = drawdowns(accounts.get('trident-1'))[0];
  assert.deepEqual([open.peak, open.recovered, open.sessions], ['2024-06-07', null, 483]);
});

test('blending rewards independent series and ignores copies', () => {
  const a = noise(3000, 21).map(v => v + .05), b = noise(3000, 77).map(v => v + .05);
  assert.ok(Math.abs(blendSharpe([a, a.map(v => 5 * v)]) - pnlSharpe(a)) < 1e-9);
  assert.ok(blendSharpe([a, b]) > 1.2 * Math.min(pnlSharpe(a), pnlSharpe(b)));
});

test('stress settings reduce profit as described and breaking points remove it exactly', () => {
  const total = xs => xs.reduce((a, b) => a + b, 0);
  for (const [id, account] of accounts) {
    const pnl = dailyPnl(account), fees = account.fees, net = total(pnl);
    assert.deepEqual(stress(pnl, {fees}), pnl, id);
    assert.ok(Math.abs(total(stress(pnl, {fees, costs: 2})) - (net - fees)) < .01, id);
    assert.ok(Math.abs(total(stress(pnl, {fees, haircut: .4})) - .6 * net) < .01, id);
    const best = Math.max(...pnl);
    assert.ok(Math.abs(total(stress(pnl, {fees, missed: 1})) - (net - best)) < .01, id);
    const setting = {fees, costs: 1.5, missed: 3, haircut: .1}, limit = breakingPoints(pnl, setting);
    for (const key of ['costs', 'haircut']) {
      if (total(stress(pnl, {...setting, [key]: key === 'costs' ? 1 : 0})) <= 0) continue;
      assert.ok(Math.abs(total(stress(pnl, {...setting, [key]: limit[key]}))) < .01, `${id} ${key}`);
    }
    assert.equal(breakingPoints(pnl, {fees}).missed, sessionsToErase(pnl), id);
    assert.ok(Math.abs(breakingPoints(pnl, {fees}).costs - (1 + net / fees)) < 1e-6, id);
  }
});
