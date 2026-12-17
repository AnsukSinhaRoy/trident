// Research-note statistics derived from the published archives only.
// Inputs: agents after calculatePerformance() and withResearch(). No strategy logic lives here.
import {periodStats, fixedCapitalYears} from './research.mjs';
import {entrySizes} from './portfolio.mjs';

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

// A trade's premium at entry: bought or received, summed over every leg.
export function entryPremium(trade) {
  return sum((trade.fills ?? []).filter(f => f.stage === 'entry').map(f => f.units * f.price));
}

// Ten-point bins of net P&L as a share of entry premium, with open-ended tails.
export const RETURN_BINS = (() => {
  const bins = [{lo: -Infinity, hi: -0.4, label: '< −40%'}];
  for (let lo = -40; lo < 100; lo += 10) {
    const fmt = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) + '%';
    bins.push({lo: lo / 100, hi: (lo + 10) / 100, label: `${fmt(lo)} to ${fmt(lo + 10)}`});
  }
  bins.push({lo: 1, hi: Infinity, label: '≥ +100%'});
  return bins;
})();

export function returnDistribution(trades) {
  const values = trades.map(t => {
    const premium = entryPremium(t);
    return premium > 0 ? t.net / premium : null;
  }).filter(v => v !== null);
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
    trades: backtest.trades, tradesPerSession: backtest.trades / sessions,
    winRate: backtest.trades ? backtest.wins / backtest.trades : null,
    payoff: avgWin && avgLoss ? avgWin / avgLoss : null,
    chargeShare: backtest.gains ? backtest.fees / (s.net + backtest.fees) : null
  };
}

function forwardNotes(agent) {
  const trades = agent.trades;
  const nets = trades.map(t => t.net);
  const daily = agent.daily.map(d => d.net);
  const ranked = [...daily].sort((a, b) => b - a);
  const top = k => sum(ranked.slice(0, k));
  const holds = trades.filter(t => Number.isFinite(t.entry) && Number.isFinite(t.exit)).map(t => (t.exit - t.entry) / 60);
  const lots = trades.map(t => Math.max(...entrySizes(t).map(s => s.lots ?? 0))).filter(n => n > 0);
  // Some ledger rows carry only a charge total; the component split uses itemised rows.
  const breakdown = {};
  const itemised = trades.filter(t => Object.keys(t.chargeBreakdown ?? {}).length);
  for (const t of itemised) for (const [k, v] of Object.entries(t.chargeBreakdown)) breakdown[k] = (breakdown[k] ?? 0) + v;
  return {
    first: agent.daily[0]?.day, last: agent.daily.at(-1)?.day,
    sessions: daily.length, trades: trades.length,
    tradesPerSession: daily.length ? trades.length / daily.length : null,
    net: agent.net, gross: agent.gross, fees: agent.fees,
    growth: agent.net / agent.startingCapital,
    winRate: agent.winRate,
    payoff: payoff(nets.filter(n => n > 0), nets.filter(n => n < 0)),
    sharpe: agent.sharpe,
    tstat: agent.sharpe === null ? null : agent.sharpe * Math.sqrt(daily.length / 252),
    chargeShare: agent.gross > 0 ? agent.fees / agent.gross : null,
    breakdown, itemised: itemised.length,
    medianHold: median(holds),
    lots: lots.length ? [Math.min(...lots), Math.max(...lots)] : null,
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

const tradeKey = t => `${t.entry}|${t.underlying}|${t.strike}|${t.optionType}`;

export function researchNotes(agents) {
  const models = agents.filter(a => a.hasResults || a.backtest).map(agent => ({
    key: agent.key, name: agent.name, family: agent.family,
    capital: agent.startingCapital ?? agent.backtest?.start,
    backtest: backtestNotes(agent.backtest),
    forward: agent.hasResults ? forwardNotes(agent) : null
  }));
  const live = agents.filter(a => a.hasResults);
  const pairs = [];
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    const [a, b] = [live[i], live[j]];
    const byDay = agent => new Map(agent.daily.map(d => [d.day, d.net / agent.startingCapital]));
    const da = byDay(a), db = byDay(b);
    const days = [...da.keys()].filter(d => db.has(d));
    const keysA = new Set(a.trades.map(tradeKey)), keysB = new Set(b.trades.map(tradeKey));
    const shared = [...keysA].filter(k => keysB.has(k)).length;
    pairs.push({
      a: a.key, b: b.key, aName: a.name, bName: b.name, days: days.length,
      rho: correlation(days.map(d => da.get(d)), days.map(d => db.get(d))),
      shared, aTrades: a.trades.length, bTrades: b.trades.length
    });
  }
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
  return {models, pairs, totals, sessions,
    first: models.find(m => m.forward)?.forward.first, last: models.find(m => m.forward)?.forward.last};
}
