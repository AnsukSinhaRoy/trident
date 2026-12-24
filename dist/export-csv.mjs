// Daily closing balances as a spreadsheet: the backtests first, then the forward record.
import {paperAccount} from './research.mjs';

export function closesCsv(agents) {
  const rows = [['record', 'date', 'model', 'closing_balance_inr', 'net_pnl_inr']];
  const add = (record, name, {start, closes}) => {
    let prior = start;
    for (const [day, value] of closes) {
      rows.push([record, day, name, value.toFixed(2), (value - prior).toFixed(2)]);
      prior = value;
    }
  };
  for (const agent of agents) if (agent.backtest) add('backtest', agent.name, agent.backtest);
  for (const agent of agents) if (agent.hasResults) add('forward', agent.name, paperAccount(agent));
  return rows.map(row => row.join(',')).join('\r\n') + '\r\n';
}

export function downloadCloses(agents, name = 'ceryn-daily-closes') {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([closesCsv(agents)], {type: 'text/csv'}));
  link.download = `${name}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
