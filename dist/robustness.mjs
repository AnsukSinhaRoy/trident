// Robustness statistics for the research notes. Every input is a published series of
// daily net P&L in rupees; nothing here depends on, or describes, how a model trades.
const sum = xs => xs.reduce((a, b) => a + b, 0);
const mean = xs => sum(xs) / xs.length;
const deviation = xs => {
  const m = mean(xs);
  return Math.sqrt(sum(xs.map(x => (x - m) ** 2)) / (xs.length - 1));
};
const quantile = (sorted, p) => sorted[Math.round(p * (sorted.length - 1))];
const ascending = xs => Float64Array.from(xs).sort();

export function dailyPnl({start, closes}) {
  let prior = start;
  return closes.map(([, value]) => { const change = value - prior; prior = value; return change; });
}

export function maxDrawdown(pnl) {
  let equity = 0, peak = 0, worst = 0;
  for (const x of pnl) {
    equity += x;
    if (equity > peak) peak = equity;
    if (equity - peak < worst) worst = equity - peak;
  }
  return worst;
}

// Newey-West t-statistic: allows for serial correlation and changing volatility.
export function neweyWest(xs, lag = Math.floor(4 * (xs.length / 100) ** (2 / 9))) {
  const n = xs.length, m = mean(xs), e = xs.map(x => x - m);
  let variance = sum(e.map(x => x * x)) / n;
  for (let l = 1; l <= lag; l++) {
    let cov = 0;
    for (let i = l; i < n; i++) cov += e[i] * e[i - l];
    variance += 2 * (1 - l / (lag + 1)) * cov / n;
  }
  return variance > 0 ? m / Math.sqrt(variance / n) : null;
}

// Stationary bootstrap (Politis and Romano, 1994). The seed is fixed so that every
// visitor sees the same figures for the same archive.
export function resample(pnl, {capital, years, paths = 2000, block = 10, seed = 20260907}) {
  const n = pnl.length;
  let state = seed;
  const random = () => (state = state * 48271 % 2147483647) / 2147483647;
  const annual = [], drawdowns = [];
  for (let p = 0; p < paths; p++) {
    let i = 0, equity = 0, peak = 0, worst = 0;
    for (let k = 0; k < n; k++) {
      i = k && random() >= 1 / block ? (i + 1) % n : Math.floor(random() * n);
      equity += pnl[i];
      if (equity > peak) peak = equity;
      if (equity - peak < worst) worst = equity - peak;
    }
    annual.push(equity / capital / years);
    drawdowns.push(worst / capital);
  }
  const observed = maxDrawdown(pnl) / capital;
  const a = ascending(annual), d = ascending(drawdowns);
  return {
    paths,
    annual: {observed: sum(pnl) / capital / years, lo: quantile(a, .025), mid: quantile(a, .5), hi: quantile(a, .975),
      lossShare: annual.filter(x => x <= 0).length / paths},
    drawdown: {observed, lo: quantile(d, .05), mid: quantile(d, .5), hi: quantile(d, .95),
      deeperShare: drawdowns.filter(x => x < observed).length / paths}
  };
}

export function normalCdf(z) {
  const a = Math.abs(z) / Math.SQRT2, t = 1 / (1 + .3275911 * a);
  const tail = ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - .284496736) * t + .254829592) * t * Math.exp(-a * a) / 2;
  return z >= 0 ? 1 - tail : tail;
}
function normalQuantile(p) {
  let lo = -10, hi = 10;
  for (let i = 0; i < 70; i++) { const mid = (lo + hi) / 2; if (normalCdf(mid) < p) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}

// Deflated Sharpe ratio (Bailey and López de Prado, 2014): the confidence that the
// true Sharpe is above what luck alone would produce, after allowing for skew, fat tails and the best-of-N selection effect.
// The spread of Sharpe across trials is taken from its sampling error with no true edge.
export function deflatedSharpe(pnl) {
  const n = pnl.length, m = mean(pnl), sd = deviation(pnl), sr = m / sd;
  const skew = mean(pnl.map(x => ((x - m) / sd) ** 3));
  const kurtosis = mean(pnl.map(x => ((x - m) / sd) ** 4));
  const spread = Math.sqrt(1 - skew * sr + (kurtosis - 1) / 4 * sr * sr);
  const euler = .5772156649;
  return trials => {
    const luck = trials <= 1 ? 0 : Math.sqrt(1 / (n - 1)) *
      ((1 - euler) * normalQuantile(1 - 1 / trials) + euler * normalQuantile(1 - 1 / (trials * Math.E)));
    return normalCdf((sr - luck) * Math.sqrt(n - 1) / spread);
  };
}

// The largest number of independent trials at which the result still clears `level`.
export function trialsSurvived(pnl, level = .95, limit = 10000) {
  const probability = deflatedSharpe(pnl);
  if (probability(1) < level) return 0;
  let lo = 1, hi = limit;
  if (probability(limit) >= level) return limit;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (probability(mid) >= level) lo = mid; else hi = mid; }
  return lo;
}

// Share of total profit left after deleting the k best sessions, for k = 0…count.
export function removalCurve(pnl, count) {
  const total = sum(pnl), ranked = [...pnl].sort((a, b) => b - a);
  let left = total;
  return Array.from({length: Math.min(count, pnl.length) + 1}, (_, k) => {
    if (k) left -= ranked[k - 1];
    return left / total;
  });
}
export function sessionsToErase(pnl) {
  let left = sum(pnl), k = 0;
  if (left <= 0) return null;
  for (const best of [...pnl].sort((a, b) => b - a)) { left -= best; k++; if (left <= 0) return k; }
  return null;
}

// First half against second half: ratio of mean daily P&L and a Welch t for the difference.
export function halves(pnl) {
  const cut = Math.floor(pnl.length / 2), a = pnl.slice(0, cut), b = pnl.slice(cut);
  return {first: mean(a), second: mean(b), ratio: mean(b) / mean(a),
    tstat: (mean(b) - mean(a)) / Math.sqrt(deviation(a) ** 2 / a.length + deviation(b) ** 2 / b.length)};
}

// Where a result over `length` sessions falls among every window of that length in history.
export function windowRank(pnl, length, value) {
  const windows = [];
  let total = sum(pnl.slice(0, length));
  for (let i = length; i <= pnl.length; i++) {
    windows.push(total);
    if (i < pnl.length) total += pnl[i] - pnl[i - length];
  }
  const sorted = ascending(windows);
  return {count: windows.length, observed: value, lo: quantile(sorted, .05), mid: quantile(sorted, .5), hi: quantile(sorted, .95),
    below: windows.filter(w => w < value).length / windows.length,
    losing: windows.filter(w => w < 0).length / windows.length};
}

// Everything the research page needs for one model. `forwardNet` is the forward record's net P&L.
export function robustness({backtest, forwardNet = null, forwardSessions = 0, years = 5}) {
  const pnl = dailyPnl(backtest), capital = backtest.start;
  const window = forwardSessions > 0 && forwardSessions < pnl.length ? windowRank(pnl, forwardSessions, forwardNet) : null;
  if (window) for (const key of ['observed', 'lo', 'mid', 'hi']) window[key] /= capital;
  return {sessions: pnl.length, ...resample(pnl, {capital, years}), probability: deflatedSharpe(pnl),
    trials: trialsSurvived(pnl), removal: removalCurve(pnl, 40), erase: sessionsToErase(pnl), halves: halves(pnl), window};
}
