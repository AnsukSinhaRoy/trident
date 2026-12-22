// Homepage teaser: three live figures from the research notes.
import {readAgents} from './portfolio.mjs?v=redacted';
import {calculatePerformance} from './metrics.mjs?v=redacted';
import {withResearch} from './research.mjs';
import {researchNotes} from './notes-metrics.mjs?v=5';

const root = document.getElementById('notes-teaser');
const set = (name, text) => { const el = root?.querySelector(`[data-teaser="${name}"]`); if (el) el.textContent = text; };
if (root) (async () => {
  try {
    const response = await fetch('data/portfolio.json', {cache: 'no-cache'});
    if (!response.ok) return;
    const agents = readAgents(await response.text()).map(a => a.hasResults ? calculatePerformance(a) : a);
    const notes = researchNotes(await withResearch(agents));
    const tested = notes.models.filter(m => m.backtest?.tstat != null);
    const best = tested.find(m => m.key === 'trident-2') ?? tested[0];
    if (best) {
      set('tstat', `t ≈ ${best.backtest.tstat.toFixed(1)}`);
      set('tstatText', `${best.name}'s five-year t-statistic, read against the stricter bar used when several strategies have been tried. The forward record is still too short to judge.`);
      if (best.tests) {
        set('deeper', `${Math.round(best.tests.drawdown.deeperShare * 100)}%`);
        set('deeperText', `Share of resampled histories in which ${best.name} suffers a deeper drawdown than the one recorded.`);
        set('erase', `${best.tests.erase} days`);
        set('eraseText', `Without its best ${best.tests.erase} of ${new Intl.NumberFormat('en-IN').format(best.tests.sessions)} sessions, ${best.name}’s five-year profit disappears.`);
      }
    }
  } catch (error) { console.error(error); }
})();
