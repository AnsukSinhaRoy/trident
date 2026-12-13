// Procedural conceptual illustration. No market feed, network access or trade logic.
const canvas = document.querySelector('#observatory-field');
if (canvas) {
 const ctx=canvas.getContext('2d', {alpha:true});
 if(ctx){
 const art=canvas.parentElement,hero=art.closest('.hero'),motion=matchMedia('(prefers-reduced-motion: reduce)'),TAU=Math.PI*2;
 const compactLayout = matchMedia('(max-width:900px)');
 const root = document.documentElement;
 const introDuration = 2320;
 let introElapsed = root.classList.contains('observatory-intro-pending') && !motion.matches ? 0 : introDuration;
 const unit = value => Math.max(0, Math.min(1, value));
 const smooth = value => value * value * (3 - 2 * value);
 const introProgress = (start, end) => unit((introElapsed - start) / (end - start));
 const introFade = (start, end) => smooth(introProgress(start, end));

 function finishIntro() {
  if (introElapsed === introDuration) return;
  introElapsed = introDuration;
  root.classList.remove('observatory-intro-pending');
  hero.classList.remove('engine-starting');
  hero.style.removeProperty('--intro-copy');
  hero.style.removeProperty('--intro-detail');
 }

 function advanceIntro(elapsed, now) {
  if (introElapsed === introDuration) return;
  if (motion.matches) {
   finishIntro();
   return;
  }
  if (introElapsed + elapsed >= introDuration) {
   finishIntro();
   startDragPreview(now);
   return;
  }
  if (!last) {
   hero.classList.add('engine-starting');
   root.classList.remove('observatory-intro-pending');
  }
  introElapsed += elapsed;
  hero.style.setProperty('--intro-copy', introFade(190, 680).toFixed(3));
  hero.style.setProperty('--intro-detail', introFade(890, 1860).toFixed(3));
 }

 let w=0,h=0,dpr=1,raf=0,visible=true,t=0,last=0, mx=-1e4,my=-1e4,px=0,py=0,active=false;
 let seed=82417; const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 // Thin the original samples without shifting the seeded candlestick sequence.
 const stars=Array.from({length:210},()=>({x:rand(),y:rand(),r:.4+rand()*1.25,p:rand()*TAU,v:rand(),dx:0,dy:0})).filter((_, i) => i % 3 === 0);
 // Seeded, irregular samples: no per-frame randomness or flickering.
 const globe = Array.from({ length: 4200 }, (_, i) => {
  const y = Math.max(-.999, Math.min(.999, 1 - 2 * (i + .5) / 4200 + (rand() - .5) * .023));
  const angle = i * 2.3999632297 + (rand() - .5) * .16;
  const ring = Math.sqrt(1 - y * y);
  const noise = rand(), size = rand();
  const thickness = .72 + Math.sqrt(size) * .34 + (noise - .65) * .04;
  return [ring * Math.cos(angle), y, ring * Math.sin(angle), noise, size, thickness];
 }).filter(([, , , noise]) => noise > .40);
 const ribbons=[{phase:.7,base:-.11,amp:.125,freq:1.37,width:.165,drift:.29,twist:1.2},{phase:2.4,base:.012,amp:.084,freq:2.04,width:.095,drift:-.19,twist:2.8},{phase:4.9,base:.15,amp:.12,freq:1.08,width:.12,drift:.23,twist:4.5}];
 const waveDust=ribbons.map(()=>Array.from({length:440},()=>{const cluster=rand(),u=cluster<.45?(.2+rand()*.39):cluster<.78?(.57+rand()*.4):rand();return {u,v:rand(),speed:.009+rand()*.026,size:.25+rand()**2*1.05,alpha:.08+rand()**2*.48,phase:rand()*TAU};}).filter((_, i) => i % 3 === 0));
 const groundDust=Array.from({length:1150},()=>({u:rand(),d:rand()**1.3,r:.25+rand()**2*.65,p:rand()*TAU,a:.07+rand()*.19})).filter((_, i) => i % 4 === 0);
 const orbits=[{rx:1.53,ry:.38,angle:-.57,phase:.4,speed:.36,count:3,offset:.035},{rx:1.19,ry:.74,angle:.67,phase:2.2,speed:-.23,count:2,offset:-.02},{rx:1.67,ry:.25,angle:.14,phase:4.1,speed:.18,count:4,offset:.07},{rx:1.28,ry:.52,angle:-1.04,phase:1.2,speed:-.28,count:2,offset:-.03}];
 const orbitDust=orbits.map(o=>Array.from({length:o.count},()=>({a:rand()*TAU,r:.65+rand()*1.1,b:.35+rand()*.5,tail:.05+rand()*.15})).filter((_, i) => i % 2 === 0));
 const candles=[];let val=0;for(let i=0;i<190;i++){const o=val;val+= (rand()-.48)*.13;val=Math.max(-.52,Math.min(.52,val));candles.push({o,c:val,hi:Math.max(o,val)+.025+rand()*.06,lo:Math.min(o,val)-.025-rand()*.06});}

 const strandPosition = (index, ribbon) => (index / 18) ** (ribbon === 1 ? 1.65 : .82);
 const waveSegments = 88;
 const floorSegments = 72;
 const orbitSegments = 100;
 const angleSamples = segments => Array.from({ length: segments + 1 }, (_, i) => {
  const angle = i / segments * TAU;
  return { angle, sine: Math.sin(angle), cosine: Math.cos(angle) };
 });
 const floorAngles = angleSamples(floorSegments);
 const floorSecondary = [0, 1].map(j => floorAngles.map(({ angle }) => .018 * Math.sin(angle * 2 + j * 2)));
 const floorRadial = new Float64Array(floorSegments + 1);
 const floorLift = new Float64Array(floorSegments + 1);
 const orbitAngles = angleSamples(orbitSegments);
 const waveStrand = (position, phase) => ({
  across: position - .5,
  sine: Math.sin(position * 4),
  cosine: Math.cos(position * 4),
  bend: Math.sin(position * 5 + phase)
 });
 const waveProfiles = ribbons.map(({ phase }, j) => ({
  grid: Array.from({ length: waveSegments + 1 }, () => ({})),
  boundaries: Array.from({ length: 10 }, (_, i) => waveStrand(i / 9, phase)),
  strands: Array.from({ length: 19 }, (_, i) => waveStrand(strandPosition(i, j), phase)),
  crest: waveStrand(.47, phase)
 }));
 let signalPaint;
 let signalMask;
 let signalMaskRadius = 0;
 const pulseRoutes = ribbons.flatMap((_, ribbon) => Array.from({ length: 15 }, (_, i) => ({
  ribbon, index: i + 2, strand: strandPosition(i + 2, ribbon)
 })));
 const pulseColors = ['148,211,249', '160,222,246', '199,179,250'];
 const sparkLifetime = 465;
 const rippleDuration = 1060;
 const floorDelay = 165, floorDuration = 1030;
 const surfacePhases = Array.from({ length: 4 }, () => Math.random() * TAU);
 const surfaceSteps = 100;
 const surfaceSamples = new Float32Array(surfaceSteps + 1);
 let pulses = [];
 let previousRoutes = [];
 let ripples = [];
 let sphere = null;
 let pendingPointer = null;
 let pointerFrame = 0;
 const cursor = { x: 0, y: 0, pressure: 0 };
 const signalSteps = hero.querySelectorAll('.signal-flow li');
 const previewTaps = [170, 1110, 2050];
 const previewHold = 175;
 let dragPreview = null;

 function startDragPreview(now) {
  const direction = Math.random() < .5 ? -1 : 1;
  dragPreview = {
   started: now,
   points: [
    { x: direction * (.53 + Math.random() * .11), y: -.39 },
    { x: -direction * (.49 + Math.random() * .09), y: -.31 },
    { x: -direction * (.34 + Math.random() * .13), y: .48 }
   ],
   nextTap: 0
  };
  hero.classList.add('signal-flow-sequencing');
 }

 function finishDragPreview() {
  dragPreview = null;
  hero.classList.remove('signal-flow-sequencing');
 }

 function updateDragPreview(now) {
  if (!dragPreview) return null;
  const { started, points } = dragPreview;
  const age = now - started;
  if (age >= previewTaps.at(-1) + 450) {
   finishDragPreview();
   return null;
  }
  let { nextTap } = dragPreview;
  while (nextTap < previewTaps.length && age >= previewTaps[nextTap]) {
   emitSignal(started + previewTaps[nextTap], points[nextTap], true);
   signalSteps[nextTap]?.classList.add('signal-step-revealed');
   nextTap++;
  }
  if (nextTap === previewTaps.length) {
   finishDragPreview();
   return null;
  }
  dragPreview.nextTap = nextTap;
  if (nextTap === 0) return null;
  const dragStart = previewTaps[nextTap - 1] + previewHold;
  if (age < dragStart) return null;
  const from = points[nextTap - 1];
  const to = points[nextTap];
  const travel = (age - dragStart) / (previewTaps[nextTap] - dragStart);
  const progress = smooth(travel);
  const curve = Math.sin(progress * Math.PI);
  return {
   x: from.x + (to.x - from.x) * progress + (nextTap === 2 ? Math.sign(from.x) * .17 * curve : 0),
   y: from.y + (to.y - from.y) * progress - (nextTap === 1 ? .23 * curve : 0),
   pressure: .88 * smooth(unit(Math.min(travel, 1 - travel) * 10))
  };
 }

 function emitSignal(started, { x, y }, hint = false) {
  const tilt = -.86 + Math.random() * 1.52;
  ripples.push({
   started, x, y, hint,
   angle: Math.atan2(y, x),
   offset: Math.hypot(x, y),
   cosine: Math.cos(tilt),
   sine: Math.sin(tilt),
   aspect: .75 + Math.random() * .14
  });
  const availableRoutes = pulseRoutes.filter(route => !previousRoutes.includes(route));
  const selectedRoutes = [];
  for (let i = 0; i < 3; i++) {
   // Keep routes in a shared ribbon far enough apart for their trails to read separately.
   const choices = availableRoutes.filter(route => {
    const nearby = selectedRoutes.filter(selected => selected.ribbon === route.ribbon);
    return nearby.length < 2 && nearby.every(selected => Math.abs(selected.index - route.index) >= 7);
   });
   selectedRoutes.push(choices[Math.floor(Math.random() * choices.length)]);
  }
  previousRoutes = selectedRoutes;
  const firstDirection = Math.random() < .5 ? -1 : 1;
  pulses.push(...selectedRoutes.map(({ ribbon, strand }, index) => {
   const start = started + 145 + index * (180 + Math.random() * 62);
   const direction = index === 2 ? (Math.random() < .5 ? -1 : 1) : firstDirection * (1 - index * 2);
   return {
    ribbon, strand, direction,
    side: Math.random() < .5 ? -1 : 1,
    reach: .78 + Math.random() * .16,
    start,
    end: start + 1300 + Math.random() * 380,
    nextSample: start,
    trace: [],
    sparks: []
   };
  }));
 }

 hero.addEventListener('trident:signal', event => {
  if (motion.matches) return;
  finishIntro();
  finishDragPreview();
  const rect = event.detail?.clientX !== undefined && canvas.getBoundingClientRect();
  const hit = rect && spherePoint(event.detail.clientX - rect.left, event.detail.clientY - rect.top);
  const angle = Math.random() * TAU;
  const offset = Math.sqrt(.39 ** 2 + Math.random() * (.64 ** 2 - .39 ** 2));
  emitSignal(performance.now(), hit || { x: Math.cos(angle) * offset, y: Math.sin(angle) * offset });
  queueFrame();
 });
 function path(points){ctx.beginPath();for(let i=0;i<points.length;i++){const [x,y]=points[i];i?ctx.lineTo(x,y):ctx.moveTo(x,y);}}
 function halo(x, y, r, color, alpha) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
  gradient.addColorStop(0, `rgba(${color},${alpha})`);
  gradient.addColorStop(.18, `rgba(${color},${alpha * .45})`);
  gradient.addColorStop(1, `rgba(${color},0)`);
  return gradient;
 }
 function glow(x,y,r,color,alpha){ctx.fillStyle=halo(x,y,r,color,alpha);ctx.fillRect(x-r,y-r,2*r,2*r);}
 function dot(x,y,r,c){ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();}

 // These paints have fixed stops. Rebuild them only when the backing canvas changes.
 function createSignalPaint() {
  const gradient = stops => {
   const fill = ctx.createLinearGradient(0, 0, w, 0);
   for (const [position, color] of stops) fill.addColorStop(position, color);
   return fill;
  };
  const bands = Array.from({ length: 9 }, (_, i) => {
   const alpha = .008 + .021 * Math.sin(i / 9 * Math.PI);
   return gradient([[0, '#216dd000'], [.35, `rgba(49,103,155,${alpha})`],
    [.68, `rgba(68,123,177,${alpha * 1.45})`], [1, `rgba(105,91,157,${alpha * 1.3})`]]);
  });
  const lines = ribbons.map((_, j) => Array.from({ length: 19 }, (_, i) => {
   const alpha = (.08 + .13 * Math.sin(strandPosition(i, j) * Math.PI)) * (.65 + .35 * Math.sin(i * 2.7 + j) ** 2);
   return gradient([[0, '#2e82cf00'], [.3, `rgba(77,143,194,${alpha * .75})`],
    [.61, `rgba(106,168,211,${alpha * 1.1})`], [1, `rgba(141,125,188,${alpha * .9})`]]);
  }));
  const crest = gradient([[0, '#247cce00'], [.36, '#5598c268'], [.64, '#99bdd59c'], [1, '#9a8eb888']]);
  return { bands, lines, crest, atmosphere: halo(w * .93, h * .72, h * .5, '42,36,62', .032) };
 }

 function surfaceScale(angle, clock, kicks) {
  const rise = (.5 + .5 * Math.cos(angle - clock * .77 + surfacePhases[2])) ** 7;
  const dip = (.5 + .5 * Math.cos(angle + clock * .53 + surfacePhases[3])) ** 6;
  const wobble = .013 * Math.sin(angle * 2 - clock * .48 + surfacePhases[0]) +
   .012 * Math.sin(angle * 3 + clock * .63 + surfacePhases[1]) + .020 * rise - .015 * dip;
  let deflection = 0;
  for (const { contact, flex } of kicks) deflection += flex * (.5 + .5 * Math.cos(angle - contact)) ** 7;
  return 1 + wobble + Math.max(-.05, Math.min(.05, deflection));
 }

 function sampledSurface(angle) {
  const position = (angle / TAU + 1) % 1 * surfaceSteps;
  const index = Math.floor(position);
  return surfaceSamples[index] + (surfaceSamples[index + 1] - surfaceSamples[index]) * (position - index);
 }

 function spherePoint(x, y) {
  if (!sphere) return null;
  const u = (x - sphere.x) / sphere.radius, v = (y - sphere.y) / sphere.radius;
  if (u * u + v * v > 1.10 ** 2) return null;
  return Math.hypot(u, v) <= sampledSurface(Math.atan2(v, u)) * 1.04 ? { x: u, y: v } : null;
 }

 function updatePointer() {
  pointerFrame = 0;
  if (!pendingPointer) return;
  const { clientX, clientY } = pendingPointer;
  pendingPointer = null;
  const rect = canvas.getBoundingClientRect();
  mx = clientX - rect.left;
  my = clientY - rect.top;
  active = !motion.matches;
  hero.classList.toggle('engine-hover', Boolean(spherePoint(mx, my)));
 }

 function drawPulse(pulse, now, cx, radius, scale, wave, fade) {
  const { ribbon, strand, direction, side, reach, start, end, trace, sparks } = pulse;
  const color = pulseColors[ribbon];
  const size = Math.max(.78, scale);
  const from = radius * .78;
  const to = (direction < 0 ? cx : w - cx) * reach;
  const flight = Math.max(start, Math.min(now, end));

  function sample(stamp) {
   const progress = (stamp - start) / (end - start);
   const travel = progress * (1.24 - .24 * progress);
   const x = cx + direction * (from + (to - from) * travel);
   const clock = Math.max(0, t - (now - stamp) * .00068);
   return { x, y: wave(x, ribbon, strand, clock), stamp, progress };
  }

  // Pin each mark where the particle passed. The wave and the wake can evolve independently.
  pulse.nextSample = Math.max(pulse.nextSample, now - sparkLifetime);
  while (pulse.nextSample <= flight) {
   const point = sample(pulse.nextSample);
   trace.push(point);
   if (Math.random() > .31) {
    const scatter = Math.random() < .78 ? side : -side;
    const speed = (.014 + Math.random() ** 2 * .056) * size * scatter;
    const angle = Math.atan2(wave(point.x + 4, ribbon, strand) - wave(point.x - 4, ribbon, strand), 8);
    sparks.push({ ...point, life: 175 + Math.random() * (sparkLifetime - 175),
     vx: -direction * (.011 + Math.random() * .037) * size - Math.sin(angle) * speed,
     vy: Math.cos(angle) * speed,
     size: (.31 + Math.random() ** 2 * .94) * size,
     alpha: .33 + Math.random() * .49 });
   }
   pulse.nextSample += 13 + Math.random() * 21;
  }

  pulse.trace = trace.filter(point => now - point.stamp < 280);
  pulse.sparks = sparks.filter(spark => now - spark.stamp < spark.life);
  const head = sample(flight);
  const points = now < end ? [...pulse.trace, head] : pulse.trace;
  for (let i = 1; i < points.length; i++) {
   const fromPoint = points[i - 1], toPoint = points[i];
   const strength = (1 - (now - fromPoint.stamp) / 280) ** 2;
   path([[fromPoint.x, fromPoint.y], [toPoint.x, toPoint.y]]);
   ctx.strokeStyle = `rgba(${color},${strength * fade(toPoint.x) * .54})`;
   ctx.lineWidth = size * (.45 + strength * .62);
   ctx.stroke();
  }
  for (const spark of pulse.sparks) {
   const age = now - spark.stamp;
   const remaining = 1 - age / spark.life;
   const x = spark.x + spark.vx * age;
   const y = spark.y + spark.vy * age;
   dot(x, y, spark.size * (.50 + remaining * .50), `rgba(${color},${spark.alpha * remaining * fade(x)})`);
  }

  if (now < end) {
   const light = Math.min(1, (1 - head.progress) * 8) * fade(head.x);
   glow(head.x, head.y, 13 * size, color, light * .62);
   dot(head.x, head.y, 2.25 * size, `rgba(${color},${light * .82})`);
   dot(head.x, head.y, 1.24 * size, `rgba(239,249,255,${light})`);
  }
 }
 function queueFrame() {
  if (!raf && w && h && !motion.matches && visible && !document.hidden) raf = requestAnimationFrame(frame);
 }

 function fadeBackground(cx, cy, radius, grown) {
  if (grown === 0) return;
  const fadeRadius = radius * 1.19;
  if (signalMaskRadius !== fadeRadius) {
   signalMask = ctx.createRadialGradient(0, 0, 0, 0, 0, fadeRadius);
   signalMask.addColorStop(0, 'rgba(0,0,0,1)');
   signalMask.addColorStop(.23, 'rgba(0,0,0,.99)');
   signalMask.addColorStop(.46, 'rgba(0,0,0,.94)');
   signalMask.addColorStop(.68, 'rgba(0,0,0,.66)');
   signalMask.addColorStop(.87, 'rgba(0,0,0,.24)');
   signalMask.addColorStop(1, 'rgba(0,0,0,0)');
   signalMaskRadius = fadeRadius;
  }
  ctx.save();
  ctx.translate(cx, cy);
  const maskScale = .12 + .88 * grown;
  ctx.scale(maskScale, maskScale);
  ctx.globalAlpha = grown;
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = signalMask;
  ctx.fillRect(-fadeRadius, -fadeRadius, fadeRadius * 2, fadeRadius * 2);
  ctx.restore();
 }

 function frame(now) {
 raf = 0;
 if (!w || !h) return;
 if (pendingPointer) updatePointer();
 const elapsed = last ? Math.max(0, now - last) : 0;
 const dt = Math.min(elapsed / 1000, .045);
 advanceIntro(elapsed, now);
 last = now;
 if (!motion.matches) t += dt * .68;
 const mobile = compactLayout.matches;
 const s = mobile ? Math.max(.60, Math.min(w / 700, h / 400)) : Math.min(w / 940, h / 520);
 const cx = w * (mobile ? .50 : .61) + px * 4, cy = h * (mobile ? .43 : .49) + py * 3;
 const R = Math.min(w * (mobile ? .225 : .187), h * (mobile ? .34 : .29));
 ctx.clearRect(0, 0, w, h);
 const marketLight = introFade(140, 690);
 const formation = introProgress(630, 2180);
 const grown = smooth(formation);
 if (marketLight === 0) {
  sphere = null;
  queueFrame();
  return;
 }
 const preview = updateDragPreview(now);
 px+=(active?((mx/w)-.5)-px:-px)*.045;py+=(active?((my/h)-.5)-py:-py)*.045;
 if (ripples.length) ripples = ripples.filter(ripple => now - ripple.started < floorDelay + floorDuration);
 const kicks = [], fronts = [];
 for (const ripple of ripples) {
  const age = now - ripple.started;
  if (age < 0) continue;
  if (age < 760 && ripple.offset > 0) {
   const flex = -.038 * Math.min(1, ripple.offset) * Math.sin(age * .016) * Math.exp(-age / 290);
   kicks.push({ contact: ripple.angle, flex });
  }
  if (age >= rippleDuration) continue;
  const progress = age / rippleDuration;
  const energy = Math.min(1, progress * 14) * (1 - progress) ** .9;
  const distance = .02 + 2.23 * (1 - (1 - progress) ** 1.30);
  fronts.push({
   ...ripple, energy, distance,
   flash: Math.max(0, 1 - progress / .25) ** 1.7,
   cue: ripple.hint ? Math.max(0, 1 - age / 360) : 0,
   near: Math.max(0, distance - .65) ** 2,
   far: (distance + .29) ** 2
  });
 }
 sphere = grown > 0 ? { x: cx, y: cy, radius: R * grown } : null;
 for (let i = 0; i < surfaceSteps; i++) surfaceSamples[i] = surfaceScale(i / surfaceSteps * TAU, t, kicks);
 surfaceSamples[surfaceSteps] = surfaceSamples[0];
 const point = active ? spherePoint(mx, my) : null;
 const follow = 1 - Math.exp(-11 * dt);
 if (point) {
  if (cursor.pressure < .015) { cursor.x = point.x; cursor.y = point.y; }
  cursor.x += (point.x - cursor.x) * follow;
  cursor.y += (point.y - cursor.y) * follow;
 }
 cursor.pressure += ((point ? 1 : 0) - cursor.pressure) * follow;
 const pressurePoint = preview && !point ? preview : cursor;
 const pointerForce = pressurePoint.pressure > .004 ? pressurePoint.pressure : 0;
 const fade=x=>Math.min(1,Math.max(0,x/w*4.2))*Math.min(1,(w-x)/w*15+.2);
 function waveProfile(x,j,clock,profile={}){
  const q=ribbons[j],u=x/w,ph=clock*q.drift+q.phase,local=(x-cx)/R;
  const pinch=1-.46*Math.exp(-((local+.21)**2)*1.1),spread=.32+.74*Math.exp(-((u-(.42+j*.17))**2)/.12);
  const crest=Math.sin(u*TAU*q.freq+ph)*q.amp + .041*Math.sin(u*TAU*(2.45+j*.44)-ph*.72+q.twist)+.013*Math.sin(u*TAU*5.1+ph*.4+j);
  profile.base = cy + h * (q.base + pinch * crest);
  profile.width = h * q.width * spread * (.7 + .3 * Math.sin(u * 9 + q.twist + clock * .13));
  profile.fold = u * 11 + q.twist + clock * .24;
  profile.bend = R * .10 * Math.exp(-((local - .3) ** 2));
  return profile;
 }
 function wave(x,j,k,clock=t){
  const profile = waveProfile(x,j,clock);
  return profile.base + (k - .5) * profile.width + h * .023 * Math.sin(k * 4 + profile.fold) +
   profile.bend * Math.sin(k * 5 + ribbons[j].phase);
 }
 function gridWaveHeight(profile, strand) {
  return profile.base + strand.across * profile.width +
   h * .023 * (strand.sine * profile.foldCos + strand.cosine * profile.foldSin) + profile.bend * strand.bend;
 }
 // Three independent, nonparallel signal ribbons. Irregular density and local folds.
 ctx.globalAlpha = marketLight;
 const spacing = w / waveSegments;
 for(let j=0;j<ribbons.length;j++){
  const { grid, boundaries, strands } = waveProfiles[j];
  for (let i = 0; i <= waveSegments; i++) {
   const profile = waveProfile(i * spacing, j, t, grid[i]);
   profile.foldSin = Math.sin(profile.fold);
   profile.foldCos = Math.cos(profile.fold);
  }
  for (let k = 0; k < 9; k++) {
   const lower = boundaries[k], upper = boundaries[k + 1];
   ctx.beginPath();
   ctx.moveTo(0, gridWaveHeight(grid[0], lower));
   for (let i = 1; i <= waveSegments; i++) ctx.lineTo(i * spacing, gridWaveHeight(grid[i], lower));
   for (let i = waveSegments; i >= 0; i--) ctx.lineTo(i * spacing, gridWaveHeight(grid[i], upper));
   ctx.closePath();
   ctx.fillStyle = signalPaint.bands[k];
   ctx.fill();
  }
  for (let k = 0; k < 19; k++) {
   const strand = strands[k];
   ctx.beginPath();
   ctx.moveTo(0, gridWaveHeight(grid[0], strand));
   for (let i = 1; i <= waveSegments; i++) ctx.lineTo(i * spacing, gridWaveHeight(grid[i], strand));
   ctx.strokeStyle = signalPaint.lines[j][k];
   ctx.lineWidth = .45 + (k % 5 === 0 ? .25 : 0);
   ctx.stroke();
  }
  for(const p of waveDust[j]){const x=((p.u+t*p.speed)%1)*w,y=wave(x,j,p.v)+Math.sin(t*.5+p.phase)*2.5*s;dot(x,y,p.size*s,`rgba(${j===2?'171,158,211':'137,199,239'},${fade(x)*p.alpha*1.52*(.72+.28*Math.sin(t*.7+p.phase)**2)})`);}
 }
 // Moving illustrative candles. The y values are bounded and include rising and falling bars.
 const step=Math.max(8,13*s),shift=t*24*s,offset=shift%step,idx=Math.floor(shift/step),count=Math.ceil(w/step)+2;
 for (let i = 0; i < count; i++) {
  const x = i * step - offset;
  const candle = candles[(i + idx) % candles.length];
  const base = cy + h * .025 + Math.sin(x / w * TAU * 1.55 + t * .12) * h * .09;
  const y = value => base - value * h * .40;
  const opacity = fade(x) * .66;
  const rising = candle.c >= candle.o;
  ctx.strokeStyle = rising ? `rgba(106,219,255,${opacity})` : `rgba(169,143,253,${opacity})`;
  ctx.fillStyle = rising ? `rgba(106,219,255,${opacity * .75})` : `rgba(146,125,243,${opacity * .62})`;
  ctx.lineWidth = .95;
  ctx.beginPath();
  ctx.moveTo(x, y(candle.hi));
  ctx.lineTo(x, y(candle.lo));
  ctx.stroke();
  const open = y(candle.o), close = y(candle.c);
  ctx.fillRect(x - step * .30, Math.min(open, close), step * .60, Math.max(3.35, Math.abs(open - close)));
 }
 // The bright wave crests belong to the same layer as the ribbons and candles.
 const waveLift = (x, j) => j === 1 ? R * .47 * Math.exp(-(((x - cx) / (R * .8)) ** 2)) : 0;
 for (let j = 0; j < 3; j++) {
  const { grid, crest } = waveProfiles[j];
  ctx.beginPath();
  ctx.moveTo(0, gridWaveHeight(grid[0], crest) + waveLift(0, j));
  for (let i = 1; i <= waveSegments; i++) ctx.lineTo(i * spacing, gridWaveHeight(grid[i], crest) + waveLift(i * spacing, j));
  ctx.strokeStyle=signalPaint.crest;ctx.lineWidth=1.1*s;ctx.shadowBlur=7*s;ctx.shadowColor='#55baff';ctx.stroke();ctx.shadowBlur=0;
  const x=((t*.073+j*.22)%1)*w,y=wave(x,j,.47)+waveLift(x,j);glow(x,y,11*s,'109,169,207',.22*fade(x));dot(x,y,.95*s,'#bfd4e5');
 }
 ctx.globalAlpha = 1;

 // A shallow, perspective-projected surface. Interfering expanding wavefronts,
 // directional reflections and irregular crest spacing suggest physical ripples.
 const reflectionLight = introFade(970, 2230);
 if (reflectionLight > 0) {
 ctx.globalAlpha = reflectionLight;
 const floorY=cy+R*1.17;
 glow(cx-R*.09,floorY,R*1.55,'47,82,115',.13);
 for (let k = 0; k <= floorSegments; k++) floorLift[k] = Math.sin(floorAngles[k].angle * 4 + t * .48) * R * .004;
 for(let j=0;j<2;j++){
  const ox=cx+R*(j?.48:-.08),oy=floorY+R*(j?.10:0),speed=j?.085:.105;
  for(let i=0;i<(j?5:9);i++){
   const f=((i/(j?5:9)+t*speed+(j?.27:0))%1),radius=R*(.12+f*(j?1.35:2.02)),strength=(1-f)**1.5*(j?.48:1)*Math.min(1,f*9);
   // All three bands share the same crest, plus a small radial offset.
   for (let k = 0; k <= floorSegments; k++) {
    const { angle } = floorAngles[k];
    const perturbation = 1 + .035 * Math.sin(angle * 3 + t * .45 + i * .6) +
     .021 * Math.sin(angle * 7 - t * .32 + i) + floorSecondary[j][k];
    floorRadial[k] = radius * perturbation;
   }
   for(let band=0;band<3;band++){
    const bandOffset = band * R * .017;
    ctx.beginPath();
    for (let k = 0; k <= floorSegments; k++) {
     const { sine, cosine } = floorAngles[k];
     const r = floorRadial[k] + bandOffset, z = sine * r;
     const perspective = 1 + z / (R * 6);
     const x = ox + cosine * r * perspective, y = oy + z * .19 * perspective + floorLift[k] * f;
     if (k === 0) ctx.moveTo(x, y);
     else ctx.lineTo(x, y);
    }
    const g=ctx.createLinearGradient(ox-radius,oy-radius*.22,ox+radius,oy+radius*.22);g.addColorStop(0,`rgba(34,57,81,${strength*.025})`);g.addColorStop(.31,`rgba(93,141,184,${strength*(band===1?.30:.075)})`);g.addColorStop(.51,`rgba(150,178,204,${strength*(band===1?.43:.10)})`);g.addColorStop(.77,`rgba(105,120,160,${strength*(band===1?.17:.045)})`);g.addColorStop(1,'rgba(35,49,74,0)');ctx.strokeStyle=g;ctx.lineWidth=(band===1?1.15:2.5)*Math.max(.6,s);ctx.stroke();
   }
  }
 }
 // Short, soft specular streaks reflected beneath the engine, not a rigid platform.
 const reflection=ctx.createLinearGradient(0,floorY-R*.08,0,floorY+R*.32);reflection.addColorStop(0,'rgba(139,178,208,0)');reflection.addColorStop(.28,'rgba(115,160,196,.17)');reflection.addColorStop(1,'rgba(76,107,149,0)');ctx.fillStyle=reflection;
 for(let i=0;i<19;i++){const f=i/19,xx=cx+R*(.07*Math.sin(i*2.1+t*.55)-.03),ww=R*(.05+.28*f)*(.5+.5*Math.sin(i*1.6+t*.4)**2);ctx.fillRect(xx-ww/2,floorY-R*.07+f*R*.38,ww,Math.max(.6,s*.7));}
 for (const ripple of ripples) {
  const floorProgress = (now - ripple.started - floorDelay) / floorDuration;
  if (floorProgress <= 0 || floorProgress >= 1) continue;
  const x = cx + ripple.x * R * .48;
  const radius = R * (.12 + 1.75 * (1 - (1 - floorProgress) ** 1.3));
  const light = Math.min(1, floorProgress * 8) * (1 - floorProgress) ** 1.35;
  const shimmer = ctx.createLinearGradient(x - radius, floorY, x + radius, floorY);
  shimmer.addColorStop(0, 'rgba(109,163,205,0)');
  shimmer.addColorStop(.40, `rgba(147,193,230,${light * .37})`);
  shimmer.addColorStop(.68, `rgba(123,168,210,${light * .23})`);
  shimmer.addColorStop(1, 'rgba(109,163,205,0)');
  ctx.beginPath();
  ctx.ellipse(x, floorY, radius, radius * .18, -.024, 0, TAU);
  ctx.strokeStyle = shimmer;
  ctx.lineWidth = Math.max(.8, s) * 1.2;
  ctx.stroke();
 }
 ctx.globalAlpha = 1;
 }

 // Clear the market waves, candles and reflections before painting the sphere.
 fadeBackground(cx, cy, R, grown);
 ctx.save();
 ctx.globalAlpha = marketLight;
 ctx.globalCompositeOperation = 'destination-over';
 ctx.fillStyle = signalPaint.atmosphere;
 ctx.fillRect(w * .93 - h * .5, h * .72 - h * .5, h, h);
 ctx.restore();

 // The steady-state particles grow from the decision point with staggered starts.
 if (formation > 0) {
 const forming = formation < 1;
 const seedLight = smooth(unit(formation / .16)) * (1 - grown) ** 2;
 if (seedLight > 0) glow(cx, cy, R * (.18 + grown * .22), '116,185,239', seedLight * .43);
 const bodyRadius = R * grown;
 const turn = (1 - grown) * .50;
 const turnCos = Math.cos(turn), turnSin = Math.sin(turn);
 // Moving patches of light reveal the volume where its particles collect.
 const highlights = [.49, 2.64, 5.17].map((phase, i) => {
  const angle = phase + t * (.18 + i * .075);
  const radius = sampledSurface(angle) * .93;
  const x = radius * Math.cos(angle), y = radius * Math.sin(angle);
  glow(cx + x * bodyRadius, cy + y * bodyRadius, R * .29, i === 1 ? '140,111,194' : '112,179,232', .115 * grown);
  return { x, y };
 });
 for (const { x, y, flash, cue } of fronts) {
  const hitX = cx + x * R, hitY = cy + y * R;
  if (flash > 0) {
   glow(hitX, hitY, R * .22, '152,208,255', flash * .59);
   dot(hitX, hitY, Math.max(.9, s * 1.7) * (.60 + flash * .40), `rgba(227,243,255,${flash * .90})`);
  }
  if (cue > 0) {
   ctx.beginPath();
   ctx.arc(hitX, hitY, R * (.055 + .15 * (1 - cue)), 0, TAU);
   ctx.lineWidth = Math.max(.8, s * 1.15);
   ctx.strokeStyle = `rgba(178,221,252,${.62 * cue ** 1.5})`;
   ctx.stroke();
  }
 }

 const a=t*.21+px*.15,ca=Math.cos(a),sa=Math.sin(a),tilt=.27+py*.18,ct=Math.cos(tilt),st=Math.sin(tilt);
 for (const [x, y, z, noise, size, thickness] of globe) {
  let distance = R, presence = 1;
  if (forming) {
   const birth = (1 - noise) * .67;
   const gathering = unit((formation - birth) / (1 - birth));
   if (gathering === 0) continue;
   distance *= .025 + .975 * smooth(gathering);
   presence = smooth(unit(gathering * 3.4));
  }
  const xx = x * ca - z * sa, zz = x * sa + z * ca;
  const yy = y * ct - zz * st, depth = y * st + zz * ct;
  if (depth < 0 && noise < .79) continue;
  const edge = (1 - Math.abs(depth)) ** 1.45;
  const band = .5 + .5 * Math.sin(xx * 11 + yy * 7 + t * .35 + Math.sin(yy * 9) * 1.8);
  const patch = .5 + .5 * Math.sin(xx * 17 - yy * 12 + zz * 5);
  const alpha = (.29 + edge * .52) * (.45 + .55 * band) * (.49 + .51 * patch) * (.62 + noise * .66);
  const radius = (.49 + size ** 2 * .90) * Math.max(.67, s);
  const u = xx * thickness, v = yy * thickness;
  let xOffset = 0, yOffset = 0, light = 0;
  for (const ripple of fronts) {
   const dx = u - ripple.x, dy = v - ripple.y;
   const across = dx * ripple.cosine + dy * ripple.sine;
   const along = (dy * ripple.cosine - dx * ripple.sine) / ripple.aspect;
   const distanceSquared = across * across + along * along;
   if (distanceSquared < ripple.near || distanceSquared > ripple.far) continue;
   const distance = Math.sqrt(distanceSquared) + .11 * (1 - depth);
   const gap = distance - ripple.distance;
   const crest = Math.exp(-((gap / .106) ** 2));
   const rebound = Math.exp(-(((gap + .19) / .115) ** 2));
   const shift = ripple.energy * (crest * .071 - rebound * .032) / Math.max(.10, distance);
   xOffset += dx * shift;
   yOffset += dy * shift;
   light += ripple.energy * (crest * (.46 + patch * .40) + rebound * band * .16);
  }
  if (pointerForce) {
   const dx = u - pressurePoint.x, dy = v - pressurePoint.y, distanceSquared = dx * dx + dy * dy;
   if (distanceSquared < .62 ** 2) {
    const distance = Math.sqrt(distanceSquared);
    const pressure = pointerForce * (1 - distance / .62) ** 1.8 * (.77 + .23 * Math.max(0, depth));
    const push = pressure * .34 / Math.max(.09, distance);
    xOffset += (dx - dy * .33) * push;
    yOffset += (dy + dx * .33) * push;
    light += pressure * .59;
   }
  }
  const movement = xOffset * xOffset + yOffset * yOffset;
  const limit = movement > .24 ** 2 ? .24 / Math.sqrt(movement) : 1;
  const radial = Math.min(1, u * u + v * v);
  const strain = radial > .4 ? (sampledSurface(Math.atan2(v, u)) - 1) * radial : 0;
  for (const glint of highlights) {
   const dx = u - glint.x, dy = v - glint.y;
   light += Math.max(0, 1 - (dx * dx + dy * dy) / .15) ** 2 * .35;
  }
  const depthShade = depth < 0 ? .34 + .16 * (1 + depth) : 1;
  const particleAlpha = alpha + .08 * (1 - Math.min(1, alpha));
  const luminance = Math.min(1, (particleAlpha + light) * depthShade) * presence;
  let dx = u * (1 + strain) + xOffset * limit, dy = v * (1 + strain) + yOffset * limit;
  if (forming) {
   const rotatedX = dx * turnCos - dy * turnSin;
   dy = dy * turnCos + dx * turnSin;
   dx = rotatedX;
  }
  dot(cx + dx * distance, cy + dy * distance,
   radius * (1 + Math.min(.6, light) * .48), `rgba(167,210,239,${luminance})`);
 }
 }
 // Far-side orbits show through the particles with softly reduced contrast.
 const orbitLight = introFade(1070, 2250);
 if (orbitLight > 0) {
 ctx.globalAlpha = orbitLight;
 const orbitRadius = R * (.46 + .54 * grown);
 for(let j=0;j<orbits.length;j++){
  const o=orbits[j],angle=o.angle+.03*Math.sin(t*.1+o.phase),rx=orbitRadius*o.rx,ry=orbitRadius*o.ry,ox=cx+o.offset*orbitRadius,oy=cy-orbitRadius*o.offset*.5;
  const rotationCos = Math.cos(angle), rotationSin = Math.sin(angle);
  const position = (cosine, sine) => {
   const X = rx * cosine, Y = ry * sine;
   return [ox + X * rotationCos - Y * rotationSin, oy + X * rotationSin + Y * rotationCos];
  };
  const transmission = (front, x, y) => front ? 1 : .26 + .74 * Math.min(1, ((x - cx) ** 2 + (y - cy) ** 2) / (R * R));
  let [x, y] = position(orbitAngles[0].cosine, orbitAngles[0].sine);
  ctx.lineWidth = j === 0 ? .83 : .55;
  for (let k = 0; k < orbitSegments; k++) {
   const { angle: phase, sine } = orbitAngles[k];
   const next = orbitAngles[k + 1];
   const [endX, endY] = position(next.cosine, next.sine);
   const front = sine > 0, shine = .5 + .5 * Math.sin(phase + o.phase + t * .14);
   ctx.strokeStyle = `rgba(139,178,211,${(.055 + .23 * shine) * (front ? 1 : .57) * transmission(front,x,y)})`;
   ctx.beginPath();
   ctx.moveTo(x, y);
   ctx.lineTo(endX, endY);
   ctx.stroke();
   x = endX;
   y = endY;
  }
  for (const p of orbitDust[j]) {
   const a = t * o.speed + p.a, sine = Math.sin(a);
   const [x, y] = position(Math.cos(a), sine);
   const light = p.b * transmission(sine > 0, x, y);
   const tail = Math.sign(o.speed) * p.tail;
   ctx.beginPath();
   for (let k = 0; k <= 10; k++) {
    const b = a - tail * (1 - k / 10);
    const [trailX, trailY] = position(Math.cos(b), Math.sin(b));
    if (k === 0) ctx.moveTo(trailX, trailY);
    else ctx.lineTo(trailX, trailY);
   }
   ctx.strokeStyle=`rgba(140,182,213,${light*.3})`;ctx.lineWidth=p.r*s*.6;ctx.stroke();
   glow(x,y,(6+p.r*4)*s,j===2?'137,119,177':'112,163,201',light*.42);dot(x,y,p.r*s,`rgba(207,224,237,${light})`);
  }
 }
 }
 // Irregularly sampled foreground, fading with depth, without a point grid.
 ctx.globalAlpha = reflectionLight;
 for(const p of groundDust){const depth=p.d,x=p.u*w,y=h*(.77+depth*.25)+h*.035*Math.sin(p.u*TAU*1.31+t*.32+depth*3)+h*.019*Math.sin(p.u*TAU*3.2-depth*4);const patch=.38+.62*Math.sin(p.u*16+depth*7)**2;dot(x,y,p.r*(.65+depth*.7)*Math.max(.65,s),`rgba(${p.u>.72?'135,128,168':'100,153,190'},${fade(x)*p.a*patch*(1-depth*.7)})`);}
 // Only a little cursor movement carries into the surrounding stars.
 ctx.globalAlpha = introFade(280, 1040);
 for(const p of stars){let x=((p.x+t*(.005+p.v*.007))%1)*w,y=(p.y*.82+.06)*h+Math.sin(t*.65+p.p)*8*s;const dx=x-mx,dy=y-my,d=Math.hypot(dx,dy),rad=72*s;let fx=0,fy=0;if(active&&d<rad&&d>1){const force=(1-d/rad)*3.5*s;fx=dx/d*force;fy=dy/d*force;}p.dx+=(fx-p.dx)*.10;p.dy+=(fy-p.dy)*.10;x+=p.dx;y+=p.dy;const alpha=fade(x)*(.13+.34*(.5+.5*Math.sin(t*.9+p.p)));dot(x,y,p.r*s,`rgba(165,222,255,${alpha})`);}
 ctx.globalAlpha = 1;
 if (pulses.length) {
  pulses = pulses.filter(pulse => now < pulse.end + sparkLifetime);
  for (const pulse of pulses) {
   if (now >= pulse.start) drawPulse(pulse, now, cx, R, s, wave, fade);
  }
 }
 queueFrame();
 }
 function restart(){if(raf)cancelAnimationFrame(raf);raf=0;last=0;if(w&&h)frame(performance.now());}
 function resize() {
  const { width, height } = canvas.getBoundingClientRect();
  const scale = Math.min(devicePixelRatio || 1, 2, Math.sqrt(1850000 / (width * height)));
  if (w === width && h === height && dpr === scale) return;
  w = width;
  h = height;
  dpr = scale;
  if (!w || !h) { sphere = null; return; }
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  signalPaint = createSignalPaint();
  signalMaskRadius = 0;
  if (visible && !document.hidden) restart();
 }
 new ResizeObserver(resize).observe(canvas);
 new IntersectionObserver(([entry]) => {
  if (visible === entry.isIntersecting) return;
  visible = entry.isIntersecting;
  if (visible && !document.hidden) restart();
  else if (raf) { cancelAnimationFrame(raf); raf = 0; }
 }, { threshold: .01 }).observe(art);
 hero.addEventListener('pointermove', event => {
  if (event.pointerType === 'touch') return;
  // High-frequency pointer events share one geometry read per frame.
  pendingPointer = event;
  if (motion.matches && !pointerFrame) pointerFrame = requestAnimationFrame(updatePointer);
 }, { passive: true });
 hero.addEventListener('pointerleave', () => {
  pendingPointer = null;
  if (pointerFrame) cancelAnimationFrame(pointerFrame);
  pointerFrame = 0;
  active = false;
  hero.classList.remove('engine-hover');
 });
 hero.addEventListener('click', event => {
  if (event.defaultPrevented || event.target.closest('a, button')) return;
  const { clientX, clientY } = event;
  const rect = canvas.getBoundingClientRect();
  if (!spherePoint(clientX - rect.left, clientY - rect.top)) return;
  hero.dispatchEvent(new CustomEvent('trident:signal', { detail: { clientX, clientY } }));
 });
 motion.addEventListener('change', () => {
  active = false;
  cursor.pressure = 0;
  px = py = 0;
  t = 0;
  pulses = [];
  ripples = [];
  finishDragPreview();
  restart();
 });
 document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
   if (raf) cancelAnimationFrame(raf);
   raf = 0;
  } else if (visible) restart();
 });
 resize();
 }
}
