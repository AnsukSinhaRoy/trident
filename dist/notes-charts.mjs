// Small SVG charts for the research notes. Each redraws to fit its container and reports
// the hovered or focused mark in the text line below it.
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

function mount(plot, reading, draw) {
  let width = 0;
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
    if (next !== width) { width = next; plot.innerHTML = draw(width); }
  };
  new ResizeObserver(fit).observe(plot);
  fit();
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
    const grid = niceTicks(min, max, narrow ? 3 : 6).map(v =>
      `<line x1="${x(v)}" x2="${x(v)}" y1="${top}" y2="${bottom}" class="${v === 0 ? 'zero-grid' : 'plot-grid'}"/><text x="${x(v)}" y="${h - 8}" text-anchor="middle">${format(v)}</text>`).join('');
    const marks = rows.map((r, i) => {
      const y = top + i * rowHeight + 41, text = describe(r);
      return `<g class="interval" tabindex="0" role="img" aria-label="${esc(text)}" data-label="${esc(text)}">
        <rect class="hit" x="0" y="${y - 38}" width="${w}" height="${rowHeight - 4}" rx="8"/>
        <text class="interval-name" x="${left}" y="${y - 17}">${esc(r.name)}</text>
        <rect class="interval-range" x="${x(r.lo)}" y="${y - 5}" width="${Math.max(2, x(r.hi) - x(r.lo))}" height="10" rx="4"/>
        <line class="interval-mid" x1="${x(r.mid)}" x2="${x(r.mid)}" y1="${y - 9}" y2="${y + 9}"/>
        <circle class="interval-dot" cx="${x(r.observed)}" cy="${y}" r="6"/></g>`;
    }).join('');
    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="group" aria-label="${esc(label)}">${grid}${marks}</svg>`;
  });
}

// Up to three series on shared x positions, with one optional reference line.
export function lineChart(plot, reading, {series, xs, xTicks, xFormat, xScale = v => v, yMin, yMax, yFormat, reference, label, describe}) {
  mount(plot, reading, w => {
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
      return `<path class="model-line ${s.key}" d="${shown.map((v, i) => `${i ? 'L' : 'M'}${x(xs[i])},${y(v)}`).join('')}"/>`;
    }).join('');
    const hits = xs.map((v, i) => {
      const a = i ? (x(xs[i - 1]) + x(v)) / 2 : left - 6, b = i < xs.length - 1 ? (x(v) + x(xs[i + 1])) / 2 : right + 8;
      const text = describe(v, i);
      const dots = series.filter(s => s.values[i] >= yMin).map(s => `<circle class="model-dot ${s.key}" cx="${x(v)}" cy="${y(s.values[i])}" r="4"/>`).join('');
      return `<g class="line-hit" tabindex="${xTicks.includes(v) ? 0 : -1}" role="img" aria-label="${esc(text)}" data-label="${esc(text)}"><rect class="hit" x="${a}" y="${top}" width="${b - a}" height="${bottom - top}"/><line class="crosshair" x1="${x(v)}" x2="${x(v)}" y1="${top}" y2="${bottom}"/>${dots}</g>`;
    }).join('');
    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="group" aria-label="${esc(label)}">${grid}${labels}${mark}${paths}${hits}</svg>`;
  });
}
