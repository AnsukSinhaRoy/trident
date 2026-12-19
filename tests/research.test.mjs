import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {periodStats, periods, paperAccount, sharedWindow, navSeries} from '../dist/research.mjs';
import {readAgents, selectAgent, latestSession, ledgerURL, entrySizes, ledgerTotals} from '../dist/portfolio.mjs';
import {calculatePerformance} from '../dist/metrics.mjs';

const data = name => readFileSync(new URL('../dist/data/' + name + '.json', import.meta.url), 'utf8');
const agents = JSON.parse(data('research'));
const expected = [
  ['trident-1', 500000, 354832.26, 1476, 645, '11.32', 28],
  ['trident-2', 500000, 4338856.79, 1630, 789, '57.42', 41],
  ['kestrel-1', 1500000, 6801969.05, 2110, 1102, '40.79', 43]
];

for (const [id, start, net, trades, wins, cagr, positive] of expected) {
  test(id + ' matches the completed backtest and reconciles every period', () => {
    const account = agents.find(a => a.id === id).backtest;
    const s = periodStats(account);
    assert.equal(account.closes.length, 1233);
    assert.deepEqual([s.first,s.last], ['2021-05-27','2026-05-27']);
    assert.deepEqual([s.start, +s.net.toFixed(2), account.trades, account.wins, (100*s.cagr).toFixed(2)],
      [start, net, trades, wins, cagr]);
    for (const [mode, count] of [['run', 5], ['calendar', 6], ['month', 61]]) {
      const rows = periods(account, mode);
      assert.equal(rows.length, count);
      assert.equal(rows.at(-1).last, s.last);
      assert.ok(Math.abs(rows.reduce((sum, r) => sum + r.net, 0) - s.net) < 0.01);
      assert.ok(Math.abs(rows.reduce((p, r) => p * (1+r.growth), 1) - 1 - s.growth) < 1e-10);
      if (mode === 'month') assert.equal(rows.filter(row => row.net > 0).length, positive);
    }
  });
}

test('account analysis matches the five annual rows and daily-close risk figures', () => {
  const account = agents.find(a => a.id === 'kestrel-1').backtest;
  const s = periodStats(account);
  assert.deepEqual(periods(account, 'run').map(r => Math.round(r.net)),
    [1803248, 2137703, 264858, 1543113, 1053046]);
  assert.deepEqual([s.sharpe.toFixed(2), s.sortino.toFixed(2), Math.round(s.drawdown),
    s.drawdownPeak, s.trough, s.green, s.red, s.flat],
    ['1.74','3.92',-691526,'2024-02-07','2024-04-25',357,413,463]);
});

test('all tick accounts reconcile through the same session and keep their capital bases', () => {
  const ledger = readAgents(data('portfolio'));
  assert.equal(selectAgent(ledger, 'trident'), selectAgent(ledger, 'trident-1'));
  assert.equal(selectAgent(ledger, null).key, 'trident-2');
  const accounts = [];
  for (const [key, capital, count, previous, close, latestCount, net] of [
    ['trident-1', 500000, 162, 1079499.57, 1079499.57, 0, 0],
    ['trident-2', 500000, 127, 1128655.34, 1116056.35, 3, -12598.99],
    ['kestrel-1', 1500000, 153, 2032844.81, 2020245.82, 3, -12598.99]
  ]) {
    const profile = calculatePerformance(selectAgent(ledger, key));
    const account = paperAccount(profile);
    accounts.push(account);
    assert.equal(account.start, capital);
    assert.equal(account.trades, count);
    assert.equal(account.closes.length, 71);
    assert.equal(account.closes[0][0], '2026-09-07');
    assert.deepEqual(account.closes.slice(-2).map(([day, v]) => [day, +v.toFixed(2)]),
      [['2026-12-17', previous], ['2026-12-18', close]]);
    const session = latestSession(profile);
    assert.equal(session.trades.length, latestCount);
    assert.equal(session.net, net);
    assert.equal(session.trades.reduce((total,t) => total + Math.round(t.net*100), 0), Math.round(net*100));
    assert.ok(session.trades.every((t,i) => !i || t.exit <= session.trades[i-1].exit));
    assert.equal(ledgerURL(profile, session.day), 'execution.html?agent=' + key + '&day=2026-12-18#ledger');
  }
  assert.equal(sharedWindow(accounts)[0].closes.length, 71);
});

test('the public ledger exposes fills without engine names or decision logic', () => {
  const ledger = readAgents(data('portfolio'));
  const allowed = ['id','day','underlying','strike','expiry','optionType','entry','exit',
    'gross','charges','fills','chargeBreakdown'];
  const fillKeys = ['side','time','lots','units','price','charge','stage','optionType'];
  for (const profile of ledger) {
    assert.equal(new Set(profile.trades.map(t => t.id)).size, profile.trades.length);
    for (const t of profile.trades) {
      assert.ok(Object.keys(t).every(k => allowed.includes(k)));
      assert.ok(t.fills.every(f => Object.keys(f).every(k => fillKeys.includes(k))));
      assert.deepEqual([...new Set(t.fills.map(f => f.stage))].sort(), ['entry','exit']);
      assert.equal([...new Set(t.fills.map(f => f.optionType))].sort().join(' + '), t.optionType);
    }
  }
  const kestrel = selectAgent(ledger, 'kestrel-1');
  assert.equal(kestrel.trades.find(t => t.day === '2026-12-16' && t.optionType === 'CE + PE').fills.length, 4);
});

test('public export contains only account aggregates and ordered daily closing values', () => {
  assert.equal(agents.length, 3);
  for (const agent of agents) {
    assert.ok(Object.keys(agent).every(k => ['id','name','family','backtest'].includes(k)));
    const account = agent.backtest;
    assert.ok(Object.keys(account).every(k => ['start','closes','trades','wins','gains','fees','provisional','rebased'].includes(k)));
    let last = '';
    for (const point of account.closes) {
      assert.equal(point.length, 2);
      assert.match(point[0], /^\d{4}-\d{2}-\d{2}$/);
      assert.ok(point[0] > last && Number.isFinite(point[1]));
      last = point[0];
    }
  }
});

test('Trident 2 is the default model, with separate family members and a consistent capital basis', () => {
  const models = agents.map(a => ({...a, key:a.id}));
  assert.equal(selectAgent(models, null).key, 'trident-2');
  assert.deepEqual(models.filter(a => a.family === 'Trident').map(a => a.backtest.start), [500000, 500000]);
  assert.equal(models.find(a => a.family === 'Kestrel').backtest.start, 1500000);
  assert.equal(selectAgent(models, 'trident-1').backtest.rebased, true);
});

test('family comparisons align daily closes and use the opening balance before the shared window', () => {
  const aligned = sharedWindow([
    {start:100,closes:[['2026-01-01',105],['2026-01-02',110],['2026-01-05',116]]},
    {start:100,closes:[['2026-01-02',120],['2026-01-05',140],['2026-01-06',130]]}
  ]);
  assert.deepEqual(aligned.map(a => a.start), [105,100]);
  assert.deepEqual(aligned.map(a => a.closes.length), [2,2]);
  assert.deepEqual(aligned.map(a => a.closes.at(-1)[1]), [116,140]);
});

test('comparison curves preserve rupee balances across different capital bases', () => {
  const accounts = sharedWindow(agents.map(a => a.backtest));
  assert.deepEqual(accounts.map(a => navSeries(a)[0]), [500000,500000,1500000]);
  for (const [i, account] of accounts.entries()) {
    const series = navSeries(account);
    assert.equal(series.length, account.closes.length + 1);
    assert.equal(series.at(-1), agents[i].backtest.closes.at(-1)[1]);
    assert.deepEqual(series.slice(1), account.closes.map(point => point[1]));
  }
});

test('ledger totals follow filters and paired entry sizes stay separate', () => {
  const models = readAgents(data('portfolio'));
  const kestrel = calculatePerformance(selectAgent(models, 'kestrel-1'));
  const trades = kestrel.trades.filter(t => t.day === '2026-12-16');
  assert.deepEqual(ledgerTotals(trades), {net:-12963.17, charges:450.67});
  assert.deepEqual(ledgerTotals(trades.filter(t => t.strike === 25950)), {net:-9412.59, charges:189.09});
  assert.deepEqual(ledgerTotals([]), {net:0, charges:0});
  const paired = trades.find(t => t.optionType === 'CE + PE');
  assert.deepEqual(entrySizes(paired), [
    {type:'PE', lots:3, units:195}, {type:'CE', lots:3, units:195}
  ]);
  const fill = paired.fills[0];
  assert.deepEqual(entrySizes({fills:[fill, fill]}), [{type:'PE', lots:6, units:390}]);
});
