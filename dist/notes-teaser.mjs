// Homepage teaser: a few live figures and one chart from the research notes.
// Only what is shown gets computed, and only once the section is close to the screen.
import {readAgents} from './portfolio.mjs';
import {calculatePerformance} from './metrics.mjs';
import {withResearch} from './research.mjs';
import {researchNotes} from './notes-metrics.mjs';
import {dailyPnl, resample, sessionsToErase, forwardCone} from './robustness.mjs';
import {fanChart} from './notes-charts.mjs';

const root = document.getElementById('notes-teaser');
const set = (name, text) => { for (const el of document.querySelectorAll(`[data-teaser="${name}"]`)) el.textContent = text; };
const count = new Intl.NumberFormat('en-IN');
const day = new Intl.DateTimeFormat('en-GB', {day: 'numeric', month: 'short', timeZone: 'UTC'});
const pct = n => `${n < 0 && Math.round(n * 100) ? '−' : ''}${Math.abs(n * 100).toFixed(0)}%`;

async function load() {
  const response = await fetch('data/portfolio.json', {cache: 'no-cache'});
  if (!response.ok) return;
  const agents = await withResearch(readAgents(await response.text()).map(a => a.hasResults ? calculatePerformance(a) : a));
  const agent = agents.find(a => a.key === 'trident-2' && a.backtest) ?? agents.find(a => a.backtest);
  if (!agent) return;
  const {name, backtest} = agent, pnl = dailyPnl(backtest);
  const {tstat} = researchNotes(agents, {tests: false}).models.find(m => m.key === agent.key).backtest;
  if (tstat != null) {
    set('tstat', `t ≈ ${tstat.toFixed(1)}`);
    set('tstatText', `${name}’s five-year t-statistic. The bar used here is 3, because several ideas were tried. The newer record is too short to say.`);
  }
  const erase = sessionsToErase(pnl);
  set('erase', `${erase} days`);
  set('eraseText', `Without its best ${erase} of ${count.format(pnl.length)} sessions, ${name} would have made nothing in five years.`);
  const {drawdown} = resample(pnl, {capital: backtest.start, years: 5});
  set('deeper', pct(drawdown.deeperShare));
  set('deeperText', `Share of reshuffled histories that fall further than ${name} did, using blocks of about ten sessions.`);

  if (!agent.hasResults || agent.daily.length < 3) return;
  const cone = forwardCone(pnl, agent.daily.map(d => d.net), {capital: backtest.start}), days = agent.daily.map(d => day.format(new Date(d.day)));
  document.getElementById('teaser-figure').hidden = false;
  set('coneName', `${name}, ${agent.tickReplay ? 'replay' : 'live paper record'}`);
  document.getElementById('teaser-key').className = `swatch line-key ${agent.key}`;
  fanChart(document.getElementById('teaser-chart'), document.getElementById('teaser-reading'), {
    cone, model: agent.key, format: pct, labels: days, height: 400,
    label: `${name}: forward record against the range its backtest implies`,
    describe: i => `${days[i]}: forward ${pct(cone.path[i])} · 90% of paths ${pct(cone.p5[i])} to ${pct(cone.p95[i])}`
  });
  document.getElementById('teaser-reading').textContent = `After ${days.length} sessions the record sits above ${pct(cone.below)} of the paths its backtest implies.`;
}

if (root) new IntersectionObserver(([entry], observer) => {
  if (!entry.isIntersecting) return;
  observer.disconnect();
  load().catch(error => console.error(error));
}, {rootMargin: '600px 0px'}).observe(root);
