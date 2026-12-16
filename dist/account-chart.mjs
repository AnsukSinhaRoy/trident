import {inr, navSeries} from './research.mjs';
const $ = id => document.getElementById(id);
const palette = ['#245e93', '#107863', '#9158a2'];
let resize;

export function plot(account, agents, mode, date) {
  const host = $('curve');
  const compare = mode === 'compare', decline = mode === 'decline';
  const days = account.closes.map(([day]) => day);
  $('curve-reading').classList.toggle('comparing', compare);
  const ticks = days[0].slice(0,4) === days.at(-1).slice(0,4);
  let peak = account.start;
  const sets = compare ? agents.map((agent, i) => ({
    label: agent.name, color: palette[i % palette.length], values: navSeries(agent.account)
  })) : [{label: decline ? 'Drawdown' : 'Balance', color: decline ? '#ac4b43' : palette[0],
    values: [decline ? 0 : account.start, ...account.closes.map(([, value]) => {
      peak = Math.max(peak, value);
      return decline ? value - peak : value;
    })]}];
  $('curve-title').textContent = compare ? 'Closing NAV' : decline ? 'Drawdown from peak' : 'Account value';
  $('curve-caption').textContent = (compare ? 'Starting NAV · ' + agents.map(a => a.name + ' ' + inr(a.account.start)).join(' · ') + '.'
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
      label.style.color = set.color;
      label.className = 'chart-key';
      label.textContent = `${set.label} ${inr(set.values[index])}`;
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

  function draw() {
    const w = host.clientWidth;
    if (!w) return;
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
    const items = [];
    for (let v = lo; v <= hi + step * .01; v += step) {
      const label = v === 0 ? '₹0' : `₹${+(v/100000).toFixed(2)}L`;
      items.push(`<line x1="${left}" x2="${w-9}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/>
        <text x="${left-7}" y="${y(v)+4}" text-anchor="end">${label}</text>`);
    }
    const count = w < 540 ? 3 : 6;
    for (let i = 0; i < count; i++) {
      const pos = Math.round(i * days.length / (count - 1));
      const label = date(days[Math.max(0,pos-1)]).split(' ').slice(ticks ? 0 : 1, ticks ? 2 : 3).join(' ');
      items.push(`<text x="${x(pos)}" y="${h-7}" text-anchor="${i === 0 ? 'start' : i === count-1 ? 'end' : 'middle'}">${label}</text>`);
    }
    sets.forEach(({values, color}) => {
      const path = values.map((v, j) => `${j ? 'L' : 'M'}${x(j).toFixed(2)} ${y(v).toFixed(2)}`).join('');
      if (!compare) {
        const base = decline ? top : bottom;
        items.push(`<defs><linearGradient id="tint" x2="0" y2="1">
          <stop stop-color="${color}" stop-opacity="${decline ? .04 : .21}"/>
          <stop offset="1" stop-color="${color}" stop-opacity="${decline ? .23 : .015}"/>
          </linearGradient></defs><path fill="url(#tint)" d="${path} L${w-9} ${base} L${left} ${base} Z"/>`);
      }
      items.push(`<path fill="none" stroke="${color}" stroke-linejoin="round" stroke-width="${w < 540 ? 1.55 : 2}" d="${path}"/>`);
    });
    host.innerHTML = `<svg width="${w}" height="${h}" aria-hidden="true">${items.join('')}
      <line id="cursor" y1="${top}" y2="${bottom}" stroke="currentColor" opacity=".55" stroke-dasharray="3 4"/>
      ${sets.map((set,i) => `<circle id="point-${i}" r="4.5" fill="${set.color}" stroke="white" stroke-width="1.5"/>`).join('')}</svg>`;
    inspect(index);
  }
  host.onpointermove = host.onpointerdown = e => {
    if (width) inspect(Math.round((e.clientX - host.getBoundingClientRect().left - left) / width * days.length));
  };
  host.onpointerleave = e => { if (e.pointerType === 'mouse') inspect(days.length); };
  host.onkeydown = e => {
    const target = {ArrowLeft:index-1, ArrowRight:index+1, Home:0, End:days.length,
      PageUp:index+20, PageDown:index-20}[e.key];
    if (target !== undefined) { e.preventDefault(); inspect(target); }
  };
  resize?.disconnect();
  resize = new ResizeObserver(draw);
  resize.observe(host);
  draw();
}
