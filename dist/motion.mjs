// Motion shared by every page. One idea, taken from the homepage engine: a pulse of light
// carries the signal, so the same pulse draws the charts. A chart is always complete in the
// document before it animates, and nothing here runs when reduced motion is requested.
const NS = 'http://www.w3.org/2000/svg';
const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
export const moving = () => Boolean(still) && !still.matches && !document.hidden;

const settle = p => 1 - (1 - p) ** 3;
const glide = p => p < .5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2;

// Calls step(0…1) each frame. It always ends on step(1), even if frames stop arriving.
const unfinished = new Set();
export function run(duration, step, {delay = 0, easing = settle, done} = {}) {
  let frame, start, over = false;
  const stop = () => { over = true; cancelAnimationFrame(frame); clearTimeout(guard); unfinished.delete(finish); };
  const finish = () => { if (over) return; stop(); step(1); done?.(); };
  const tick = now => {
    if (over) return;
    start ??= now;
    const p = (now - start - delay) / duration;
    if (p >= 1) { finish(); return; }
    if (p >= 0) step(easing(p));
    frame = requestAnimationFrame(tick);
  };
  const guard = setTimeout(finish, duration + delay + 700);
  unfinished.add(finish);
  frame = requestAnimationFrame(tick);
  return {finish, cancel: stop};
}
globalThis.addEventListener?.('beforeprint', () => {
  for (const finish of [...unfinished]) finish();
  for (const animation of document.getAnimations()) if (Number.isFinite(animation.effect?.getComputedTiming().endTime)) animation.finish();
});

// Runs once, when enough of the element is on screen for the movement to be seen.
export function whenSeen(el, action, threshold = .35) {
  if (!moving() || !globalThis.IntersectionObserver) { action(); return; }
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    action();
  }, {threshold});
  observer.observe(el);
}

const NUMBER = /-?\d+(?:\.\d+)?(?:e-?\d+)?/g;
const numbers = d => d.match(NUMBER).map(Number);

// The point of light at the tip of a line, with a few sparks left behind it.
function pulse(svg, path) {
  const flat = numbers(path.getAttribute('d')), points = [];
  for (let i = 0; i < flat.length; i += 2) points.push([flat[i], flat[i + 1]]);
  const color = getComputedStyle(path).stroke, head = document.createElementNS(NS, 'g');
  head.setAttribute('class', 'pulse');
  head.style.setProperty('--pulse', color);
  head.innerHTML = '<circle r="12" opacity=".14"/><circle r="6" opacity=".32"/><circle class="pulse-core" r="2.7"/>';
  svg.append(head);
  let i = 0, spark = 0;
  return {
    start: points[0][0],
    to(x) {
      while (i < points.length - 2 && points[i + 1][0] < x) i++;
      const [ax, ay] = points[i], [bx, by] = points[Math.min(i + 1, points.length - 1)];
      const f = bx === ax ? 1 : Math.max(0, Math.min(1, (x - ax) / (bx - ax)));
      const px = ax + (bx - ax) * f, py = ay + (by - ay) * f;
      head.setAttribute('transform', `translate(${px.toFixed(1)} ${py.toFixed(1)})`);
      if (px - spark < 17) return;
      spark = px;
      const dot = document.createElementNS(NS, 'circle');
      for (const [key, value] of Object.entries({cx: px, cy: py, r: .8 + Math.random(), fill: color})) dot.setAttribute(key, value);
      svg.insertBefore(dot, head);
      const drift = (Math.random() - .5) * 26;
      dot.animate([{opacity: .75, transform: 'none'}, {opacity: 0, transform: `translate(${-4 - Math.random() * 9}px, ${drift}px)`}],
        {duration: 420 + Math.random() * 380, easing: 'ease-out'}).onfinish = () => dot.remove();
    },
    leave() { head.animate([{opacity: 1}, {opacity: 0}], {duration: 380, easing: 'ease-out'}).onfinish = () => head.remove(); }
  };
}

// Draws every `.pen` group from left to right, led by a pulse on each [data-pulse] line.
let clips = 0;
export function sweep(svg, {duration = 1250, easing = glide, onStep, done} = {}) {
  const pens = [...svg?.querySelectorAll('.pen') ?? []];
  if (!pens.length) return null;
  const {width, height} = svg.viewBox.baseVal?.width ? svg.viewBox.baseVal : {width: svg.clientWidth, height: svg.clientHeight};
  const clip = document.createElementNS(NS, 'clipPath'), window = document.createElementNS(NS, 'rect');
  clip.id = `pen-${++clips}`;
  window.setAttribute('height', height);
  window.setAttribute('width', 0);
  clip.append(window);
  svg.prepend(clip);
  for (const pen of pens) pen.setAttribute('clip-path', `url(#${clip.id})`);
  const pulses = [...svg.querySelectorAll('.pen [data-pulse]')].map(path => pulse(svg, path));
  const from = Math.min(width, ...pulses.map(p => p.start)), start = pulses.length ? from : 0;
  return run(duration, p => {
    const x = start + (width - start) * p;
    window.setAttribute('width', x);
    for (const each of pulses) each.to(x);
    onStep?.(p, x);
  }, {easing, done() {
    for (const pen of pens) pen.removeAttribute('clip-path');
    clip.remove();
    for (const each of pulses) each.leave();
    done?.();
  }});
}

// Ranges open outward from their median, then the recorded value moves off it to where it landed.
export function unfold(svg) {
  const easing = 'cubic-bezier(.2,.75,.25,1)';
  svg.querySelectorAll('.interval').forEach((row, i) => {
    const mid = Number(row.dataset.mid), range = row.querySelector('.interval-range'), dot = row.querySelector('.interval-dot');
    const delay = i * 130;
    range.animate([0, 1].map(k => ({transform: `translateX(${mid}px) scaleX(${k}) translateX(${-mid}px)`})), {duration: 620, delay, easing, fill: 'backwards'});
    row.querySelector('.interval-mid').animate([{opacity: 0}, {opacity: 1}], {duration: 240, delay, fill: 'backwards'});
    const offset = mid - Number(dot.getAttribute('cx'));
    dot.animate([{transform: `translateX(${offset}px)`, opacity: 0}, {transform: `translateX(${offset}px)`, opacity: 1, offset: .25}, {transform: 'none', opacity: 1}],
      {duration: 860, delay: delay + 330, easing, fill: 'backwards'});
  });
  return null;
}

// Bars leave their baseline one after another, in reading order. `y` is the zero line.
export function rise(bars, y, {spread = 520, duration = 460} = {}) {
  bars.forEach((bar, i) => bar.animate(
    [0, 1].map(k => ({transform: `translateY(${y}px) scaleY(${k}) translateY(${-y}px)`})),
    {duration, delay: i / Math.max(1, bars.length - 1) * spread, easing: 'cubic-bezier(.2,.75,.25,1)', fill: 'backwards'}));
  return null;
}

// Horizontal bars in a list fill from the left the first time the list is seen.
export function fillBars(host, marks = 'i') {
  if (!moving() || host.dataset.filled) return;
  host.dataset.filled = 'true';
  host.classList.add('awaiting-marks');
  whenSeen(host, () => {
    host.classList.remove('awaiting-marks');
    if (moving()) host.querySelectorAll(marks).forEach((bar, i) => bar.animate([{transform: 'scaleX(0)'}, {transform: 'none'}],
      {duration: 560, delay: i * 45, easing: 'cubic-bezier(.2,.75,.25,1)', fill: 'backwards'}));
  }, .25);
}

// Remembers the outlines on screen, so a redrawn chart can move from the old shape to the new one.
export const outlines = root => new Map([...root.querySelectorAll('[data-morph]')].map(el => [el.dataset.morph, el.getAttribute('d')]));
export function morph(root, before, duration = 420) {
  const moves = [];
  for (const el of root.querySelectorAll('[data-morph]')) {
    const from = before.get(el.dataset.morph), to = el.getAttribute('d');
    if (from === to) continue;
    const a = from && numbers(from), b = numbers(to);
    if (a?.length !== b.length) { el.animate([{opacity: 0}, {opacity: 1}], {duration, easing: 'ease-out'}); continue; }
    moves.push({el, a, b, to, words: to.split(NUMBER)});
  }
  if (!moves.length) return null;
  const step = p => {
    for (const {el, a, b, to, words} of moves)
      el.setAttribute('d', p === 1 ? to : b.reduce((d, value, i) => d + (a[i] + (value - a[i]) * p).toFixed(1) + words[i + 1], words[0]));
  };
  step(0);
  return run(duration, step);
}

// Moves a printed figure to its new value. The first value appears at once.
const shown = new WeakMap();
export function tally(el, value, format, duration = 380) {
  const now = shown.get(el);
  now?.job?.cancel();
  const from = now?.value;
  if (from === undefined || !Number.isFinite(from) || !Number.isFinite(value) || from === value || !moving()) {
    shown.set(el, {value});
    el.innerHTML = format(value);
    return;
  }
  const state = {value: from};
  shown.set(el, state);
  state.job = run(duration, p => { state.value = from + (value - from) * p; el.innerHTML = format(state.value); });
}
