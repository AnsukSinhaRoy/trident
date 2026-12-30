// Research-note statistics derived from the published archives only.
// Inputs: agents after calculatePerformance() and withResearch(). No strategy logic lives here.
import {periodStats, fixedCapitalYears, drawdowns, underwater} from './research.mjs';
import {dailyPnl, neweyWest, robustness, blendSharpe, equalRisk, shape} from './robustness.mjs';

const sum = xs => xs.reduce((a, b) => a + b, 0);
const mean = xs => xs.length ? sum(xs) / xs.length : null;
const median = xs => {
  if (!xs.length) return null;
  const a = [...xs].sort((x, y) => x - y), m = (a.length - 1) / 2;
  return (a[Math.floor(m)] + a[Math.ceil(m)]) / 2;
};

export function correlation(a, b) {
  const n = Math.min(a.length, b.length);
  if (n < 3) return null;
  const ma = mean(a.slice(0, n)), mb = mean(b.slice(0, n));
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return da && db ? num / Math.sqrt(da * db) : null;
}

// Trade results in units of the model's own average loss, in half-unit bins with open tails.
// The scale compares models without publishing where any of them places its exits.
export const RETURN_BINS = (() => {
  const text = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v);
  const bins = [{lo: -Infinity, hi: -3, label: 'below −3×'}];
  for (let lo = -3; lo < 5; lo += .5) bins.push({lo, hi: lo + .5, label: `${text(lo)}× to ${text(lo + .5)}×`});
  bins.push({lo: 5, hi: Infinity, label: '+5× or more'});
  return bins;
})();

export function returnDistribution(trades) {
  const unit = -mean(trades.map(t => t.net).filter(n => n < 0));
  const values = unit > 0 ? trades.map(t => t.net / unit) : [];
  return {
    count: values.length,
    worst: values.length ? Math.min(...values) : null,
    best: values.length ? Math.max(...values) : null,
    median: median(values),
    bins: RETURN_BINS.map(bin => ({...bin, count: values.filter(v => v >= bin.lo && v < bin.hi).length}))
  };
}

function payoff(wins, losses) {
  const w = mean(wins), l = mean(losses);
  return w !== null && l ? w / -l : null;
}

function backtestNotes(backtest) {
  if (!backtest) return null;
  const s = periodStats(backtest);
  const yearly = fixedCapitalYears(backtest);
  const sessions = backtest.closes.length;
  const years = (Date.parse(s.last) - Date.parse(s.first)) / (365.25 * 86400000);
  const losses = backtest.trades - backtest.wins;
  // Average loss is implied by total winning P&L minus net P&L; break-even trades count as losses here.
  const avgWin = backtest.wins ? backtest.gains / backtest.wins : null;
  const avgLoss = losses ? (backtest.gains - s.net) / losses : null;
  return {
    first: s.first, last: s.last, sessions, years,
    cagr: s.cagr, drawdownPct: s.drawdownPct, sharpe: s.sharpe,
    // Sizes do not scale with the balance, so returns and drawdown are also read against starting capital.
    capital: backtest.start, averageAnnual: yearly.average, drawdownCapital: yearly.drawdownPct,
    years: yearly.years.map(({label, ret}) => ({label, ret})),
    tstat: s.sharpe === null ? null : s.sharpe * Math.sqrt((sessions - 1) / 252),
    robustT: neweyWest(dailyPnl(backtest)),
    equalRisk: equalRisk(dailyPnl(backtest), {capital: backtest.start, years: yearly.years.map(y => y.ret)}),
    shape: shape(dailyPnl(backtest), backtest.start),
    trades: backtest.trades, tradesPerSession: backtest.trades / sessions,
    winRate: backtest.trades ? backtest.wins / backtest.trades : null,
    payoff: avgWin && avgLoss ? avgWin / avgLoss : null,
    chargeShare: backtest.gains ? backtest.fees / (s.net + backtest.fees) : null,
    // How many times today's charges would have to grow before the profit was gone.
    chargeMultiple: s.net > 0 && backtest.fees ? 1 + s.net / backtest.fees : null
  };
}

function forwardNotes(agent) {
  const trades = agent.trades;
  const nets = trades.map(t => t.net);
  const daily = agent.daily.map(d => d.net);
  const ranked = [...daily].sort((a, b) => b - a);
  const top = k => sum(ranked.slice(0, k));
  // The archive publishes each model's charge total and its mix, not the charges on single trades.
  const {chargeMix, itemised} = agent.totals;
  const breakdown = Object.fromEntries(Object.entries(chargeMix).map(([k, share]) => [k, share * agent.fees]));
  return {
    first: agent.daily[0]?.day, last: agent.daily.at(-1)?.day, days: agent.daily.map(d => d.day),
    sessions: daily.length, trades: trades.length,
    tradesPerSession: daily.length ? trades.length / daily.length : null,
    net: agent.net, gross: agent.gross, fees: agent.fees,
    growth: agent.net / agent.startingCapital,
    winRate: agent.winRate,
    payoff: payoff(nets.filter(n => n > 0), nets.filter(n => n < 0)),
    sharpe: agent.sharpe,
    tstat: agent.sharpe === null ? null : agent.sharpe * Math.sqrt(daily.length / 252),
    robustT: daily.length > 20 ? neweyWest(daily) : null,
    chargeShare: agent.gross > 0 ? agent.fees / agent.gross : null,
    breakdown, itemised,
    markets: [...new Set(trades.map(t => t.underlying).filter(Boolean))],
    positiveSessions: daily.filter(n => n > 0.5).length,
    negativeSessions: daily.filter(n => n < -0.5).length,
    bestSession: ranked[0] ?? null, worstSession: ranked.at(-1) ?? null,
    topOneShare: agent.net > 0 ? top(1) / agent.net : null,
    topFiveShare: agent.net > 0 ? top(5) / agent.net : null,
    netExTopFive: agent.net - top(5),
    distribution: returnDistribution(trades)
  };
}

// Daily backtest P&L of two models on the sessions they share.
function alignedPnl(a, b) {
  const byDay = account => { const pnl = dailyPnl(account); return new Map(account.closes.map(([day], i) => [day, pnl[i]])); };
  const da = byDay(a), db = byDay(b);
  const days = [...da.keys()].filter(day => db.has(day));
  return [days.map(day => da.get(day)), days.map(day => db.get(day))];
}

// Time spent below a previous peak in the backtest.
function waiting(backtest) {
  const spells = drawdowns(backtest), depth = underwater(backtest);
  return {
    longest: spells.reduce((a, b) => b.sessions > a.sessions ? b : a, spells[0]),
    open: spells.find(spell => !spell.recovered) ?? null,
    below: depth.filter(([, value]) => value < -.5).length / depth.length,
    depth: depth.map(([day, value]) => [day, value / backtest.start])
  };
}

// The slower tests for one model. The page runs these one model at a time so it stays responsive.
export function modelTests(agent) {
  if (!agent.backtest) return null;
  return {...robustness({backtest: agent.backtest, forward: agent.hasResults ? agent.daily.map(d => d.net) : []}),
    waiting: waiting(agent.backtest)};
}

export function researchNotes(agents, {tests = true} = {}) {
  const models = agents.filter(a => a.hasResults || a.backtest).map(agent => ({
    key: agent.key, name: agent.name, family: agent.family,
    capital: agent.startingCapital ?? agent.backtest?.start,
    backtest: backtestNotes(agent.backtest),
    replay: Boolean(agent.tickReplay),
    forward: agent.hasResults ? forwardNotes(agent) : null,
    tests: tests ? modelTests(agent) : null
  }));
  const live = agents.filter(a => a.hasResults);
  const pairs = [];
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    const [a, b] = [live[i], live[j]];
    const byDay = agent => new Map(agent.daily.map(d => [d.day, d.net / agent.startingCapital]));
    const da = byDay(a), db = byDay(b);
    const days = [...da.keys()].filter(d => db.has(d));
    pairs.push({
      a: a.key, b: b.key, aName: a.name, bName: b.name, days: days.length,
      rho: correlation(days.map(d => da.get(d)), days.map(d => db.get(d))),
      backtestRho: a.backtest && b.backtest ? correlation(...alignedPnl(a.backtest, b.backtest)) : null
    });
  }
  // Would holding the models together help? Each is scaled to the same volatility first.
  const tested = agents.filter(a => a.backtest);
  const blend = keys => {
    const chosen = keys.map(key => tested.find(a => a.key === key)?.backtest);
    if (chosen.some(b => !b)) return null;
    const shared = chosen.map(b => new Map(b.closes.map(([day], i) => [day, i])));
    const days = [...shared[0].keys()].filter(day => shared.every(m => m.has(day)));
    return blendSharpe(chosen.map((b, j) => { const pnl = dailyPnl(b); return days.map(day => pnl[shared[j].get(day)]); }));
  };
  const blends = [['trident-1'], ['trident-2'], ['kestrel-1'], ['trident-2', 'kestrel-1'], ['trident-1', 'trident-2', 'kestrel-1']]
    .map(keys => ({keys, sharpe: blend(keys)})).filter(b => b.sharpe !== null);
  const totals = {trades: 0, itemised: 0, fees: 0, gross: 0, backtestTrades: 0, breakdown: {}};
  for (const m of models) {
    totals.backtestTrades += m.backtest?.trades ?? 0;
    if (!m.forward) continue;
    totals.trades += m.forward.trades;
    totals.itemised += m.forward.itemised;
    totals.fees += m.forward.fees;
    totals.gross += m.forward.gross;
    for (const [k, v] of Object.entries(m.forward.breakdown)) totals.breakdown[k] = (totals.breakdown[k] ?? 0) + v;
  }
  const sessions = Math.max(0, ...models.map(m => m.forward?.sessions ?? 0));
  return {models, pairs, blends, totals, sessions,
    first: models.find(m => m.forward)?.forward.first, last: models.find(m => m.forward)?.forward.last};
}
