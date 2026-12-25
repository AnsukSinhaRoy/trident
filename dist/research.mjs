// The frozen histories are separate from the regularly refreshed trade ledger.
let archive;
export async function withResearch(agents) {
  archive ??= fetch('data/research.json', {cache: 'no-cache'}).then(response => {
    if (!response.ok) throw Error('Research archive unavailable');
    return response.json();
  }).catch(error => { archive = null; throw error; });
  const records = await archive;
  const byKey = new Map(agents.map(agent => [agent.key, agent]));
  for (const {id, name, family, backtest} of records) {
    const agent = byKey.get(id) ?? {id, name, key: id, family, markets: ['NIFTY'], hasResults: false};
    byKey.set(id, {...agent, backtest});
  }
  return [...byKey.values()];
}

export function paperAccount(profile) {
  return {
    start: profile.startingCapital,
    closes: profile.daily.map(row => [row.day, profile.startingCapital + row.equity]),
    trades: profile.trades.length,
    wins: profile.trades.filter(t => t.net > 0).length,
    gains: profile.trades.reduce((sum, t) => sum + Math.max(t.net, 0), 0),
    fees: profile.fees
  };
}

export function periodStats({start, closes}) {
  let peak = start, prior = start, drawdown = 0, trough = null, peakDay = closes[0][0];
  let drawdownPeak, peakValue, best = -Infinity, worst = Infinity, green = 0, red = 0;
  const rf = 1.0375 ** (1 / 252) - 1;
  const excess = [];
  for (const [day, value] of closes) {
    const change = value - prior;
    best = Math.max(best, change);
    worst = Math.min(worst, change);
    green += Number(change > 0.5);
    red += Number(change < -0.5);
    excess.push(value / prior - 1 - rf);
    prior = value;
    if (value >= peak) { peak = value; peakDay = day; }
    // Ceryn reports the largest cash decline and its percentage of that peak.
    if (value - peak < drawdown) {
      drawdown = value - peak;
      peakValue = peak;
      drawdownPeak = peakDay;
      trough = day;
    }
  }
  const n = closes.length;
  const mean = excess.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(excess.reduce((s, r) => s + (r - mean) ** 2, 0) / (n - 1));
  const downside = Math.sqrt(excess.reduce((s, r) => s + Math.min(0, r) ** 2, 0) / n);
  const first = closes[0][0], last = closes.at(-1)[0];
  const days = (Date.parse(last) - Date.parse(first)) / 86400000 + 1;
  return {
    first, last, start, end: prior, net: prior - start, growth: prior / start - 1,
    cagr: (prior / start) ** (365.25 / days) - 1,
    drawdown, drawdownPct: peakValue ? drawdown / peakValue : 0, drawdownPeak, trough,
    sharpe: sd ? mean * Math.sqrt(252) / sd : null,
    sortino: downside ? mean * Math.sqrt(252) / downside : null,
    best, worst, green, red, flat: n - green - red
  };
}

// Every stretch below a previous closing peak, deepest first. `recovered` is null while it is open.
export function drawdowns({start, closes}) {
  const spells = [];
  let peak = start, from = -1, trough = null;
  const day = i => i < 0 ? null : closes[i][0];
  const close = (at, recovered) => {
    if (trough === null) return;
    const depth = closes[trough][1] - peak;
    spells.push({peak: day(from), trough: day(trough), recovered: recovered ? day(at) : null,
      depth, ofPeak: depth / peak, ofCapital: depth / start, sessions: at - from});
  };
  closes.forEach(([, value], i) => {
    if (value >= peak) {
      close(i, true);
      peak = value;
      from = i;
      trough = null;
    } else if (trough === null || value < closes[trough][1]) trough = i;
  });
  close(closes.length - 1, false);
  return spells.sort((a, b) => a.depth - b.depth);
}

// Balance below the running peak at each close, in rupees.
export function underwater({start, closes}) {
  let peak = start;
  return closes.map(([day, value]) => { peak = Math.max(peak, value); return [day, value - peak]; });
}

export function periods({start, closes}, mode) {
  const anniversary = closes[0][0].slice(5);
  const groups = new Map();
  for (const point of closes) {
    const day = point[0];
    const year = Number(day.slice(0, 4));
    const key = mode === 'month' ? day.slice(0, 7)
      : mode === 'run' && day.slice(5) < anniversary ? year - 1 : year;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(point);
  }
  const rows = [...groups];
  if (mode === 'run' && rows.length > 1) {
    // Include the final anniversary close in year five, as in the source overview.
    const tail = rows.at(-1);
    if (Date.parse(closes.at(-1)[0]) - Date.parse(tail[0] + '-' + anniversary) < 7 * 86400000) {
      rows.at(-2)[1].push(...tail[1]);
      rows.pop();
    }
  }
  return rows.map(([key, points]) => {
    const stats = periodStats({start, closes: points});
    start = stats.end;
    const label = mode === 'run' ? key + '–' + String(key + 1).slice(-2) : String(key);
    return {label, ...stats};
  });
}

const minus = text => text.replace('-', '−');
const rupees = new Intl.NumberFormat('en-IN', {style:'currency', currency:'INR', maximumFractionDigits:0});
export const percent = (n, digits = 1) => minus((n * 100).toFixed(digits)) + '%';
export const inr = n => minus(rupees.format(n));


export function navSeries({start, closes}) {
  return [start, ...closes.map(([, value]) => value)];
}

export function sharedWindow(accounts) {
  if (!accounts.length) return [];
  const days = new Set(accounts[0].closes.map(point => point[0]));
  for (const account of accounts.slice(1)) {
    const present = new Set(account.closes.map(point => point[0]));
    for (const day of days) if (!present.has(day)) days.delete(day);
  }
  if (!days.size) return [];
  return accounts.map(({start, closes}) => {
    const first = closes.findIndex(([day]) => days.has(day));
    return {start: first ? closes[first-1][1] : start, closes: closes.filter(([day]) => days.has(day))};
  });
}

// The backtests keep position sizes fixed as the balance grows, so profits are in effect
// withdrawn. Each May-to-May year is therefore also measured against the original capital,
// the way a fund that pays out its profits reports annual returns.
export function fixedCapitalYears(account) {
  const capital = account.start;
  const years = periods(account, 'run').map(row => ({
    label: row.label, net: row.net, ret: row.net / capital,
    drawdown: row.drawdown, drawdownPct: row.drawdown / capital
  }));
  const n = years.length;
  const average = years.reduce((sum, year) => sum + year.ret, 0) / n;
  const product = years.reduce((p, year) => p * Math.max(0, 1 + year.ret), 1);
  const s = periodStats(account);
  return {
    capital, years, average,
    compounded: product ** (1 / n) - 1,
    cagr: s.cagr,
    drawdownPct: s.drawdown / capital
  };
}

// Shown with every forward record: published results changed, so the site says so.
export const RESTATED = 'Results for 2 and 3 November and 15 December 2026 were restated on 25 December, after two recordings were repaired. About 90 minutes missing from 2 November are filled with simulated option prices based on one-minute index data, and order books that had stopped updating on 15 December use prices based on actual trades. Results from 16 to 18 December were restated on 24 December, when the models were replayed on the completed recordings.';
