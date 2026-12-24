// The night sky of the homepage engine, carried into the inner page banners. Each page gets one
// scene in the same vocabulary: ribbons, candles, dust and a pulse of light. It forms once, comes
// to rest within a few seconds, and wakes again under the pointer. Decorative and hidden from
// assistive technology. Only the performance scene uses data: the shape of the published account.
const banner = document.querySelector('[data-banner]');
const canvas = banner && document.createElement('canvas'), ctx = canvas?.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)'), TAU = Math.PI * 2;
const BLUE = '148,211,249', VIOLET = '199,179,250', RISE = '106,219,255', FALL = '169,143,253';
const clamp = v => Math.max(0, Math.min(1, v)), smooth = v => { v = clamp(v); return v * v * (3 - 2 * v); };

let seed = 82417;
const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const wander = (n, drift, step) => { let v = 0; return Array.from({length: n}, () => v += drift + (random() - .5) * step); };
const at = (xs, u) => { const p = clamp(u) * (xs.length - 1), i = Math.min(xs.length - 2, Math.floor(p)); return xs[i] + (xs[i + 1] - xs[i]) * (p - i); };

let w = 0, h = 0;
function dot(x, y, r, color, alpha) { ctx.fillStyle = `rgba(${color},${alpha})`; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
function glow(x, y, r, color, alpha) {
  const light = ctx.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, `rgba(${color},${alpha})`); light.addColorStop(.2, `rgba(${color},${alpha * .42})`); light.addColorStop(1, `rgba(${color},0)`);
  ctx.fillStyle = light; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}
function line(route, color, alpha, width, to = 1, from = 0) {
  ctx.beginPath();
  for (let i = 0; i <= 120; i++) { const u = from + (to - from) * i / 120; ctx.lineTo(u * w, route(u) * h); }
  ctx.strokeStyle = `rgba(${color},${alpha})`; ctx.lineWidth = width; ctx.stroke();
}
// Heights run downward on a canvas, so a rise has a close above, and so smaller than, its open.
function candle(x, bar, width, alpha, shift = 0) {
  const color = bar.close <= bar.open ? RISE : FALL;
  ctx.strokeStyle = `rgba(${color},${alpha})`; ctx.fillStyle = `rgba(${color},${alpha * .72})`; ctx.lineWidth = .9;
  ctx.beginPath(); ctx.moveTo(x, (shift + bar.high) * h); ctx.lineTo(x, (shift + bar.low) * h); ctx.stroke();
  ctx.fillRect(x - width / 2, (shift + Math.min(bar.open, bar.close)) * h, width, Math.max(2, Math.abs(bar.close - bar.open) * h));
}
const ribbon = (u, t) => .56 + .13 * Math.sin(u * 7.4 + t * .32) + .05 * Math.sin(u * 17 - t * .21);

const scenes = {
  // The account shown on the page, settling out of the ribbon it arrives as.
  performance() {
    let values = null, bars = [], arrived = 0;
    addEventListener('ceryn:account', ({detail}) => {
      const lo = Math.min(...detail), span = Math.max(...detail) - lo || 1, scaled = detail.map(v => .86 - .68 * (v - lo) / span);
      const size = Math.max(1, Math.floor(scaled.length / 54));
      bars = [];
      for (let i = 0; i + size <= scaled.length; i += size) {
        const part = scaled.slice(i, i + size + 1);
        bars.push({u: (i + size / 2) / scaled.length, open: part[0], close: part.at(-1), high: Math.min(...part) - .012, low: Math.max(...part) + .012});
      }
      values = scaled; arrived = 0; wake(3200);
    });
    const route = (offset, t) => u => {
      const settled = values ? smooth(arrived) : 0;
      return ribbon(u, t) * (1 - settled) + (values ? at(values, u) : 0) * settled + offset;
    };
    return {pulses: 1, route: (_, t) => route(0, t), draw(t, form, dt) {
      if (values) arrived = Math.min(1, arrived + (calm.matches ? 1 : dt / 1.5));
      const seen = smooth(arrived * 1.6 - .6);
      for (const b of bars) candle(b.u * w, b, w / 115, .4 * seen * smooth((form - b.u * .6) * 2.5));
      for (let j = -4; j <= 4; j++) line(u => route(0, t)(u) + j * (.012 + .016 * (.5 + .5 * Math.sin(u * 9 + t * .5 + j))), j < 0 ? BLUE : VIOLET, .15, .7, smooth(form));
      ctx.shadowBlur = 9; ctx.shadowColor = '#55baff';
      line(route(0, t), BLUE, .82, 1.5, smooth(form));
      ctx.shadowBlur = 0;
    }};
  },
  // Many histories from one starting point.
  research() {
    const walks = Array.from({length: 30}, (_, i) => ({ys: wander(64, (i / 29 - .5) * .009, .046), a: .1 + random() * .16}));
    const start = .3, y = (walk, t) => u => u < start ? .56 + .012 * Math.sin(u * 30 + t) : .56 + at(walk.ys, (u - start) / (1 - start)) * .9 + .006 * Math.sin(u * 14 + t + walk.a * 50);
    return {pulses: 3, route: (k, t) => y(walks[(k * 11 + 4) % walks.length], t), draw(t, form) {
      const reach = start + (1 - start) * smooth(form);
      walks.forEach((walk, i) => line(y(walk, t), i % 3 ? BLUE : VIOLET, walk.a, .8, reach, start));
      ctx.shadowBlur = 9; ctx.shadowColor = '#55baff';
      line(y(walks[17], t), BLUE, .85, 1.5, reach, start - .1);
      ctx.shadowBlur = 0;
      glow(start * w, .56 * h, 26, BLUE, .5 * smooth(form * 4)); dot(start * w, .56 * h, 2, '239,249,255', smooth(form * 4));
    }};
  },
  // Displayed depth on both sides of a price. Sizes are random and stand for nothing.
  methodology() {
    const columns = 78, levels = 7, sizes = Array.from({length: columns}, () => Array.from({length: levels * 2}, () => .25 + random() * .75));
    const price = wander(columns, 0, .05), mid = (u, t) => .52 + at(price, u) * .42 + .008 * Math.sin(u * 20 + t * .5);
    return {pulses: 1, route: (_, t) => u => mid(u, t), draw(t, form, _, pulses) {
      const step = w / columns;
      for (let c = 0; c < columns; c++) {
        const u = (c + .5) / columns, shown = smooth((form * 1.5 - u * .8) * 2.4), y = mid(u, t) * h;
        if (!shown) continue;
        // A passing order takes the nearest levels first. They refill behind it.
        const hit = pulses.reduce((most, p) => Math.max(most, p.u > u ? 1 - (p.u - u) / .16 : 0), 0);
        for (let l = 0; l < levels * 2; l++) {
          const ask = l < levels, depth = ask ? l : l - levels, taken = ask ? clamp(hit * 1.9 - depth * .34) : 0;
          const size = sizes[c][l] * (.78 + .22 * Math.sin(t * .7 + c * .9 + l * 2.1)) * (1 - taken);
          ctx.fillStyle = `rgba(${ask ? VIOLET : BLUE},${(.46 - depth * .052) * shown * size})`;
          ctx.fillRect(u * w - step * .34, y + (ask ? -1 : 1) * (7 + depth * 8.4) - 2.3, step * .68, 4.6);
        }
      }
      line(u => mid(u, t), '214,234,250', .72, 1.2, smooth(form));
    }};
  },
  // A radio carrier, fading as it travels, read as a market.
  about() {
    const bars = [];
    let v = 0;
    for (let i = 0; i < 34; i++) { const open = v; v = Math.max(-.2, Math.min(.2, v + (random() - .52) * .15)); bars.push({open, close: v, high: Math.min(open, v) - .02 - random() * .05, low: Math.max(open, v) + .02 + random() * .05}); }
    const join = .56, middle = .52, envelope = u => .4 * smooth(u * 5) * (.36 + .64 * Math.abs(Math.sin(u * 9.2 + 1))) * smooth((join + .05 - u) * 7);
    const wave = (t, j = 0) => u => middle + envelope(u) * Math.sin(u * 150 - t * 2.2 + j * .35) * (1 - j * .16);
    const reads = u => at(bars.map(b => b.close), (u - join) / (1 - join));
    return {pulses: 2, route: (_, t) => u => middle + envelope(u) * Math.sin(u * 40 - t) * .4 + reads(u) * smooth((u - join + .04) * 12), draw(t, form) {
      const reach = Math.min(join + .05, smooth(form * 1.4) * (join + .05));
      for (let j = 3; j >= 0; j--) {
        ctx.beginPath();
        for (let x = 0; x <= reach * w; x += 2) ctx.lineTo(x, wave(t, j)(x / w) * h);
        ctx.strokeStyle = `rgba(${j % 2 ? VIOLET : BLUE},${j ? .2 : .7})`; ctx.lineWidth = j ? .8 : 1.3; ctx.stroke();
      }
      bars.forEach((b, i) => {
        const u = join + (i + .5) / 34 * (1 - join);
        candle(u * w, b, Math.max(3, w / 150), .74 * smooth((form * 1.5 - u) * 4), middle + .012 * Math.sin(t * .6 + i * .5));
      });
    }};
  }
};

const dust = Array.from({length: 84}, () => ({u: random(), v: random(), r: .35 + random() * .85, p: random() * TAU, s: .003 + random() * .006}));
let scene, frame = 0, last = 0, t = 0, form = 0, energy = 1, restAt = 0, visible = true, pulses = [], made = 0;

function emit(from = 0) { if (!calm.matches) pulses.push({k: made++, u: from, speed: .3 + random() * .1, trail: [], sparks: []}); }
function wake(ms) { restAt = Math.max(restAt, performance.now() + ms); queue(); }
function queue() { if (!frame && scene && visible && !document.hidden) frame = requestAnimationFrame(render); }

function drawPulse(pulse, dt, now) {
  pulse.u += pulse.speed * dt;
  const route = scene.route(pulse.k, t), x = pulse.u * w, y = route(pulse.u) * h, light = smooth(pulse.u * 5) * smooth((1 - pulse.u) * 9);
  if (pulse.u < 1) {
    pulse.trail.push([x, y, now]);
    if (random() > .35) pulse.sparks.push({x, y, at: now, life: 260 + random() * 520, vx: -8 - random() * 26, vy: (random() - .5) * 46, r: .4 + random() * .9});
  }
  pulse.trail = pulse.trail.filter(p => now - p[2] < 420);
  pulse.sparks = pulse.sparks.filter(s => now - s.at < s.life);
  for (let i = 1; i < pulse.trail.length; i++) {
    const [ax, ay, stamp] = pulse.trail[i - 1], [bx, by] = pulse.trail[i], left = 1 - (now - stamp) / 420;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
    ctx.strokeStyle = `rgba(${BLUE},${left * left * .8})`; ctx.lineWidth = .7 + left * 1.5; ctx.stroke();
  }
  for (const s of pulse.sparks) { const age = (now - s.at) / 1000, left = 1 - (now - s.at) / s.life; dot(s.x + s.vx * age, s.y + s.vy * age, s.r * (.5 + left * .5), BLUE, left * .7); }
  if (pulse.u < 1) { glow(x, y, 20, BLUE, light * .75); dot(x, y, 1.9, '239,249,255', light); }
  return pulse.u < 1 || pulse.sparks.length > 0;
}

function render(now) {
  frame = 0;
  if (!w) return;
  const dt = last ? Math.min(.05, (now - last) / 1000) : 0;
  last = now;
  energy += ((now < restAt ? 1 : 0) - energy) * (1 - Math.exp(-dt * 2.2));
  t += dt * energy;
  form = calm.matches ? 1 : Math.min(1, form + dt / 1.9);
  ctx.clearRect(0, 0, w, h);
  for (const p of dust) dot((p.u + t * p.s) % 1 * w, (p.v + .012 * Math.sin(t * .6 + p.p)) * h, p.r, BLUE, (.1 + .26 * (.5 + .5 * Math.sin(t * .8 + p.p))) * smooth(form * 2));
  scene.draw(t, form, dt, pulses);
  pulses = pulses.filter(pulse => drawPulse(pulse, dt, now));
  if (!calm.matches && (form < 1 || energy > .015 || pulses.length || now < restAt)) queue(); else last = 0;
}

if (ctx && scenes[banner.dataset.banner]) {
  canvas.className = 'banner-field';
  canvas.setAttribute('aria-hidden', 'true');
  banner.prepend(canvas);
  scene = scenes[banner.dataset.banner]();
  new ResizeObserver(() => {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    if (w === canvas.clientWidth && h === canvas.clientHeight) return;
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (frame) cancelAnimationFrame(frame);
    last = 0; render(performance.now());
  }).observe(canvas);
  wake(4200);
  for (let i = 0; i < scene.pulses; i++) setTimeout(() => { emit(); queue(); }, 1500 + i * 420);
  let ready = 0;
  banner.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
    wake(1200);
    if (event.timeStamp > ready) { ready = event.timeStamp + 1900; emit(clamp(event.offsetX / w - .22)); }
  }, {passive: true});
  banner.addEventListener('pointerdown', event => { if (!event.target.closest('a, button')) { wake(1800); emit(); } });
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; last = 0; queue(); }).observe(banner);
  document.addEventListener('visibilitychange', () => { last = 0; queue(); });
  calm.addEventListener('change', () => { pulses = []; last = 0; queue(); });
}
