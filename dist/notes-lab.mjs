// Stress lab: the reader's own assumptions applied to the published backtests.
import {dailyPnl, maxDrawdown, pnlSharpe, deflatedSharpe, trialsSurvived, stress, breakingPoints} from './robustness.mjs';
import {lineChart, verdictIcons} from './notes-charts.mjs';
import {tally} from './motion.mjs';

const $ = id => document.getElementById(id);
const count = new Intl.NumberFormat('en-IN');
const pct = (n, digits = 0) => `${n < 0 && Number((n * 100).toFixed(digits)) ? '−' : ''}${Math.abs(n * 100).toFixed(digits)}%`;
const sure = p => p > .99 ? '&gt;99%' : p < .01 ? '&lt;1%' : pct(p);
const num = n => `${n < 0 ? '−' : ''}${Math.abs(n).toFixed(2)}`;
const TRIALS = [1, 2, 3, 5, 10, 20, 50, 100, 200, 500, 1000];
// Three models were developed on the same five years, so three is the fewest attempts that can be claimed.
const PUBLISHED = {costs: 1, missed: 0, haircut: 0, trials: 2};
const SCENARIOS = [
  ['As published', PUBLISHED],
  ['Costs triple', {...PUBLISHED, costs: 3}],
  ['Miss the 10 best days', {...PUBLISHED, missed: 10}],
  ['Half the edge is gone', {...PUBLISHED, haircut: 50}],
  ['A bit of everything', {costs: 2, missed: 5, haircut: 25, trials: 4}]
];
const POINTS = 124;

export function setupLab(agents, years = 5) {
  const models = agents.filter(a => a.backtest).map(a => ({key: a.key, name: a.name, capital: a.backtest.start,
    fees: a.backtest.fees, days: a.backtest.closes.map(([day]) => day), pnl: dailyPnl(a.backtest)}));
  if (!models.length) return;
  const form = $('lab-form'), inputs = Object.fromEntries(Object.keys(PUBLISHED).map(key => [key, $(`lab-${key}`)]));
  const month = new Intl.DateTimeFormat('en-GB', {month: 'short', year: 'numeric', timeZone: 'UTC'});
  let model = models.find(m => m.key === 'trident-2') ?? models[0], chart, frame = 0;

  const button = (value, text) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.value = value;
    el.textContent = text;
    return el;
  };
  $('lab-model').replaceChildren(...models.map(m => button(m.key, m.name)));
  const figures = ['Average annual return', 'Sharpe', 'Max drawdown', 'Confidence after selection'].map(label => {
    const row = document.createElement('div');
    row.innerHTML = `<dt>${label}</dt><dd></dd><span></span>`;
    $('lab-figures').append(row);
    return {value: row.querySelector('dd'), note: row.querySelector('span')};
  });
  $('lab-presets').replaceChildren(...SCENARIOS.map(([name], i) => button(i, name)));

  const settings = () => Object.fromEntries(Object.entries(inputs).map(([key, input]) => [key, Number(input.value)]));
  const equity = pnl => { let sum = 0; return pnl.map(x => (sum += x) / model.capital); };

  function update() {
    frame = 0;
    const {costs, missed, haircut, trials} = settings(), {pnl, capital, fees, days} = model;
    const setting = {costs, missed, haircut: haircut / 100, fees}, attempts = TRIALS[trials];
    const left = stress(pnl, setting), limit = breakingPoints(pnl, setting);
    const annual = xs => xs.reduce((a, b) => a + b, 0) / capital / years;
    const confidence = deflatedSharpe(left)(attempts), survives = trialsSurvived(left);
    const alive = annual(left) > 0;

    $('lab-costs-value').textContent = costs === 1 ? 'As modeled' : `${costs}× modeled`;
    $('lab-missed-value').textContent = missed ? `${missed} of ${count.format(pnl.length)}` : 'None';
    $('lab-haircut-value').textContent = `${haircut}%`;
    $('lab-trials-value').textContent = attempts === 1 ? 'Only this one' : `Best of ${count.format(attempts)}`;
    $('lab-costs-limit').textContent = limit.costs > 1 ? `Profit is gone at ${limit.costs.toFixed(1)}×` : 'No profit left to spend on costs';
    $('lab-missed-limit').textContent = limit.missed ? `Profit is gone without the best ${limit.missed}` : 'No profit left to lose';
    $('lab-haircut-limit').textContent = limit.haircut > 0 ? `Profit is gone at ${Math.min(100, limit.haircut * 100).toFixed(0)}%` : 'No profit left to lose';
    $('lab-trials-limit').textContent = survives > 1 ? `Clears 95% confidence up to the best of ${count.format(survives)}` : survives ? 'Clears 95% confidence only as a single attempt' : 'Below 95% confidence even as a single attempt';

    const moved = costs !== 1 || missed > 0 || haircut > 0, changed = moved || trials !== PUBLISHED.trials;
    const drawdown = maxDrawdown(left) / capital;
    [[annual(left), annual(pnl), pct], [pnlSharpe(left), pnlSharpe(pnl), num],
      [drawdown, maxDrawdown(pnl) / capital, pct], [confidence, deflatedSharpe(pnl)(TRIALS[PUBLISHED.trials]), sure]].forEach(([value, before, format], i) => {
      tally(figures[i].value, value, format);
      figures[i].note.innerHTML = i === 2 && drawdown <= -1 ? 'More than the starting account' : changed ? `Published ${format(before)}` : 'As published';
      figures[i].note.classList.toggle('loss', i === 2 && drawdown <= -1);
    });
    const verdict = $('lab-verdict');
    const kind = !alive ? 'no' : confidence >= .95 ? 'yes' : 'mixed';
    const words = {no: 'Loses money', yes: 'Still convincing', mixed: 'Profitable, but not convincing'}[kind];
    if (verdict.textContent !== words) {
      verdict.className = `verdict ${kind}`;
      verdict.innerHTML = verdictIcons[kind] + words;
    }

    // On narrow screens the result sits below the sliders, so a short version stays in view above them.
    $('lab-live').innerHTML = `<b>${pct(annual(left))}</b> a year · Sharpe <b>${num(pnlSharpe(left))}</b> · ${words}`;

    const step = Math.max(1, Math.floor(pnl.length / POINTS)), xs = [];
    for (let i = pnl.length - 1; i >= 0; i -= step) xs.unshift(i);
    const before = equity(pnl), after = equity(left);
    const pick = values => xs.map(i => values[i]);
    const all = [0, ...before, ...after];
    const options = {
      // Nothing to compare until an assumption that changes the path has moved.
      series: [...(moved ? [{key: 'published', values: pick(before)}] : []), {key: model.key, role: 'scenario', values: pick(after)}], xs,
      xTicks: Array.from({length: 5}, (_, i) => xs[Math.round((i + .5) * (xs.length - 1) / 5)]),
      xFormat: i => month.format(new Date(days[i])),
      yMin: Math.min(...all) * 1.04, yMax: Math.max(...all) * 1.04, yFormat: v => pct(v),
      label: `${model.name}: cumulative profit in your scenario and as published`,
      describe: i => `${month.format(new Date(days[i]))}: ${moved ? `your scenario ${pct(after[i])} of starting capital, published ${pct(before[i])}` : `${pct(after[i])} of starting capital`}`
    };
    if (chart) chart(options);
    else chart = lineChart($('lab-chart'), $('lab-reading'), options);
    $('lab-key').className = `swatch line-key ${model.key}`;
    $('lab-key-text').textContent = moved ? 'Your scenario' : `${model.name}, as published`;
    $('lab-key-published').hidden = !moved;
    for (const b of $('lab-model').children) b.setAttribute('aria-pressed', String(b.value === model.key));
    [...$('lab-presets').children].forEach((b, i) =>
      b.setAttribute('aria-pressed', String(Object.entries(SCENARIOS[i][1]).every(([key, value]) => Number(inputs[key].value) === value))));
  }
  const queue = () => { frame ||= requestAnimationFrame(update); };
  form.addEventListener('input', queue);
  form.addEventListener('submit', event => event.preventDefault());
  $('lab-model').addEventListener('click', event => {
    const chosen = models.find(m => m.key === event.target.closest('button')?.value);
    if (chosen) { model = chosen; queue(); }
  });
  $('lab-presets').addEventListener('click', event => {
    const index = event.target.closest('button')?.value;
    if (index === undefined) return;
    for (const [key, value] of Object.entries(SCENARIOS[index][1])) inputs[key].value = value;
    queue();
  });
  $('lab-panel').hidden = false;
  update();
}
