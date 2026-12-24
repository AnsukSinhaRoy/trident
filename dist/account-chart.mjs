import {inr, navSeries} from './research.mjs';
import {moving, whenSeen, sweep, morph, outlines} from './motion.mjs';
const $ = id => document.getElementById(id);
// Each model keeps one colour across the site; see the model tokens in design-system.css.
const tone = key => `var(--${key}, var(--bronze))`;
const change = (v, digits = 1) => `${v < 0 ? '−' : v > 0 ? '+' : ''}${Math.abs(v * 100).toFixed(digits)}%`;
const REPLAY = 7000;
let resize, job = null, seen = false, marked = null, redraw = null;

// Shades a period of the record. Passing nothing clears it.
export function mark(period) {
  marked = period;
  redraw?.();
}

export function plot(account, agents, mode, date, key) {
  const host = $('curve'), replay = $('curve-replay');
  const compare = mode === 'compare', decline = mode === 'decline';
  const days = account.closes.map(([day]) => day);
  $('curve-reading').classList.toggle('comparing', compare);
  const ticks = days[0].slice(0,4) === days.at(-1).slice(0,4);
  let peak = account.start;
  // Accounts of different sizes are compared on the return each made, not on rupees.
  const sets = compare ? agents.map(agent => ({
    key: agent.key, label: agent.name, color: tone(agent.key), values: navSeries(agent.account).map(v => v / agent.account.start - 1)
  })) : [{key, label: decline ? 'Drawdown' : 'Balance', color: decline ? 'var(--negative)' : tone(key),
    values: [decline ? 0 : account.start, ...account.closes.map(([, value]) => {
      peak = Math.max(peak, value);
      return decline ? value - peak : value;
    })]}];
  const print = compare ? change : inr;
  const lakh = v => v === 0 ? '₹0' : `${v < 0 ? '−' : ''}₹${+Math.abs(v/100000).toFixed(2)}L`, tick = compare ? v => `${+(v * 100).toFixed(1)}%`.replace('-', '−') : lakh;
  $('curve-title').textContent = compare ? 'Return on starting capital' : decline ? 'Drawdown from peak' : 'Account value';
  $('curve-caption').textContent = (compare ? 'Each line is the account’s total return since its own opening balance: ' + agents.map(a => a.name + ' ' + inr(a.account.start)).join(' · ') + '.'
    : decline ? 'Daily closing balance below the previous high, in rupees.' : 'Daily close after costs.') +
    ' Hover, tap or use the arrow keys to inspect a session.';

  let index = days.length, left, width, x, y;
  host.setAttribute('aria-valuemax', days.length);
  function inspect(next) {
    index = Math.max(0, Math.min(days.length, next));
    const readout = $('curve-reading');
    readout.replaceChildren(index ? date(days[index-1]) : 'Opening balance');
    sets.forEach((set, i) => {
      const label = document.createElement('strong');
      label.style.setProperty('--key', set.color);
      label.className = 'chart-key';
      label.textContent = `${set.label} ${print(set.values[index])}`;
      readout.append(label);
      const dot = $('point-' + i);
      dot.setAttribute('cx', x(index));
      dot.setAttribute('cy', y(set.values[index]));
    });
    host.setAttribute('aria-valuenow', index);
    host.setAttribute('aria-valuetext', Array.from(readout.childNodes, item => item.textContent).join(', '));
    $('cursor').setAttribute('x1', x(index));
    $('cursor').setAttribute('x2', x(index));
  }

  let drawnAt = 0;
  function draw() {
    const w = host.clientWidth;
    // The report may still be hidden. The chart is drawn as soon as it has a width.
    if (!w) return;
    drawnAt = w;
    job?.finish();
    const h = w < 540 ? 245 : 316;
    left = w < 540 ? 49 : 64;
    width = w - left - 9;
    const all = sets.flatMap(set => set.values);
    const min = Math.min(...all), max = Math.max(...all);
    const rough = Math.max(0.00001, (max - min) / 5);
    const power = 10 ** Math.floor(Math.log10(rough));
    const step = [1, 2, 2.5, 5, 10].find(k => k * power >= rough) * power;
    const lo = Math.floor(min / step) * step, hi = Math.max(lo + step, Math.ceil(max / step) * step);
    const bottom = h - 32, top = 14;
    x = i => left + width * i / days.length;
    y = v => bottom - (v - lo) / (hi - lo) * (bottom - top);
    const items = [], lines = [];
    for (let v = lo; v <= hi + step * .01; v += step) {
      const level = Math.abs(v) < step * 1e-6 ? 0 : v;
      items.push(`<line x1="${left}" x2="${w-9}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/>
        <text x="${left-7}" y="${y(v)+4}" text-anchor="end">${tick(level)}</text>`);
    }
    const count = w < 540 ? 3 : 6;
    for (let i = 0; i < count; i++) {
      const pos = Math.round(i * days.length / (count - 1));
      const label = date(days[Math.max(0,pos-1)]).split(' ').slice(ticks ? 0 : 1, ticks ? 2 : 3).join(' ');
      items.push(`<text x="${x(pos)}" y="${h-7}" text-anchor="${i === 0 ? 'start' : i === count-1 ? 'end' : 'middle'}">${label}</text>`);
    }
    let shade = '';
    if (marked && !compare) {
      const from = marked.from ? days.indexOf(marked.from) + 1 : 0, to = marked.to ? days.indexOf(marked.to) + 1 : days.length;
      const a = x(from), b = x(to), middle = Math.max(left + 58, Math.min(w - 67, (a + b) / 2));
      shade = `<g class="curve-mark"><rect x="${a}" y="${top}" width="${Math.max(2, b - a)}" height="${bottom - top}" rx="3"/><text x="${middle}" y="${top + 14}" text-anchor="middle">${marked.label}</text></g>`;
    }
    sets.forEach(({values, color, key: name}) => {
      const path = values.map((v, j) => `${j ? 'L' : 'M'}${x(j).toFixed(2)} ${y(v).toFixed(2)}`).join('');
      if (!compare) {
        const base = decline ? top : bottom;
        lines.push(`<defs><linearGradient id="tint" x2="0" y2="1">
          <stop stop-color="${color}" stop-opacity="${decline ? .04 : .21}"/>
          <stop offset="1" stop-color="${color}" stop-opacity="${decline ? .23 : .015}"/>
          </linearGradient></defs><path fill="url(#tint)" data-morph="area" d="${path} L${w-9} ${base} L${left} ${base} Z"/>`);
      }
      lines.push(`<path fill="none" stroke="${color}" stroke-linejoin="round" stroke-width="${w < 540 ? 1.55 : 2}" data-morph="${name}" data-pulse d="${path}"/>`);
    });
    host.innerHTML = `<svg width="${w}" height="${h}" aria-hidden="true"><g class="axis">${items.join('')}</g>${shade}<g class="pen">${lines.join('')}</g>
      <g class="cursor-marks"><line id="cursor" y1="${top}" y2="${bottom}" stroke="currentColor" opacity=".55" stroke-dasharray="3 4"/>
      ${sets.map((set,i) => `<circle id="point-${i}" r="4.5" fill="${set.color}" stroke="white" stroke-width="1.5"/>`).join('')}</g></svg>`;
    inspect(index);
  }
  const trace = (duration, easing, onStep, done) => {
    job = sweep(host.firstElementChild, {duration, easing, onStep, done() { job = null; done?.(); }});
  };
  replay.hidden = false;
  replay.onclick = () => {
    if (job && replay.dataset.playing) { job.finish(); return; }
    job?.finish();
    if (!moving()) { inspect(days.length); return; }
    // The date and balance count along with the line. Screen readers hear only the final reading.
    $('curve-reading').removeAttribute('aria-live');
    replay.dataset.playing = 'true';
    replay.lastChild.textContent = 'Skip to the end';
    trace(REPLAY, p => p, (_, at) => inspect(Math.round((at - left) / width * days.length)), () => {
      delete replay.dataset.playing;
      replay.lastChild.textContent = 'Replay';
      $('curve-reading').setAttribute('aria-live', 'polite');
      inspect(days.length);
    });
  };
  const point = e => {
    if (!width || replay.dataset.playing) return;
    inspect(Math.round((e.clientX - host.getBoundingClientRect().left - left) / width * days.length));
  };
  host.onpointermove = host.onpointerdown = point;
  host.onpointerleave = e => { if (e.pointerType === 'mouse' && !replay.dataset.playing) inspect(days.length); };
  host.onkeydown = e => {
    const target = {ArrowLeft:index-1, ArrowRight:index+1, Home:0, End:days.length,
      PageUp:index+20, PageDown:index-20}[e.key];
    if (target !== undefined) { e.preventDefault(); job?.finish(); inspect(target); }
  };

  const before = seen && moving() ? outlines(host) : null;
  resize?.disconnect();
  resize = new ResizeObserver(() => { if (host.clientWidth !== drawnAt) draw(); });
  resize.observe(host);
  redraw = draw;
  draw();
  if (before?.size) {
    job = morph(host, before, 520);
    host.querySelector('.axis').animate([{opacity: 0}, {opacity: 1}], {duration: 420, easing: 'ease-out'});
    host.querySelector('.cursor-marks').animate([{opacity: 0}, {opacity: 0, offset: .7}, {opacity: 1}], {duration: 700});
  } else if (!seen && moving()) {
    host.classList.add('awaiting');
    whenSeen(host, () => {
      seen = true;
      host.classList.remove('awaiting');
      if (!moving() || job || !host.firstElementChild) return;
      // The marker at the end appears once the line has reached it.
      const marks = host.querySelector('.cursor-marks');
      marks.style.opacity = 0;
      trace(1400, undefined, undefined, () => {
        marks.style.opacity = '';
        marks.animate([{opacity: 0}, {opacity: 1}], {duration: 260});
      });
    });
  }
}
