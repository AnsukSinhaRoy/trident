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

// Stationary bootstrap (Politis and Romano, 1994). Each call deals one new history from blocks of
// consecutive sessions and returns its path and its deepest fall. `order` says which session came
// when. Both arrays are reused by the next call. The seed is fixed so that every visitor sees the
// same figures for the same archive.
export const PATHS = 2000;
export function dealer(pnl, {block = 10, seed = 20260907} = {}) {
  const n = pnl.length, order = new Uint32Array(n), path = new Float64Array(n);
  let state = seed;
  const random = () => (state = state * 48271 % 2147483647) / 2147483647;
  return () => {
    let i = 0, equity = 0, peak = 0, worst = 0, top = -1, from = -1, to = -1;
    for (let k = 0; k < n; k++) {
      i = k && random() >= 1 / block ? (i + 1) % n : Math.floor(random() * n);
      equity += pnl[i];
      order[k] = i;
      path[k] = equity;
      if (equity > peak) { peak = equity; top = k; }
      if (equity - peak < worst) { worst = equity - peak; from = top; to = k; }
    }
    return {order, path, worst, from, to};
  };
}

export function resample(pnl, {capital, years, paths = PATHS, ...options}) {
  const deal = dealer(pnl, options), annual = [], drawdowns = [];
  for (let p = 0; p < paths; p++) {
    const {path, worst} = deal();
    annual.push(path.at(-1) / capital / years);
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

// Annualized mean over standard deviation of daily rupee P&L, without a risk-free rate.
export function pnlSharpe(pnl) {
  const sd = deviation(pnl);
  return sd > 0 ? mean(pnl) / sd * Math.sqrt(252) : null;
}

// The same daily results multiplied by one constant, so that volatility is `target` of starting
// capital a year. The Sharpe ratio is unchanged. `years` holds each year's unscaled return.
export function equalRisk(pnl, {capital, years, target = .1}) {
  const scale = target / (deviation(pnl) * Math.sqrt(252) / capital);
  return {scale, annual: mean(years) * scale, worstYear: Math.min(...years) * scale,
    drawdown: maxDrawdown(pnl) / capital * scale, sharpe: pnlSharpe(pnl)};
}

// How far daily results are from a bell curve, and whether one day says anything about the next.
export function shape(pnl, capital) {
  const m = mean(pnl), e = pnl.map(x => x - m), variance = mean(e.map(x => x * x)), sd = Math.sqrt(variance);
  return {skew: mean(e.map(x => (x / sd) ** 3)), kurtosis: mean(e.map(x => (x / sd) ** 4)),
    lagOne: sum(e.slice(1).map((x, i) => x * e[i])) / pnl.length / variance, shortfall: expectedShortfall(pnl) / capital};
}

// Was the forward record run at the backtest's risk? Compares its daily volatility and its
// Sharpe ratio with every backtest window of the same length.
export function riskMatch(pnl, forward) {
  const length = forward.length, vols = [], sharpes = [];
  for (let i = 0; i + length <= pnl.length; i++) {
    const window = pnl.slice(i, i + length);
    vols.push(deviation(window));
    sharpes.push(pnlSharpe(window) ?? 0);
  }
  const observed = deviation(forward), sharpe = pnlSharpe(forward), sorted = ascending(vols);
  return {observed, ratio: observed / deviation(pnl), lo: quantile(sorted, .05), mid: quantile(sorted, .5), hi: quantile(sorted, .95),
    max: sorted.at(-1), calmer: vols.filter(v => v < observed).length / vols.length,
    sharpe, sharpeBelow: sharpes.filter(s => s < sharpe).length / sharpes.length};
}

// The range of paths the backtest implies over the forward period, one set of quantiles per
// session. `scale` divides the forward record, to compare it at the backtest's volatility.
export function forwardCone(pnl, forward, {capital, scale = 1, paths = 2000, block = 10, seed = 20260907}) {
  const n = pnl.length, length = forward.length;
  let state = seed;
  const random = () => (state = state * 48271 % 2147483647) / 2147483647;
  const steps = Array.from({length}, () => new Float64Array(paths));
  for (let p = 0; p < paths; p++) {
    let i = 0, equity = 0;
    for (let k = 0; k < length; k++) {
      i = k && random() >= 1 / block ? (i + 1) % n : Math.floor(random() * n);
      equity += pnl[i];
      steps[k][p] = equity / capital;
    }
  }
  let equity = 0;
  const path = forward.map(x => (equity += x) / capital / scale);
  const last = steps.at(-1), below = last.filter(x => x < path.at(-1)).length / paths;
  for (const step of steps) step.sort();
  const band = p => steps.map(step => quantile(step, p));
  return {path, below, p5: band(.05), p25: band(.25), p50: band(.5), p75: band(.75), p95: band(.95)};
}

// Sharpe ratio over each trailing window, sampled every `step` sessions and ending on the last one.
export function rollingSharpe(pnl, window = 252, step = 21) {
  const points = [];
  for (let end = pnl.length; end >= window; end -= step) points.push({index: end - 1, value: pnlSharpe(pnl.slice(end - window, end))});
  return points.reverse();
}

// Mean of the worst `share` of sessions, as a (negative) rupee amount.
export function expectedShortfall(pnl, share = .05) {
  return mean([...pnl].sort((a, b) => a - b).slice(0, Math.max(1, Math.ceil(share * pnl.length))));
}

// Several daily series held together, each scaled to contribute the same volatility.
export function blendSharpe(series) {
  const scaled = series.map(pnl => { const sd = deviation(pnl); return pnl.map(x => x / sd); });
  return pnlSharpe(scaled[0].map((_, i) => sum(scaled.map(s => s[i]))));
}

// What is left of a backtest under harsher assumptions. Charges are published as one total
// per model, so extra cost and lost edge are spread evenly over the sessions that traded.
const traded = x => Math.abs(x) > .5;
export function stress(pnl, {fees, costs = 1, missed = 0, haircut = 0}) {
  const sessions = pnl.filter(traded).length, total = sum(pnl);
  const drag = (fees * (costs - 1) + haircut * total) / sessions;
  const best = new Set(pnl.map((x, i) => [x, i]).sort((a, b) => b[0] - a[0]).slice(0, missed).map(([, i]) => i));
  return pnl.map((x, i) => best.has(i) ? 0 : traded(x) ? x - drag : x);
}

// How far each assumption can go, with the others held where they are, before profit reaches zero.
export function breakingPoints(pnl, setting) {
  const left = (changes) => sum(stress(pnl, {...setting, ...changes}));
  // Profit falls in a straight line as costs rise or the edge shrinks, so two points fix the zero.
  const zero = (key, from) => {
    const a = left({[key]: from}), b = left({[key]: from + 1});
    return a <= 0 ? from : a > b ? from + a / (a - b) : null;
  };
  let missed = 0;
  while (missed < pnl.length && left({missed}) > 0) missed++;
  return {costs: zero('costs', 1), haircut: zero('haircut', 0), missed};
}

// The bootstrap's average block length is a choice, so its effect is shown.
export const BLOCKS = [5, 10, 20, 60];
export function blockSensitivity(pnl, options) {
  return BLOCKS.map(block => {
    const {annual, drawdown} = resample(pnl, {...options, block});
    return {block, lo: annual.lo, hi: annual.hi, drawdown: drawdown.mid, deeperShare: drawdown.deeperShare};
  });
}

// Everything the research page needs for one model. `forward` is the forward record's daily net P&L.
export function robustness({backtest, forward = [], years = 5}) {
  const pnl = dailyPnl(backtest), capital = backtest.start;
  const comparable = forward.length > 2 && forward.length < pnl.length;
  const window = comparable ? windowRank(pnl, forward.length, sum(forward)) : null;
  if (window) for (const key of ['observed', 'lo', 'mid', 'hi']) window[key] /= capital;
  const risk = comparable ? riskMatch(pnl, forward) : null;
  if (risk) for (const key of ['observed', 'lo', 'mid', 'hi', 'max']) risk[key] /= capital;
  return {sessions: pnl.length, sharpe: pnlSharpe(pnl), ...resample(pnl, {capital, years}), blocks: blockSensitivity(pnl, {capital, years}), probability: deflatedSharpe(pnl),
    trials: trialsSurvived(pnl), removal: removalCurve(pnl, 40), erase: sessionsToErase(pnl), halves: halves(pnl), window, risk,
    cone: risk && {recorded: forwardCone(pnl, forward, {capital}), matched: forwardCone(pnl, forward, {capital, scale: risk.ratio})},
    rolling: rollingSharpe(pnl)};
}
