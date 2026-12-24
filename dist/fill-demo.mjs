// Methodology page: one simulated buy order, from decision to slippage. Every size here is invented
// to show the rules. render(t) is a pure function of time, so each step can also be opened directly.
import {moving, run, whenSeen} from './motion.mjs';

const BLUE = '148,211,249', VIOLET = '199,179,250', LIGHT = '239,249,255', TAU = Math.PI * 2;
const clamp = v => Math.max(0, Math.min(1, v)), between = (t, a, b) => clamp((t - a) / (b - a));
const ease = v => 1 - (1 - clamp(v)) ** 3, mix = (a, b, p) => a + (b - a) * p;

// Displayed depth by level, nearest price first. The best ask is taken by someone else in flight.
const DECISION = [.40, .46, .34, .52, .44, .60], ARRIVAL = [0, .42, .30, .22, 0, 0], REFRESH = [0, .20, .52, .40, .34, .56];
const BIDS = [.44, .52, .38, .66, .50, .58];
export const ORDER = 1.2;

// Takes the nearest levels first and never more than is shown.
export function walk(levels, wanted) {
  return levels.map(shown => { const taken = Math.min(shown, wanted); wanted -= taken; return taken; });
}
const first = walk(ARRIVAL, ORDER), firstFill = first.reduce((a, b) => a + b, 0);
const second = walk(REFRESH, ORDER - firstFill);
export const averageLevel = [...first, ...second].reduce((sum, taken, i) => sum + taken * (i % 6), 0) / ORDER;

// Seconds at which each step ends.
export const STEPS = [1.2, 3.4, 5.9, 7.9, 9.4];
const END = STEPS.at(-1);

function setupFill() {
  const canvas = document.getElementById('fill-canvas'), ctx = canvas?.getContext('2d');
  if (!ctx) return;
  const steps = [...document.querySelectorAll('#fill-steps button')], again = document.getElementById('fill-play');
  let w = 0, h = 0, time = END, job = null;

  const text = (string, x, y, {color = '#c6d5e4', align = 'left', weight = 500, size = 13} = {}) => {
    ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(string, x, y);
  };
  const glow = (x, y, r, alpha) => {
    const light = ctx.createRadialGradient(x, y, 0, x, y, r);
    light.addColorStop(0, `rgba(${BLUE},${alpha})`); light.addColorStop(.25, `rgba(${BLUE},${alpha * .4})`); light.addColorStop(1, `rgba(${BLUE},0)`);
    ctx.fillStyle = light; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  };
  const bar = (x, y, width, height, fill) => { if (width <= 0) return; ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(x, y, width, height, Math.min(4, width / 2)); ctx.fill(); };

  function render(t) {
    time = t;
    ctx.clearRect(0, 0, w, h);
    const narrow = w < 520, pad = narrow ? 2 : 10, right = w - pad;

    // The order's journey along the top.
    const lineY = 40, from = pad + 34, to = right - 34, sent = between(t, STEPS[0], STEPS[1] - .35);
    ctx.strokeStyle = '#ffffff2e'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(from, lineY); ctx.lineTo(to, lineY); ctx.stroke();
    for (let i = 0; i <= 10; i++) { const x = mix(from, to, i / 10); ctx.beginPath(); ctx.moveTo(x, lineY - (i % 5 ? 3 : 6)); ctx.lineTo(x, lineY + (i % 5 ? 3 : 6)); ctx.stroke(); }
    const head = mix(from, to, sent);
    const trail = ctx.createLinearGradient(from, 0, Math.max(from + 1, head), 0);
    trail.addColorStop(0, `rgba(${BLUE},.12)`); trail.addColorStop(1, `rgba(${BLUE},.95)`);
    ctx.strokeStyle = trail; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(from, lineY); ctx.lineTo(head, lineY); ctx.stroke();
    const born = ease(between(t, .1, .8));
    glow(head, lineY, 26 * born, sent < 1 ? .9 : .45); ctx.fillStyle = `rgba(${LIGHT},${born})`; ctx.beginPath(); ctx.arc(head, lineY, 3.4, 0, TAU); ctx.fill();
    text('Decision', pad, lineY - 22, {color: '#f2f7fc', weight: 600});
    text('Reaches the exchange', right, lineY - 22, {color: '#f2f7fc', weight: 600, align: 'right'});
    text(`${Math.round(sent * 50)} ms`, Math.max(from + 22, Math.min(to - 22, head)), lineY + 21, {align: 'center', color: '#a4d5f4', weight: 600});

    // The book. Asks run upward from the middle, bids downward.
    const top = 92, foot = h - 62, row = (foot - top) / 12.6, middle = (top + foot) / 2, left = pad + (narrow ? 58 : 92), room = right - left - (narrow ? 74 : 190);
    const levelY = level => middle - row * (level + .8), thick = Math.min(15, row * .62);
    const update = ease(between(t, STEPS[0] + .9, STEPS[0] + 1.6)), refresh = ease(between(t, STEPS[3] - 1.35, STEPS[3] - .95));
    const walking = between(t, STEPS[1], STEPS[2] - .3) * firstFill, finishing = between(t, STEPS[3] - .85, STEPS[3] - .2) * (ORDER - firstFill);
    const eatenFirst = walk(first, walking), eatenSecond = walk(second, finishing), filled = walking + finishing;
    text('Asks', pad, levelY(5), {color: `rgb(${VIOLET})`, weight: 650}); text('Bids', pad, middle + row * 5.8, {color: `rgb(${BLUE})`, weight: 650});
    for (let i = 0; i < 6; i++) {
      const y = levelY(i), before = mix(DECISION[i], ARRIVAL[i], update) - eatenFirst[i], after = REFRESH[i] - eatenSecond[i];
      const shown = refresh > 0 ? mix(Math.max(0, before), after, refresh) : before, eating = refresh > 0 ? eatenSecond[i] > 0 && finishing < ORDER - firstFill && eatenSecond[i] < second[i] : eatenFirst[i] > 0 && eatenFirst[i] < first[i];
      bar(left, y - thick / 2, room * .02, thick, `rgba(${VIOLET},.2)`);
      bar(left, y - thick / 2, Math.max(0, shown) * room, thick, `rgba(${VIOLET},${eating ? .95 : .66 - i * .055})`);
      if (eating) { const x = left + Math.max(0, shown) * room; glow(x, y, 20, .85); ctx.fillStyle = `rgb(${LIGHT})`; ctx.beginPath(); ctx.arc(x, y, 2.6, 0, TAU); ctx.fill(); }
      bar(left, middle + row * (i + .8) - thick / 2, BIDS[i] * room, thick, `rgba(${BLUE},${.42 - i * .045})`);
    }

    // The benchmark is the best ask at the decision. The average fill moves away from it.
    const benchmark = levelY(0), chosen = ease(between(t, .35, 1));
    ctx.globalAlpha = chosen; ctx.setLineDash([4, 4]); ctx.strokeStyle = '#f2f7fc'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(left, benchmark); ctx.lineTo(right, benchmark); ctx.stroke(); ctx.setLineDash([]);
    text(narrow ? 'Benchmark' : 'Benchmark: ask at decision', right, benchmark + 13, {align: 'right', color: '#f2f7fc', size: 12.5});
    ctx.globalAlpha = 1;
    if (filled > 0) {
      const paid = eatenFirst.reduce((sum, v, i) => sum + v * i, 0) + eatenSecond.reduce((sum, v, i) => sum + v * i, 0), y = levelY(paid / filled);
      ctx.strokeStyle = '#f0a860'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(left + room * .62, y); ctx.lineTo(right, y); ctx.stroke();
      text(narrow ? 'Average fill' : 'Average fill price', right, y - 13, {align: 'right', color: '#f6c391', weight: 600, size: 12.5});
      const gap = ease(between(t, STEPS[3], STEPS[4] - .5));
      if (gap > 0) {
        const x = left + room * .62 + (narrow ? 10 : 26);
        ctx.fillStyle = `rgba(240,168,96,${.2 * gap})`; ctx.fillRect(left + room * .62, y, right - left - room * .62, (benchmark - y) * gap);
        ctx.strokeStyle = `rgba(240,168,96,${gap})`; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, y + 3); ctx.lineTo(x, mix(y + 3, benchmark - 3, gap)); ctx.stroke();
        ctx.globalAlpha = gap; text('Slippage', x + 9, (y + benchmark) / 2, {color: '#ffd9b3', weight: 650}); ctx.globalAlpha = 1;
      }
    }

    // How much of the order is done.
    const meterY = h - 26, meterFrom = pad, meterTo = right, share = filled / ORDER;
    text('Order filled', meterFrom, meterY - 16, {size: 12.5}); text(`${Math.round(share * 100)}%`, meterTo, meterY - 16, {align: 'right', color: '#fff', weight: 650});
    bar(meterFrom, meterY, meterTo - meterFrom, 8, '#ffffff1f'); bar(meterFrom, meterY, (meterTo - meterFrom) * share, 8, `rgb(${BLUE})`);

    const current = STEPS.findIndex(end => t < end), active = current < 0 ? STEPS.length - 1 : current;
    steps.forEach((button, i) => {
      if (i === active) button.setAttribute('aria-current', 'step'); else button.removeAttribute('aria-current');
      button.style.setProperty('--done', between(t, i ? STEPS[i - 1] : 0, STEPS[i]).toFixed(3));
    });
  }

  function play() {
    job?.cancel();
    job = null;
    if (!moving()) { render(END); return; }
    again.textContent = 'Skip to the end';
    job = run(END * 1000, p => render(p * END), {easing: p => p, done() { job = null; again.textContent = 'Play again'; }});
  }
  again.hidden = false;
  again.addEventListener('click', () => { if (job) job.finish(); else play(); });
  steps.forEach((button, i) => button.addEventListener('click', () => {
    job?.cancel();
    job = null;
    again.textContent = 'Play again';
    // Just short of the end of a step, everything it does has happened.
    render(i === STEPS.length - 1 ? END : STEPS[i] - .01);
  }));
  new ResizeObserver(() => {
    if (canvas.clientWidth === w && canvas.clientHeight === h) return;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    render(time);
  }).observe(canvas);
  // Until it is seen, the finished picture stands in, so nothing is lost if it never plays.
  whenSeen(canvas, play, .55);
}
if (globalThis.document) setupFill();
