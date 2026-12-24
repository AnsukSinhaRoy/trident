// The bootstrap behind Tests 1 and 3, shown as it runs. It deals the same histories, in the same
// order, as resample(), so the share it ends on is the one the tests report.
import {dailyPnl, maxDrawdown, dealer, PATHS} from './robustness.mjs';
import {moving, run, whenSeen} from './motion.mjs';

const $ = id => document.getElementById(id);
const count = new Intl.NumberFormat('en-IN');
const month = new Intl.DateTimeFormat('en-GB', {month: 'short', year: 'numeric', timeZone: 'UTC'});
const pct = v => `${v < 0 && Math.round(v * 100) ? '−' : ''}${count.format(Math.abs(Math.round(v * 100)))}%`;
const POINTS = 140, BIN = .1, LEAD = .1;

// Early sessions are blue and late ones violet, so a shuffled history shows where each piece came from.
const STOPS = [[72, 146, 236], [106, 219, 255], [169, 143, 253], [232, 164, 226]];
function tint(f) {
  const at = Math.min(.9999, Math.max(0, f)) * (STOPS.length - 1), i = Math.floor(at);
  return `rgb(${STOPS[i].map((c, j) => Math.round(c + (STOPS[i + 1][j] - c) * (at - i)))})`;
}
const ease = p => 1 - (1 - p) ** 3;

function surface(canvas) {
  const ctx = canvas.getContext('2d');
  return {ctx, fit() {
    const w = canvas.clientWidth, h = canvas.clientHeight, ratio = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * ratio)) canvas.width = Math.round(w * ratio);
    if (canvas.height !== Math.round(h * ratio)) canvas.height = Math.round(h * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.font = `12px ${getComputedStyle(canvas).fontFamily}`;
    ctx.textBaseline = 'middle';
    return {w, h, ratio};
  }};
}

// Everything about one model that does not depend on how far the dealing has got.
function prepare(agent) {
  const pnl = dailyPnl(agent.backtest), capital = agent.backtest.start, n = pnl.length;
  const days = agent.backtest.closes.map(([day]) => day);
  let sum = 0;
  const recorded = pnl.map(x => (sum += x) / capital), observed = maxDrawdown(pnl) / capital;
  const deal = dealer(pnl), highs = [], lows = [], falls = [];
  for (let p = 0; p < PATHS; p++) {
    const {path, worst} = deal();
    let hi = 0, lo = 0;
    for (const v of path) { if (v > hi) hi = v; if (v < lo) lo = v; }
    highs.push(hi / capital); lows.push(lo / capital); falls.push(worst / capital);
  }
  const at = (xs, f) => [...xs].sort((a, b) => a - b)[Math.round(f * (xs.length - 1))];
  // Bins are aligned with the recorded fall, so every bar is wholly shallower or wholly deeper.
  const first = Math.floor(observed / BIN + 1e-9), deepest = at(falls, .004);
  return {name: agent.name, key: agent.key, pnl, capital, n, days, recorded, observed,
    yMin: Math.min(...recorded, at(lows, .02)), yMax: Math.max(...recorded, at(highs, .975)),
    shallow: -first, deep: Math.max(1, Math.ceil((observed - deepest) / BIN))};
}

export function setupDeal(agents) {
  const tested = agents.filter(a => a.backtest), root = $('deal');
  if (!tested.length || !root) return;
  const paths = surface($('deal-path')), bars = surface($('deal-hist')), cloud = document.createElement('canvas');
  const primary = $('deal-all'), single = $('deal-one'), switcher = $('deal-model');
  const prepared = new Map();
  let model, deal, dealt, deeper, bins, kept, current, job = null, seen = false;

  function reset() {
    job?.cancel(); job = null;
    deal = dealer(model.pnl);
    dealt = deeper = 0;
    bins = new Uint32Array(model.shallow + model.deep);
    kept = [];
    current = null;
    cloud.width = 0;
  }

  const thin = path => Float32Array.from({length: POINTS + 1}, (_, i) => i ? path[Math.round(i / POINTS * (model.n - 1))] / model.capital : 0);
  function next(keep) {
    const {order, path, worst, from, to} = deal(), fall = worst / model.capital;
    dealt++;
    if (fall < model.observed) deeper++;
    // Bin 0 starts at no fall. The recorded fall sits on the edge between `shallow` and the rest.
    const bin = Math.max(0, Math.min(bins.length - 1, model.shallow + Math.floor((model.observed - fall) / BIN + (fall < model.observed ? 0 : -1e-9))));
    bins[bin]++;
    kept.push(thin(path));
    if (!keep) return null;
    const blocks = [];
    for (let k = 0; k < model.n; k++) {
      if (!k || order[k] !== (order[k - 1] + 1) % model.n) blocks.push({at: k, source: order[k], length: 0});
      blocks.at(-1).length++;
    }
    return {blocks, path: Float64Array.from(path, v => v / model.capital), fall, from, to, bin};
  }

  function geometry({w, h}) {
    const left = w < 520 ? 44 : 54, right = w - 8, top = 126, bottom = h - 26;
    const x = k => left + k / (model.n - 1) * (right - left);
    const y = v => bottom - (v - model.yMin) / (model.yMax - model.yMin) * (bottom - top);
    return {left, right, top, bottom, x, y};
  }

  function strip(ctx, {x}, top, blocks) {
    for (const {at, source, length} of blocks) {
      // Neighbouring sessions differ too little to see, so each block is one or more flat slices.
      const slices = Math.max(1, Math.round(length / 12));
      for (let s = 0; s < slices; s++) {
        const a = at + length * s / slices, b = at + length * (s + 1) / slices;
        ctx.fillStyle = tint((source + length * (s + .5) / slices) % model.n / model.n);
        ctx.fillRect(x(a), top, Math.max(.6, x(Math.min(model.n - 1, b)) - x(a) - (s === slices - 1 && blocks.length > 1 ? .7 : -.4)), 13);
      }
    }
  }

  function haze(size, frame) {
    const {w, h, ratio} = size, stale = cloud.width !== Math.round(w * ratio) || cloud.height !== Math.round(h * ratio);
    const ctx = cloud.getContext('2d');
    if (stale) { cloud.width = Math.round(w * ratio); cloud.height = Math.round(h * ratio); cloud.drawn = 0; }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.save();
    ctx.beginPath();
    ctx.rect(frame.left, frame.top, frame.right - frame.left, frame.bottom - frame.top);
    ctx.clip();
    ctx.lineWidth = .8;
    // The deal on show joins the haze once it is replaced.
    const ready = kept.length - (current ? 1 : 0);
    for (; cloud.drawn < ready; cloud.drawn++) {
      const values = kept[cloud.drawn], alpha = .022 + .16 * Math.exp(-cloud.drawn / 45);
      ctx.strokeStyle = `rgba(150,190,232,${alpha})`;
      ctx.beginPath();
      values.forEach((v, i) => ctx.lineTo(frame.x(i / POINTS * (model.n - 1)), frame.y(v)));
      ctx.stroke();
    }
    ctx.restore();
  }

  // `position` runs from 0 to 1 while the current history is being dealt; `mark` fades in its deepest fall.
  function drawPaths(position = 1, mark = 1) {
    const size = paths.fit(), {ctx} = paths, {w, h, ratio} = size, frame = geometry(size), {left, right, top, bottom, x, y} = frame;
    if (!w) return;
    ctx.fillStyle = '#a9bdd2';
    ctx.textAlign = 'left';
    ctx.fillText('As it happened', left, 9);
    ctx.fillText(current ? 'Dealt again' : '', left, 69);
    ctx.textAlign = 'right';
    ctx.fillText(`${month.format(new Date(model.days[0]))} to ${month.format(new Date(model.days.at(-1)))}`, right, 9);
    strip(ctx, frame, 20, [{at: 0, source: 0, length: model.n}]);

    const step = [.5, 1, 2, 2.5, 5, 10].find(s => (model.yMax - model.yMin) / s <= 6) ?? 20;
    ctx.lineWidth = 1;
    for (let v = Math.ceil(model.yMin / step) * step; v <= model.yMax; v += step) {
      ctx.strokeStyle = v === 0 ? '#5f7b98' : '#28405a';
      ctx.beginPath(); ctx.moveTo(left, y(v)); ctx.lineTo(right, y(v)); ctx.stroke();
      ctx.fillText(pct(v), left - 7, y(v));
    }
    ctx.textAlign = 'left'; ctx.fillText('First session', left, h - 9);
    ctx.textAlign = 'right'; ctx.fillText('Last session', right, h - 9);
    haze(size, frame);
    ctx.drawImage(cloud, 0, 0, w, h);

    ctx.save();
    ctx.beginPath(); ctx.rect(left, top - 6, right - left + 4, bottom - top + 12); ctx.clip();
    ctx.strokeStyle = '#f2f7fc'; ctx.lineWidth = 1.7; ctx.lineJoin = 'round';
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    for (let k = 0; k < model.n; k += 4) ctx.lineTo(x(k), y(model.recorded[k]));
    ctx.stroke();
    ctx.setLineDash([]);
    if (current) {
      const reach = position * (1 + LEAD) * model.n - LEAD * model.n, {path, blocks, from, to, fall} = current;
      ctx.lineWidth = 2;
      for (const {at, source, length} of blocks) {
        if (at > reach) break;
        ctx.strokeStyle = tint(source / model.n);
        ctx.beginPath();
        if (at) ctx.moveTo(x(at - 1), y(path[at - 1])); else ctx.moveTo(x(0), y(0));
        for (let k = at; k < Math.min(at + length, reach); k++) ctx.lineTo(x(k), y(path[k]));
        ctx.stroke();
      }
      if (position < 1 && reach > 0) {
        const k = Math.min(model.n - 1, Math.floor(reach)), light = ctx.createRadialGradient(x(k), y(path[k]), 0, x(k), y(path[k]), 14);
        light.addColorStop(0, '#dff1ffcc'); light.addColorStop(.25, '#9fd4ff66'); light.addColorStop(1, '#9fd4ff00');
        ctx.fillStyle = light; ctx.fillRect(x(k) - 14, y(path[k]) - 14, 28, 28);
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x(k), y(path[k]), 2.4, 0, 7); ctx.fill();
      } else if (position === 1 && mark > 0) {
        const peak = from < 0 ? 0 : path[from], a = x(Math.max(0, from)), b = x(to);
        ctx.globalAlpha = mark;
        ctx.fillStyle = '#f4b26b24';
        ctx.fillRect(a, y(peak), Math.max(2, b - a), y(path[to]) - y(peak));
        ctx.strokeStyle = '#f4b26b'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(a, y(peak)); ctx.lineTo(b, y(peak)); ctx.lineTo(b, y(path[to])); ctx.stroke();
        ctx.font = `650 13px ${getComputedStyle($('deal-path')).fontFamily}`;
        const text = `Deepest fall ${pct(fall)}`, room = ctx.measureText(text).width + 12, side = b + room < right;
        ctx.textAlign = side ? 'left' : 'right';
        const ty = Math.min(bottom - 10, Math.max(top + 8, (y(peak) + y(path[to])) / 2));
        ctx.lineWidth = 4; ctx.strokeStyle = '#0e1c2d'; ctx.strokeText(text, b + (side ? 8 : -8), ty);
        ctx.fillStyle = '#ffd9ac'; ctx.fillText(text, b + (side ? 8 : -8), ty);
        ctx.globalAlpha = 1;
      }
    }
    ctx.restore();

    if (!current) return;
    // Blocks leave their place in the record and land where the new history needs them.
    const reach = position * (1 + LEAD) * model.n - LEAD * model.n, flight = LEAD * model.n;
    strip(ctx, frame, 80, current.blocks.filter(b => b.at <= reach));
    if (position < 1) for (const {at, source, length} of current.blocks) {
      const p = (reach + flight - at) / flight;
      if (p <= 0 || p >= 1) continue;
      const f = ease(p), width = Math.max(1.5, x(length) - x(0));
      ctx.globalAlpha = Math.min(1, p * 5);
      ctx.fillStyle = tint(source / model.n);
      ctx.fillRect(x(source) + (x(at) - x(source)) * f, 20 + 60 * f, width, 13);
      ctx.globalAlpha = 1;
    }
  }

  function drawBars(flash = 0) {
    const size = bars.fit(), {ctx} = bars, {w, h} = size;
    if (!w) return;
    const left = 4, right = w - 4, top = 34, bottom = h - 24, slot = (right - left) / bins.length, most = Math.max(4, ...bins);
    const edge = left + model.shallow * slot;
    bins.forEach((value, i) => {
      if (!value) return;
      const tall = Math.max(1.5, value / most * (bottom - top)), wide = Math.max(1, slot - 2), r = Math.min(3, wide / 2, tall);
      ctx.fillStyle = i < model.shallow ? '#76b4e8' : '#f0a860';
      ctx.beginPath(); ctx.roundRect(left + i * slot + 1, bottom - tall, wide, tall, [r, r, 0, 0]); ctx.fill();
      if (flash && i === current?.bin) {
        ctx.globalAlpha = flash; ctx.fillStyle = '#fff'; ctx.fill(); ctx.globalAlpha = 1;
      }
    });
    ctx.strokeStyle = '#5f7b98'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(left, bottom + .5); ctx.lineTo(right, bottom + .5); ctx.stroke();
    ctx.strokeStyle = '#f2f7fc'; ctx.lineWidth = 1.7; ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(edge, 22); ctx.lineTo(edge, bottom); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#f2f7fc';
    const text = `Recorded ${pct(model.observed)}`, half = ctx.measureText(text).width / 2;
    ctx.textAlign = 'center';
    ctx.fillText(text, Math.max(half + 2, Math.min(w - half - 2, edge)), 11);
    ctx.fillStyle = '#a9bdd2';
    ctx.textAlign = 'left'; ctx.fillText('No fall', left, h - 9);
    ctx.textAlign = 'right'; ctx.fillText('Deeper', right, h - 9);
  }

  const buttons = (all, busy = false) => { primary.textContent = all; single.disabled = busy; };
  function tell() {
    const many = dealt >= 30;
    $('deal-share').textContent = many ? pct(deeper / dealt) : `${deeper} of ${dealt}`;
    $('deal-text').textContent = `${many ? `of ${count.format(dealt)} deals` : dealt === 1 ? 'deal' : 'deals'} fell further than the record`;
  }
  function rest() {
    job = null;
    buttons(dealt >= PATHS ? 'Start over' : `Deal all ${count.format(PATHS)}`);
    drawPaths(); drawBars(); tell();
    $('deal-path').setAttribute('aria-label', `${model.name}: ${count.format(dealt)} five-year histories dealt from the same sessions, against the recorded one.`);
    $('deal-hist').setAttribute('aria-label', `Deepest fall in each deal. ${count.format(deeper)} of ${count.format(dealt)} were deeper than the recorded ${pct(model.observed)} of starting capital.`);
    $('deal-status').textContent = `${count.format(deeper)} of ${count.format(dealt)} deals fell further than ${model.name}’s recorded ${pct(-model.observed)}.`;
  }

  function dealOne(duration, then = rest) {
    current = next(true);
    if (!moving()) { then(); return; }
    buttons('Skip to the end', true);
    // The new result is counted when its path is complete, not before.
    const landed = {dealt, deeper};
    dealt--; if (current.fall < model.observed) deeper--;
    bins[current.bin]--;
    drawBars();
    if (dealt) tell(); else { $('deal-share').textContent = 'Dealing…'; $('deal-text').textContent = 'the first new history'; }
    const land = () => { ({dealt, deeper} = landed); bins[current.bin]++; };
    job = run(duration, p => drawPaths(p, 0), {easing: p => p, done() {
      land();
      tell();
      job = run(900, p => { drawPaths(1, Math.min(1, p * 2.5)); drawBars(1 - p); }, {easing: p => p, done: then});
    }});
    job.settle = land;
  }

  function dealRest() {
    const from = dealt, left = PATHS - from;
    if (left <= 0) { rest(); return; }
    if (!moving()) { while (dealt < PATHS) current = next(dealt === PATHS - 1); rest(); return; }
    buttons('Skip to the end', true);
    let shown = 0;
    job = run(6200, p => {
      const target = from + Math.max(1, Math.round(left * p ** 2.6));
      // Single histories stay visible only while they come slowly enough to follow.
      const now = performance.now(), show = now - shown > 180 && p < .55;
      if (p >= .55 && p < 1) current = null;
      while (dealt < target) {
        const last = dealt === target - 1 && (show || p === 1), dealtOne = next(last);
        if (dealtOne) { current = dealtOne; shown = now; }
      }
      drawPaths(1, 0); drawBars(); tell();
    }, {easing: p => p, done: rest});
  }

  function finish() {
    const settle = job?.settle;
    job?.cancel(); job = null;
    if (settle && dealt < kept.length) settle();
    while (dealt < PATHS) current = next(dealt === PATHS - 1);
    rest();
  }
  const play = () => dealOne(3400, dealRest);

  primary.addEventListener('click', () => {
    if (job) { finish(); return; }
    if (dealt >= PATHS) { reset(); play(); } else dealRest();
  });
  single.addEventListener('click', () => {
    if (dealt >= PATHS) reset();
    dealOne(dealt ? 1500 : 3400);
  });

  switcher.replaceChildren(...tested.map(agent => {
    const button = document.createElement('button');
    button.type = 'button';
    button.value = agent.key;
    button.textContent = agent.name;
    return button;
  }));
  function choose(agent) {
    if (!prepared.has(agent.key)) prepared.set(agent.key, prepare(agent));
    model = prepared.get(agent.key);
    for (const button of switcher.children) button.setAttribute('aria-pressed', String(button.value === agent.key));
    reset();
    if (seen) play(); else { drawPaths(); drawBars(); }
  }
  switcher.addEventListener('click', event => {
    const agent = tested.find(a => a.key === event.target.closest('button')?.value);
    if (agent) choose(agent);
  });

  root.hidden = false;
  // The first look at the data costs a moment, so it waits until the section is close.
  const near = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    near.disconnect();
    choose(tested.find(a => a.key === 'trident-2') ?? tested[0]);
    new ResizeObserver(() => { if (!job) { drawPaths(); drawBars(); } }).observe(root);
    whenSeen($('deal-path'), () => { seen = true; play(); }, .5);
  }, {rootMargin: '700px 0px'});
  near.observe(root);
  addEventListener('beforeprint', () => { if (model && dealt < PATHS) { seen = true; finish(); } });
}
