import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {dailyPnl, dealer, resample, maxDrawdown, PATHS} from '../dist/robustness.mjs';
import {walk, averageLevel, ORDER, STEPS} from '../dist/fill-demo.mjs';
import {spread} from '../dist/notes-charts.mjs';
import {percent, inr} from '../dist/research.mjs';

const dist = new URL('../dist/', import.meta.url);
const accounts = JSON.parse(readFileSync(new URL('data/research.json', dist), 'utf8'));

test('the reshuffling animation ends on the share that Test 3 reports', () => {
  for (const {id, backtest} of accounts) {
    const pnl = dailyPnl(backtest), observed = maxDrawdown(pnl), deal = dealer(pnl);
    let deeper = 0;
    for (let p = 0; p < PATHS; p++) if (deal().worst / backtest.start < observed / backtest.start) deeper++;
    assert.equal(deeper / PATHS, resample(pnl, {capital: backtest.start, years: 5}).drawdown.deeperShare, id);
  }
});

test('a dealt history is built from recorded sessions and marks its own deepest fall', () => {
  const pnl = dailyPnl(accounts[1].backtest), {order, path, worst, from, to} = dealer(pnl)();
  let equity = 0;
  order.forEach((source, k) => { equity += pnl[source]; assert.ok(Math.abs(path[k] - equity) < 1e-6); });
  assert.ok(from < to && Math.abs(path[to] - (from < 0 ? 0 : path[from]) - worst) < 1e-6);
});

test('the illustrated order takes the nearest price first and never more than is shown', () => {
  assert.deepEqual(walk([1, 2, 3], 2.5), [1, 1.5, 0]);
  assert.deepEqual(walk([1, 1], 5), [1, 1]);
  assert.ok(averageLevel > 0, 'the average fill is worse than the benchmark, so there is slippage to show');
  assert.ok(ORDER > 0 && STEPS.every((end, i) => !i || end > STEPS[i - 1]));
});

test('labels are kept apart, in order and inside the panel', () => {
  const out = spread([100, 98, 20], 15, 104);
  assert.ok(out[0] <= 104 && out[0] - out[1] >= 15 && out[1] > out[2]);
  assert.deepEqual(spread([10, 40, 80], 15, 100), [10, 40, 80]);
});

test('negative figures use a minus sign everywhere', () => {
  assert.equal(percent(-.277), '−27.7%');
  assert.equal(inr(-138505), '−₹1,38,505');
  assert.equal(inr(5), '₹5');
});

test('every animated module respects reduced motion', () => {
  // interface.js only batches layout reads into a frame. It moves nothing.
  for (const name of readdirSync(dist).filter(name => /\.(mjs|js)$/.test(name) && name !== 'interface.js')) {
    const code = readFileSync(new URL(name, dist), 'utf8');
    if (/requestAnimationFrame|\.animate\(/.test(code))
      assert.match(code, /prefers-reduced-motion|moving\(\)|reducedMotion|from '\.\/motion\.mjs'/, name);
  }
});
