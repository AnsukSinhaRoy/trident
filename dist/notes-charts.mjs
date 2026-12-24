// Small SVG charts for the research notes. Each redraws to fit its container and reports
// the hovered or focused mark in the text line below it.
import {moving, whenSeen, sweep, unfold, outlines, morph, run} from './motion.mjs';

const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

// A verdict always pairs an icon with its words, so colour never carries it alone.
export const verdictIcons = {
  yes: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.4 3 3 6-6.6"/></svg>',
  mixed: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8h9"/></svg>',
  no: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3.5v5.4M8 12v.2"/></svg>'
};

// `enter` animates the finished chart the first time it is seen. Later redraws move from the old shape.
export function mount(plot, reading, draw, enter = sweep) {
  let width = 0, waiting = moving(), job = null;
  plot.classList.toggle('awaiting', waiting);
  const paint = () => { job?.cancel(); job = null; plot.innerHTML = draw(width); };
  const show = event => {
    const mark = event.target.closest?.('[data-label]');
    if (!mark) return;
    reading.textContent = mark.dataset.label;
    for (const el of plot.querySelectorAll('[data-label]')) el.classList.toggle('active', el === mark);
  };
  plot.addEventListener('pointerover', show);
  plot.addEventListener('focusin', show);
  plot.addEventListener('pointerleave', () => plot.querySelectorAll('.active').forEach(el => el.classList.remove('active')));
  const fit = () => {
    const next = Math.max(260, plot.clientWidth);
    if (next !== width) { width = next; paint(); }
  };
  new ResizeObserver(fit).observe(plot);
  fit();
  if (waiting) whenSeen(plot, () => {
    waiting = false;
    plot.classList.remove('awaiting');
    if (moving()) job = enter(plot.firstElementChild);
  });
  return () => {
    const before = !waiting && moving() ? outlines(plot) : null;
    paint();
    if (before) job = morph(plot, before);
  };
}

function niceTicks(lo, hi, target = 5) {
  const raw = (hi - lo) / target, power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].find(m => m * power >= raw) * power;
  const ticks = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) ticks.push(Math.abs(v) < step * 1e-6 ? 0 : v);
  return ticks;
}

// One row per model: a range, its median and the published value.
export function intervalChart(plot, reading, {rows, format, label, describe}) {
  mount(plot, reading, w => {
    const narrow = w < 450, left = 12, right = w - 12, rowHeight = 62, top = 6;
    const h = top + rows.length * rowHeight + 28, bottom = h - 26;
    const values = rows.flatMap(r => [r.lo, r.hi, r.observed, 0]);
    const min = Math.min(...values), max = Math.max(...values), pad = (max - min) * .05;
    const x = v => left + (v - min + pad) / (max - min + 2 * pad) * (right - left);
    // Names stay clear of the zero line when it runs close to the left edge.
    const named = x(0) < left + 84 ? x(0) + 8 : left;
    const grid = niceTicks(min, max, narrow ? 3 : 6).map(v =>
      `<line x1="${x(v)}" x2="${x(v)}" y1="${top}" y2="${bottom}" class="${v === 0 ? 'zero-grid' : 'plot-grid'}"/><text x="${x(v)}" y="${h - 8}" text-anchor="middle">${format(v)}</text>`).join('');
    const marks = rows.map((r, i) => {
      const y = top + i * rowHeight + 41, text = describe(r);
      return `<g class="interval" data-mid="${x(r.mid).toFixed(1)}" tabindex="0" role="img" aria-label="${esc(text)}" data-label="${esc(text)}">
        <rect class="hit" x="0" y="${y - 38}" width="${w}" height="${rowHeight - 4}" rx="8"/>
        <text class="interval-name" x="${named}" y="${y - 17}">${esc(r.name)}</text>
        <rect class="interval-range" x="${x(r.lo)}" y="${y - 5}" width="${Math.max(2, x(r.hi) - x(r.lo))}" height="10" rx="4"/>
        <line class="interval-mid" x1="${x(r.mid)}" x2="${x(r.mid)}" y1="${y - 9}" y2="${y + 9}"/>
        <circle class="interval-dot ${r.key ?? ''}" cx="${x(r.observed)}" cy="${y}" r="6"/></g>`;
    }).join('');
    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="group" aria-label="${esc(label)}">${grid}${marks}</svg>`;
  }, unfold);
}

// Up to three series on shared x positions, with one optional reference line.
// Returns a function that redraws with changed options.
export function lineChart(plot, reading, options) {
  const redraw = mount(plot, reading, w => {
    const {series, xs, xTicks, xFormat, xScale = v => v, yMin, yMax, yFormat, reference, label, describe} = options;
    const h = w < 450 ? 250 : 300, left = 48, right = w - 14, top = 14, bottom = h - 30;
    const first = xScale(xs[0]), last = xScale(xs.at(-1));
    const x = v => left + (xScale(v) - first) / (last - first) * (right - left);
    const y = v => bottom - (Math.max(yMin, Math.min(yMax, v)) - yMin) / (yMax - yMin) * (bottom - top);
    const grid = niceTicks(yMin, yMax, 5).map(v => `<line x1="${left}" x2="${right}" y1="${y(v)}" y2="${y(v)}" class="${v === 0 ? 'zero-grid' : 'plot-grid'}"/><text x="${left - 8}" y="${y(v) + 4}" text-anchor="end">${yFormat(v)}</text>`).join('');
    const labels = xTicks.map(v => `<text x="${x(v)}" y="${h - 9}" text-anchor="middle">${xFormat(v)}</text>`).join('');
    const mark = reference ? `<line x1="${left}" x2="${right}" y1="${y(reference.value)}" y2="${y(reference.value)}" class="reference-line"/><text class="reference-text" x="${left + 6}" y="${y(reference.value) + 15}">${esc(reference.label)}</text>` : '';
    // Lines stop at the edge of the plot instead of running along it.
    const paths = series.map(s => {
      const end = s.values.findIndex(v => v < yMin);
      const shown = end < 0 ? s.values : s.values.slice(0, end);
      return `<path class="model-line ${s.key}" data-morph="${s.role ?? s.key}"${s.key === 'published' ? '' : ' data-pulse'} d="${shown.map((v, i) => `${i ? 'L' : 'M'}${x(xs[i]).toFixed(1)},${y(v).toFixed(1)}`).join('')}"/>`;
    }).join('');
    const hits = xs.map((v, i) => {
      const a = i ? (x(xs[i - 1]) + x(v)) / 2 : left - 6, b = i < xs.length - 1 ? (x(v) + x(xs[i + 1])) / 2 : right + 8;
      const text = describe(v, i);
      const dots = series.filter(s => s.values[i] >= yMin).map(s => `<circle class="model-dot ${s.key}" cx="${x(v)}" cy="${y(s.values[i])}" r="4"/>`).join('');
      return `<g class="line-hit" tabindex="${xTicks.includes(v) ? 0 : -1}" role="img" aria-label="${esc(text)}" data-label="${esc(text)}"><rect class="hit" x="${a}" y="${top}" width="${b - a}" height="${bottom - top}"/><line class="crosshair" x1="${x(v)}" x2="${x(v)}" y1="${top}" y2="${bottom}"/>${dots}</g>`;
    }).join('');
    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="group" aria-label="${esc(label)}">${grid}${labels}${mark}<g class="pen">${paths}</g>${hits}</svg>`;
  });
  return changes => { options = {...options, ...changes}; redraw(); };
}

// The range of outcomes a backtest implies, session by session, with the recorded path on top.
export function fanChart(plot, reading, options) {
  const redraw = mount(plot, reading, w => {
    const {cone, model, format, labels, label, describe, height = 320} = options;
    const h = w < 450 ? 260 : height, left = 50, right = w - 14, top = 14, bottom = h - 30, n = cone.path.length;
    const values = [0, ...cone.p5, ...cone.p95, ...cone.path];
    const min = Math.min(...values), max = Math.max(...values), pad = (max - min) * .04;
    const x = i => left + i / n * (right - left), y = v => bottom - (v - min + pad) / (max - min + 2 * pad) * (bottom - top);
    const line = vs => vs.map((v, i) => `L${x(i + 1).toFixed(1)},${y(v).toFixed(1)}`).join('');
    const band = (lo, hi, name) => `<path class="${name}" data-morph="${name}" d="M${x(0)},${y(0)}${line(hi)}${hi.map((_, i) => `L${x(n - i).toFixed(1)},${y(lo[n - 1 - i]).toFixed(1)}`).join('')}Z"/>`;
    const grid = niceTicks(min, max, 5).map(v => `<line x1="${left}" x2="${right}" y1="${y(v)}" y2="${y(v)}" class="${v === 0 ? 'zero-grid' : 'plot-grid'}"/><text x="${left - 8}" y="${y(v) + 4}" text-anchor="end">${format(v)}</text>`).join('');
    const count = w < 450 ? 3 : 5;
    const dates = Array.from({length: count}, (_, j) => Math.round(1 + j * (n - 1) / (count - 1)))
      .map((i, j) => `<text x="${x(i)}" y="${h - 9}" text-anchor="${j === 0 ? 'start' : j === count - 1 ? 'end' : 'middle'}">${esc(labels[i - 1])}</text>`).join('');
    const step = (right - left) / n;
    const hits = cone.path.map((v, i) => {
      const text = describe(i);
      return `<g class="line-hit" tabindex="${(i + 1) % 10 && i !== n - 1 ? -1 : 0}" role="img" aria-label="${esc(text)}" data-label="${esc(text)}"><rect class="hit" x="${x(i + 1) - step / 2}" y="${top}" width="${step}" height="${bottom - top}"/><line class="crosshair" x1="${x(i + 1)}" x2="${x(i + 1)}" y1="${top}" y2="${bottom}"/><circle class="model-dot ${model}" cx="${x(i + 1)}" cy="${y(v)}" r="4"/></g>`;
    }).join('');
    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="group" aria-label="${esc(label)}"><g class="pen">${band(cone.p5, cone.p95, 'fan-outer')}${band(cone.p25, cone.p75, 'fan-inner')}</g>${grid}${dates}
      <g class="pen"><path class="fan-mid" data-morph="mid" d="M${x(0)},${y(0)}${line(cone.p50)}"/><path class="model-line ${model}" data-morph="record" data-pulse d="M${x(0)},${y(0)}${line(cone.path)}"/><circle class="fan-end ${model}" cx="${x(n)}" cy="${y(cone.path.at(-1))}" r="4.5"/></g>${hits}</svg>`;
  });
  return changes => { options = {...options, ...changes}; redraw(); };
}

// Depth below the previous peak: one panel per model on a shared scale.
export function depthChart(plot, reading, {rows, days, format, label, describe}) {
  mount(plot, reading, w => {
    const left = 50, right = w - 14, panel = w < 450 ? 74 : 86, gap = 30, top = 24;
    const h = top + rows.length * (panel + gap) + 4, n = days.length;
    const min = Math.min(...rows.flatMap(r => r.values));
    const x = i => left + i / (n - 1) * (right - left);
    const base = r => top + r * (panel + gap), y = (r, v) => base(r) + v / min * panel;
    const ticks = niceTicks(min, 0, 2);
    const frames = rows.map((row, r) => `<text class="interval-name" x="${left}" y="${base(r) - 8}">${esc(row.name)}</text>
      ${ticks.map(v => `<line x1="${left}" x2="${right}" y1="${y(r, v)}" y2="${y(r, v)}" class="${v === 0 ? 'zero-grid' : 'plot-grid'}"/><text x="${left - 8}" y="${y(r, v) + 4}" text-anchor="end">${format(v)}</text>`).join('')}`).join('');
    const areas = rows.map((row, r) => `<path class="depth-area ${row.key}" d="M${x(0)},${base(r)}${row.values.map((v, i) => `L${x(i).toFixed(1)},${y(r, v).toFixed(1)}`).join('')}L${right},${base(r)}Z"/>`).join('');
    const years = days.map((day, i) => ({i, year: day.slice(0, 4)})).filter(({i, year}) => i && year !== days[i - 1].slice(0, 4))
      .map(({i, year}) => `<text x="${x(i)}" y="${h - 6}" text-anchor="middle">${year}</text>`).join('');
    const step = (right - left) / (n - 1), end = base(rows.length - 1) + panel;
    const hits = days.map((day, i) => {
      const text = describe(i);
      return `<g class="line-hit" tabindex="${i % 24 && i !== n - 1 ? -1 : 0}" role="img" aria-label="${esc(text)}" data-label="${esc(text)}"><rect class="hit" x="${x(i) - step / 2}" y="${top}" width="${step}" height="${end - top}"/><line class="crosshair" x1="${x(i)}" x2="${x(i)}" y1="${top}" y2="${end}"/></g>`;
    }).join('');
    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="group" aria-label="${esc(label)}">${frames}<g class="pen">${areas}</g>${years}${hits}</svg>`;
  });
}

// A bar with a flat start on the zero line and a rounded data end, to either side of it.
const barPath = (zero, end, y, h) => {
  const r = Math.min(4, Math.abs(end - zero)), s = Math.sign(end - zero) || 1;
  return `M${zero.toFixed(1)},${y}H${(end - s * r).toFixed(1)}Q${end.toFixed(1)},${y} ${end.toFixed(1)},${y + r}V${y + h - r}Q${end.toFixed(1)},${y + h} ${(end - s * r).toFixed(1)},${y + h}H${zero.toFixed(1)}Z`;
};

// Two bars per model: the whole record, and what is left of it. Seen for the first time, the
// second starts at full length and gives up what the best sessions earned.
export function trimChart(plot, reading, {rows, format, label, describe}) {
  mount(plot, reading, w => {
    const rowHeight = 74, top = 4, h = top + rows.length * rowHeight, left = 12, right = w - 96;
    const min = Math.min(0, ...rows.map(r => r.left)), max = Math.max(...rows.map(r => r.all));
    const x = v => left + (v - min) / (max - min) * (right - left), zero = x(0);
    const marks = rows.map((r, i) => {
      const y = top + i * rowHeight + 28, text = describe(r);
      return `<g class="trim" data-zero="${zero}" data-all="${x(r.all)}" data-left="${x(r.left)}" data-y="${y + 16}" tabindex="0" role="img" aria-label="${esc(text)}" data-label="${esc(text)}">
        <rect class="hit" x="0" y="${y - 26}" width="${w}" height="${rowHeight - 4}" rx="8"/>
        <text class="interval-name" x="${zero + 6}" y="${y - 8}">${esc(r.name)}</text>
        <path class="trim-all" d="${barPath(zero, x(r.all), y, 14)}"/><text x="${x(r.all) + 8}" y="${y + 11}">${format(r.all)}</text>
        <path class="trim-left ${r.key}" d="${barPath(zero, x(r.left), y + 16, 14)}"/><text class="trim-value" x="${Math.max(zero, x(r.left)) + 8}" y="${y + 27}">${format(r.left)}</text></g>`;
    }).join('');
    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="group" aria-label="${esc(label)}">${marks}<line class="zero-grid" x1="${zero}" x2="${zero}" y1="${top}" y2="${h}"/></svg>`;
  }, svg => {
    const bars = [...svg.querySelectorAll('.trim')].map(g => ({...g.dataset, bar: g.querySelector('.trim-left'), value: g.querySelector('.trim-value')}));
    const step = p => {
      for (const {zero, all, left, y, bar, value} of bars) {
        bar.setAttribute('d', barPath(+zero, +all + (left - all) * p, +y, 14));
        value.style.opacity = Math.max(0, p * 4 - 3);
      }
    };
    step(0);
    return run(1500, step, {delay: 350, easing: p => p < .5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2});
  });
}

// Keeps labels at least `gap` apart while moving each as little as possible.
export function spread(values, gap, max) {
  const order = values.map((_, i) => i).sort((a, b) => values[a] - values[b]), out = [...values];
  for (let k = 1; k < order.length; k++) out[order[k]] = Math.max(out[order[k]], out[order[k - 1]] + gap);
  let limit = max;
  for (const i of [...order].reverse()) { out[i] = Math.min(out[i], limit); limit = out[i] - gap; }
  return out;
}

// One small panel per measure, one line per model. Seen for the first time, the lines start level
// and tilt to where the forward record landed.
export function slopeChart(plot, reading, {panels, ends, label, describe}) {
  mount(plot, reading, w => {
    const across = w >= 520, gap = 18, pw = across ? (w - gap * (panels.length - 1)) / panels.length : w, ph = across ? 236 : 188;
    const h = across ? ph : ph * panels.length, inset = 56;
    const drawn = panels.map((panel, i) => {
      const px = across ? i * (pw + gap) : 0, py = across ? 0 : i * ph, top = py + 34, bottom = py + ph - 32;
      const max = Math.max(...panel.rows.flatMap(r => [r.from, r.to])) * 1.06, y = v => bottom - v / max * (bottom - top);
      const a = px + inset, b = px + pw - inset;
      const startLabels = spread(panel.rows.map(r => y(r.from)), 15, bottom), endLabels = spread(panel.rows.map(r => y(r.to)), 15, bottom);
      const lines = panel.rows.map((r, j) => {
        const text = describe(panel, r);
        return `<g class="slope ${r.key}" data-from="${y(r.from)}" data-to="${y(r.to)}" tabindex="0" role="img" aria-label="${esc(text)}" data-label="${esc(text)}">
          <line class="hit" x1="${a}" x2="${b}" y1="${y(r.from)}" y2="${y(r.to)}"/><line class="slope-line" x1="${a}" x2="${b}" y1="${y(r.from)}" y2="${y(r.to)}"/>
          <circle cx="${a}" cy="${y(r.from)}" r="4.5"/><circle class="slope-end" cx="${b}" cy="${y(r.to)}" r="4.5"/>
          <text x="${a - 10}" y="${startLabels[j] + 4}" text-anchor="end">${panel.format(r.from)}</text><text class="slope-value" x="${b + 10}" y="${endLabels[j] + 4}">${panel.format(r.to)}</text></g>`;
      }).join('');
      return `<g><text class="interval-name" x="${px + 2}" y="${py + 14}">${esc(panel.title)}</text>
        <line class="plot-grid" x1="${a}" x2="${a}" y1="${top - 6}" y2="${bottom}"/><line class="plot-grid" x1="${b}" x2="${b}" y1="${top - 6}" y2="${bottom}"/><line class="zero-grid" x1="${a - 8}" x2="${b + 8}" y1="${bottom}" y2="${bottom}"/>
        ${lines}<text x="${a}" y="${bottom + 20}" text-anchor="middle">${esc(ends[0])}</text><text x="${b}" y="${bottom + 20}" text-anchor="middle">${esc(ends[1])}</text></g>`;
    }).join('');
    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="group" aria-label="${esc(label)}">${drawn}</svg>`;
  }, svg => {
    const lines = [...svg.querySelectorAll('.slope')].map(g => ({from: +g.dataset.from, to: +g.dataset.to, line: g.querySelector('.slope-line'), dot: g.querySelector('.slope-end'), value: g.querySelector('.slope-value')}));
    const step = p => {
      for (const {from, to, line, dot, value} of lines) {
        const y = from + (to - from) * p;
        line.setAttribute('y2', y); dot.setAttribute('cy', y); value.style.opacity = Math.max(0, p * 4 - 3);
      }
    };
    step(0);
    return run(1000, step, {delay: 250});
  });
}
