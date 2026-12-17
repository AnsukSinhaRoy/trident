// Homepage teaser: three live figures from the research notes.
import {readAgents} from './portfolio.mjs?v=ledger';
import {calculatePerformance} from './metrics.mjs?v=session-net';
import {withResearch} from './research.mjs';
import {researchNotes} from './notes-metrics.mjs?v=3';

const root = document.getElementById('notes-teaser');
const set = (name, text) => { const el = root?.querySelector(`[data-teaser="${name}"]`); if (el) el.textContent = text; };
const span = (xs, f) => {
  const lo = Math.min(...xs), hi = Math.max(...xs);
  return f(lo) === f(hi) ? f(lo) : `${f(lo)}–${f(hi)}`;
};

if (root) (async () => {
  try {
    const response = await fetch('data/portfolio.json', {cache: 'no-cache'});
    if (!response.ok) return;
    const agents = readAgents(await response.text()).map(a => a.hasResults ? calculatePerformance(a) : a);
    const notes = researchNotes(await withResearch(agents));
    const live = notes.models.filter(m => m.forward?.payoff && m.forward.winRate != null);
    if (live.length) {
      set('payoff', span(live.map(m => m.forward.payoff), v => v.toFixed(1) + '×'));
      set('payoffText', `Average win against average loss in the forward record, at win rates of ${span(live.map(m => m.forward.winRate), v => Math.round(v * 100) + '%')}.`);
    }
    set('trades', new Intl.NumberFormat('en-IN').format(notes.totals.backtestTrades));
    const best = notes.models.filter(m => m.backtest?.tstat != null).sort((a, b) => b.backtest.sharpe - a.backtest.sharpe)[0];
    if (best) {
      set('tstat', `t ≈ ${best.backtest.tstat.toFixed(1)}`);
      set('tstatText', `${best.name}'s five-year t-statistic, read against the stricter bar used when several strategies have been tried. The notes also show where the forward record is still too short to judge.`);
    }
  } catch (error) { console.error(error); }
})();
