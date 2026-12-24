// Prints the statistics the site shows, for tests/test_crosscheck.py to compare with Python's.
import {readFileSync} from 'node:fs';
import {readAgents} from '../dist/portfolio.mjs';
import {calculatePerformance} from '../dist/metrics.mjs';
import {periodStats, fixedCapitalYears} from '../dist/research.mjs';
import {dailyPnl, pnlSharpe} from '../dist/robustness.mjs';
import {researchNotes} from '../dist/notes-metrics.mjs';

const data = name => readFileSync(new URL(`../dist/data/${name}.json`, import.meta.url), 'utf8');
const research = JSON.parse(data('research'));
const agents = readAgents(data('portfolio')).map(calculatePerformance)
  .map(a => ({...a, backtest: research.find(r => r.id === a.key)?.backtest}));
const notes = researchNotes(agents);

const models = Object.fromEntries(notes.models.map(m => {
  const {backtest} = agents.find(a => a.key === m.key), s = periodStats(backtest), yearly = fixedCapitalYears(backtest);
  return [m.key, {
    backtest: {sessions: m.backtest.sessions, net: s.net, cagr: s.cagr, average_annual: yearly.average, drawdown: s.drawdown,
      drawdown_of_capital: yearly.drawdownPct, sharpe: s.sharpe, sortino: s.sortino, pnl_sharpe: pnlSharpe(dailyPnl(backtest)),
      longest_wait: m.tests.waiting.longest.sessions, wait_is_open: !m.tests.waiting.longest.recovered,
      best_days_to_zero: m.tests.erase, cost_multiple: m.backtest.chargeMultiple, win_rate: m.backtest.winRate,
      deeper_share: m.tests.drawdown.deeperShare},
    forward: {sessions: m.forward.sessions, trades: m.forward.trades, net: m.forward.net, growth: m.forward.growth,
      win_rate: m.forward.winRate, risk_ratio: m.tests.risk.ratio, calmer_windows: m.tests.risk.calmer}
  }];
}));
console.log(JSON.stringify({models,
  correlations: Object.fromEntries(notes.pairs.map(p => [`${p.a}+${p.b}`, p.backtestRho])),
  blends: Object.fromEntries(notes.blends.filter(b => b.keys.length > 1).map(b => [b.keys.join('+'), b.sharpe]))}));
