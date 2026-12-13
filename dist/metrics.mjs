const sum = values => values.reduce((total, value) => total + value, 0);
const paise = value => Math.round(value * 100);

export function calculatePerformance(profile) {
  const sessions = [...profile.sessions].sort((a, b) => a.day.localeCompare(b.day));
  const netByDay = new Map(sessions.map(({ day }) => [day, 0]));
  let grossTotal = 0;
  let feeTotal = 0;
  let positive = 0;
  let negative = 0;
  let wins = 0;
  const trades = profile.trades.map(trade => {
    if (!netByDay.has(trade.day)) throw new Error('Trade has no matching session');
    const gross = paise(trade.gross);
    const charge = paise(trade.charges);
    const net = gross - charge;
    netByDay.set(trade.day, netByDay.get(trade.day) + net);
    grossTotal += gross;
    feeTotal += charge;
    positive += Math.max(0, net);
    negative += Math.max(0, -net);
    wins += Number(net > 0);
    return { ...trade, net: net / 100 };
  });

  let equity = 0;
  let closingPeak = 0;
  let markedPeak = 0;
  let drawdown = 0;
  let markedSessions = 0;
  const daily = sessions.map(({ day, marks }) => {
    equity += netByDay.get(day);
    closingPeak = Math.max(closingPeak, equity);
    drawdown = Math.min(drawdown, (equity - closingPeak) / 100);
    if (marks) {
      markedSessions += 1;
      drawdown = Math.min(drawdown, marks.low - markedPeak, marks.drawdown);
      markedPeak = Math.max(markedPeak, marks.high);
    }
    return { day, equity: equity / 100, net: netByDay.get(day) / 100 };
  });

  const changes = [...netByDay.values()];
  const n = changes.length;
  const mean = equity / n;
  const sd = n > 1 ? Math.sqrt(sum(changes.map(value => (value - mean) ** 2)) / (n - 1)) : 0;
  const down = n >= 3 ? Math.sqrt(sum(changes.map(value => Math.min(0, value) ** 2)) / n) : 0;
  const annualized = mean * Math.sqrt(252);
  return { ...profile, daily, trades, gross: grossTotal / 100, net: equity / 100, fees: feeTotal / 100, drawdown, markedSessions,
    sharpe: sd ? annualized / sd : null, sortino: down ? annualized / down : null,
    profitFactor: negative ? positive / negative : null, winRate: trades.length ? wins / trades.length : null };
}
