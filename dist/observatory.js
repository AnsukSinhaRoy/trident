// Procedural conceptual illustration. No market feed, network access or trade logic.
const canvas = document.querySelector('#observatory-field');
if (canvas) {
 const ctx=canvas.getContext('2d', {alpha:true});
 if(ctx){
 const art=canvas.parentElement,hero=art.closest('.hero'),motion=matchMedia('(prefers-reduced-motion: reduce)'),TAU=Math.PI*2;
 let w=0,h=0,dpr=1,raf=0,visible=true,t=0,last=0, mx=-1e4,my=-1e4,px=0,py=0,active=false;
 let seed=82417; const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 // Thin the original samples without shifting the seeded candlestick sequence.
 const stars=Array.from({length:210},()=>({x:rand(),y:rand(),r:.4+rand()*1.25,p:rand()*TAU,v:rand(),dx:0,dy:0})).filter((_, i) => i % 3 === 0);
 // Seeded, irregular samples: no per-frame randomness or flickering.
 const globe=Array.from({length:4200},(_,i)=>{const y=Math.max(-.999,Math.min(.999,1-2*(i+.5)/4200+(rand()-.5)*.023)),a=i*2.3999632297+(rand()-.5)*.16,r=Math.sqrt(1-y*y);return [r*Math.cos(a),y,r*Math.sin(a),rand(),rand()];}).filter(([, , , noise]) => noise > .40);
 const ribbons=[{phase:.7,base:-.11,amp:.125,freq:1.37,width:.165,drift:.29,twist:1.2},{phase:2.4,base:.012,amp:.084,freq:2.04,width:.095,drift:-.19,twist:2.8},{phase:4.9,base:.15,amp:.12,freq:1.08,width:.12,drift:.23,twist:4.5}];
 const waveDust=ribbons.map(()=>Array.from({length:440},()=>{const cluster=rand(),u=cluster<.45?(.2+rand()*.39):cluster<.78?(.57+rand()*.4):rand();return {u,v:rand(),speed:.009+rand()*.026,size:.25+rand()**2*1.05,alpha:.08+rand()**2*.48,phase:rand()*TAU};}).filter((_, i) => i % 3 === 0));
 const groundDust=Array.from({length:1150},()=>({u:rand(),d:rand()**1.3,r:.25+rand()**2*.65,p:rand()*TAU,a:.07+rand()*.19})).filter((_, i) => i % 4 === 0);
 const orbits=[{rx:1.53,ry:.38,angle:-.57,phase:.4,speed:.36,count:3,offset:.035},{rx:1.19,ry:.74,angle:.67,phase:2.2,speed:-.23,count:2,offset:-.02},{rx:1.67,ry:.25,angle:.14,phase:4.1,speed:.18,count:4,offset:.07},{rx:1.28,ry:.52,angle:-1.04,phase:1.2,speed:-.28,count:2,offset:-.03}];
 const orbitDust=orbits.map(o=>Array.from({length:o.count},()=>({a:rand()*TAU,r:.65+rand()*1.1,b:.35+rand()*.5,tail:.05+rand()*.15})).filter((_, i) => i % 2 === 0));
 const candles=[];let val=0;for(let i=0;i<190;i++){const o=val;val+= (rand()-.48)*.13;val=Math.max(-.52,Math.min(.52,val));candles.push({o,c:val,hi:Math.max(o,val)+.025+rand()*.06,lo:Math.min(o,val)-.025-rand()*.06});}

 const strandPosition = (index, ribbon) => (index / 18) ** (ribbon === 1 ? 1.65 : .82);
 const pulseRoutes = ribbons.flatMap((_, ribbon) => Array.from({ length: 15 }, (_, i) => ({
  ribbon, index: i + 2, strand: strandPosition(i + 2, ribbon)
 })));
 const pulseColors = ['148,211,249', '160,222,246', '199,179,250'];
 const sparkLifetime = 465;
 const rippleDuration = 1060;
 const surfacePhases = Array.from({ length: 4 }, () => Math.random() * TAU);
 const surfaceSteps = 100;
 const surfaceSamples = new Float32Array(surfaceSteps + 1);
 let pulses = [];
 let previousRoutes = [];
 let ripple = null;
 let sphere = null;
 hero.addEventListener('trident:signal', event => {
  if (motion.matches) return;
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
  const started = performance.now();
  const rect = event.detail?.clientX !== undefined && canvas.getBoundingClientRect();
  const hit = rect && spherePoint(event.detail.clientX - rect.left, event.detail.clientY - rect.top);
  const angle = hit ? Math.atan2(hit.y, hit.x) : Math.random() * TAU;
  const offset = hit ? Math.hypot(hit.x, hit.y) : Math.sqrt(.39 ** 2 + Math.random() * (.64 ** 2 - .39 ** 2));
  const tilt = -.86 + Math.random() * 1.52;
  ripple = {
   started, angle, offset, tilt,
   x: hit ? hit.x : Math.cos(angle) * offset,
   y: hit ? hit.y : Math.sin(angle) * offset,
   cosine: Math.cos(tilt),
   sine: Math.sin(tilt),
   aspect: .75 + Math.random() * .14
  };
  const firstDirection = Math.random() < .5 ? -1 : 1;
  pulses = selectedRoutes.map(({ ribbon, strand }, index) => {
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
  });
  if (!raf && w && h && visible && !document.hidden) raf = requestAnimationFrame(frame);
 });
 function path(points){ctx.beginPath();for(let i=0;i<points.length;i++){const [x,y]=points[i];i?ctx.lineTo(x,y):ctx.moveTo(x,y);}}
 function glow(x,y,r,color,alpha=1){const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,`rgba(${color},${alpha})`);g.addColorStop(.18,`rgba(${color},${alpha*.45})`);g.addColorStop(1,`rgba(${color},0)`);ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);}
 function dot(x,y,r,c){ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();}

 function surfaceScale(angle, shape) {
  const { clock, contact, flex } = shape;
  const rise = (.5 + .5 * Math.cos(angle - clock * .77 + surfacePhases[2])) ** 7;
  const dip = (.5 + .5 * Math.cos(angle + clock * .53 + surfacePhases[3])) ** 6;
  const wobble = .013 * Math.sin(angle * 2 - clock * .48 + surfacePhases[0]) +
   .012 * Math.sin(angle * 3 + clock * .63 + surfacePhases[1]) + .020 * rise - .015 * dip;
  return flex ? 1 + wobble + flex * (.5 + .5 * Math.cos(angle - contact)) ** 7 : 1 + wobble;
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
  return Math.hypot(u, v) <= sampledSurface(Math.atan2(v, u)) ? { x: u, y: v } : null;
 }

 function surfacePath(shape, start = 0, end = TAU) {
  const outline = new Path2D();
  const steps = Math.max(6, Math.ceil((end - start) / TAU * surfaceSteps));
  for (let i = 0; i <= steps; i++) {
   const angle = start + (end - start) * i / steps;
   const radius = shape.radius * sampledSurface(angle);
   const x = shape.x + Math.cos(angle) * radius, y = shape.y + Math.sin(angle) * radius;
   if (i === 0) outline.moveTo(x, y);
   else outline.lineTo(x, y);
  }
  if (end - start >= TAU) outline.closePath();
  return outline;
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
 function frame(now){raf=0;const dt=last?Math.max(0,Math.min((now-last)/1000,.045)):0;last=now;if(!motion.matches)t+=dt*.68;const mobile=matchMedia('(max-width:900px)').matches,s=mobile?Math.max(.60,Math.min(w/700,h/400)):Math.min(w/940,h/520),cx=w*(mobile?.50:.61)+px*4,cy=h*(mobile?.43:.49)+py*3,R=Math.min(w*(mobile?.225:.187),h*(mobile?.34:.29));ctx.clearRect(0,0,w,h);
 px+=(active?((mx/w)-.5)-px:-px)*.045;py+=(active?((my/h)-.5)-py:-py)*.045;
 const elapsed = ripple ? now - ripple.started : Infinity;
 const flex = elapsed >= 0 && elapsed < 760
  ? -.038 * Math.min(1, ripple.offset) * Math.sin(elapsed * .016) * Math.exp(-elapsed / 290) : 0;
 sphere = { x: cx, y: cy, radius: R, clock: t, contact: ripple?.angle, flex };
 for (let i = 0; i < surfaceSteps; i++) surfaceSamples[i] = surfaceScale(i / surfaceSteps * TAU, sphere);
 surfaceSamples[surfaceSteps] = surfaceSamples[0];
 const shell = surfacePath(sphere);
 // Soft atmospheric illumination and a layered particle sea.
 glow(cx,cy,R*2.5,'20,44,73',.075);glow(w*.93,h*.72,h*.5,'42,36,62',.032);
 const fade=x=>Math.min(1,Math.max(0,x/w*4.2))*Math.min(1,(w-x)/w*15+.2);
 function waveProfile(x,j,clock){
  const q=ribbons[j],u=x/w,ph=clock*q.drift+q.phase,local=(x-cx)/R;
  const pinch=1-.46*Math.exp(-((local+.21)**2)*1.1),spread=.32+.74*Math.exp(-((u-(.42+j*.17))**2)/.12);
  const crest=Math.sin(u*TAU*q.freq+ph)*q.amp + .041*Math.sin(u*TAU*(2.45+j*.44)-ph*.72+q.twist)+.013*Math.sin(u*TAU*5.1+ph*.4+j);
  return {
   base: cy + h * (q.base + pinch * crest),
   width: h * q.width * spread * (.7 + .3 * Math.sin(u * 9 + q.twist + clock * .13)),
   fold: u * 11 + q.twist + clock * .24,
   bend: R * .10 * Math.exp(-((local - .3) ** 2)),
   phase: q.phase
  };
 }
 function waveHeight(profile,k){
  return profile.base + (k - .5) * profile.width + h * .023 * Math.sin(k * 4 + profile.fold) + profile.bend * Math.sin(k * 5 + profile.phase);
 }
 function wave(x,j,k,clock=t){
  return waveHeight(waveProfile(x,j,clock),k);
 }
 // Three independent, nonparallel signal ribbons. Irregular density and local folds.
 const samples = 88, spacing = w / samples;
 const waveGrid = ribbons.map((_, j) => Array.from({ length: samples + 1 }, (_, i) => waveProfile(i * spacing, j, t)));
 for(let j=0;j<ribbons.length;j++){
  const grid = waveGrid[j];
  for (let k = 0; k < 9; k++) {
   const lower = k / 9, upper = (k + 1) / 9;
   ctx.beginPath();
   ctx.moveTo(0, waveHeight(grid[0], lower));
   for (let i = 1; i <= samples; i++) ctx.lineTo(i * spacing, waveHeight(grid[i], lower));
   for (let i = samples; i >= 0; i--) ctx.lineTo(i * spacing, waveHeight(grid[i], upper));
   ctx.closePath();
   const g=ctx.createLinearGradient(0,0,w,0),a=.008+.021*Math.sin(k/9*Math.PI);g.addColorStop(0,'#216dd000');g.addColorStop(.35,`rgba(49,103,155,${a})`);g.addColorStop(.68,`rgba(68,123,177,${a*1.45})`);g.addColorStop(1,`rgba(105,91,157,${a*1.3})`);ctx.fillStyle=g;ctx.fill();
  }
  for (let k = 0; k < 19; k++) {
   const f = strandPosition(k, j);
   ctx.beginPath();
   ctx.moveTo(0, waveHeight(grid[0], f));
   for (let i = 1; i <= samples; i++) ctx.lineTo(i * spacing, waveHeight(grid[i], f));
   const g=ctx.createLinearGradient(0,0,w,0),a=(.08+.13*Math.sin(f*Math.PI))*(.65+.35*Math.sin(k*2.7+j)**2);g.addColorStop(0,'#2e82cf00');g.addColorStop(.3,`rgba(77,143,194,${a*.75})`);g.addColorStop(.61,`rgba(106,168,211,${a*1.1})`);g.addColorStop(1,`rgba(141,125,188,${a*.9})`);ctx.strokeStyle=g;ctx.lineWidth=.45+(k%5===0?.25:0);ctx.stroke();
  }
  for(const p of waveDust[j]){const x=((p.u+t*p.speed)%1)*w,y=wave(x,j,p.v)+Math.sin(t*.5+p.phase)*2.5*s;if((x-cx)**2+(y-cy)**2<R*R*.96)continue;dot(x,y,p.size*s,`rgba(${j===2?'171,158,211':'137,199,239'},${fade(x)*p.alpha*1.52*(.72+.28*Math.sin(t*.7+p.phase)**2)})`);}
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
 // A shallow, perspective-projected surface. Interfering expanding wavefronts,
 // directional reflections and irregular crest spacing suggest physical ripples.
 const floorY=cy+R*1.17;
 glow(cx-R*.09,floorY,R*1.55,'47,82,115',.13);
 for(let j=0;j<2;j++){
  const ox=cx+R*(j?.48:-.08),oy=floorY+R*(j?.10:0),speed=j?.085:.105;
  for(let i=0;i<(j?5:9);i++){
   const f=((i/(j?5:9)+t*speed+(j?.27:0))%1),radius=R*(.12+f*(j?1.35:2.02)),strength=(1-f)**1.5*(j?.48:1)*Math.min(1,f*9);
   for(let band=0;band<3;band++){
    const pts=[];for(let k=0;k<=72;k++){const a=k/72*TAU,pert=1+.035*Math.sin(a*3+t*.45+i*.6)+.021*Math.sin(a*7-t*.32+i)+.018*Math.sin(a*2+j*2);const r=radius*pert+band*R*.017;const z=Math.sin(a)*r;const perspective=1+z/(R*6);pts.push([ox+Math.cos(a)*r*perspective,oy+z*.19*perspective+Math.sin(a*4+t*.48)*R*.004*f]);}path(pts);
    const g=ctx.createLinearGradient(ox-radius,oy-radius*.22,ox+radius,oy+radius*.22);g.addColorStop(0,`rgba(34,57,81,${strength*.025})`);g.addColorStop(.31,`rgba(93,141,184,${strength*(band===1?.30:.075)})`);g.addColorStop(.51,`rgba(150,178,204,${strength*(band===1?.43:.10)})`);g.addColorStop(.77,`rgba(105,120,160,${strength*(band===1?.17:.045)})`);g.addColorStop(1,'rgba(35,49,74,0)');ctx.strokeStyle=g;ctx.lineWidth=(band===1?1.15:2.5)*Math.max(.6,s);ctx.stroke();
   }
  }
 }
 // Short, soft specular streaks reflected beneath the engine, not a rigid platform.
 const reflection=ctx.createLinearGradient(0,floorY-R*.08,0,floorY+R*.32);reflection.addColorStop(0,'rgba(139,178,208,0)');reflection.addColorStop(.28,'rgba(115,160,196,.17)');reflection.addColorStop(1,'rgba(76,107,149,0)');ctx.fillStyle=reflection;
 for(let i=0;i<19;i++){const f=i/19,xx=cx+R*(.07*Math.sin(i*2.1+t*.55)-.03),ww=R*(.05+.28*f)*(.5+.5*Math.sin(i*1.6+t*.4)**2);ctx.fillRect(xx-ww/2,floorY-R*.07+f*R*.38,ww,Math.max(.6,s*.7));}
 const floorProgress = (elapsed - 165) / 1030;
 if (floorProgress > 0 && floorProgress < 1) {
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
 ctx.save();
 ctx.clip(shell);
 const core = ctx.createRadialGradient(cx - R * .20, cy - R * .28, R * .05, cx, cy, R * 1.055);
 core.addColorStop(0, 'rgba(5,11,20,.96)');
 core.addColorStop(.59, 'rgba(7,19,32,.91)');
 core.addColorStop(.86, 'rgba(14,32,55,.82)');
 core.addColorStop(1, 'rgba(44,71,105,.75)');
 ctx.fillStyle = core;
 ctx.fillRect(cx - R * 1.1, cy - R * 1.1, R * 2.2, R * 2.2);
 // An off-center impulse catches the glass and moves through its particles.
 const progress = elapsed / rippleDuration;
 const energy = progress >= 0 && progress < 1 ? Math.min(1, progress * 14) * (1 - progress) ** .9 : 0;
 const front = energy ? .02 + 2.23 * (1 - (1 - progress) ** 1.30) : 0;
 if (energy) {
  const x = cx + ripple.x * R, y = cy + ripple.y * R;
  const flash = Math.max(0, 1 - progress / .25) ** 1.7;
  if (flash > 0) {
   glow(x, y, R * .24, '152,208,255', flash * .64);
   dot(x, y, Math.max(.9, s * 1.7) * (.60 + flash * .40), `rgba(227,243,255,${flash * .90})`);
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ripple.tilt);
  ctx.scale(1, ripple.aspect);
  const outer = (front + .14) * R;
  const refraction = ctx.createRadialGradient(0, 0, Math.max(0, front - .13) * R, 0, 0, outer);
  refraction.addColorStop(0, 'rgba(88,138,203,0)');
  refraction.addColorStop(.40, `rgba(86,141,214,${energy * .075})`);
  refraction.addColorStop(.56, `rgba(147,202,249,${energy * .14})`);
  refraction.addColorStop(.72, `rgba(112,166,227,${energy * .06})`);
  refraction.addColorStop(1, 'rgba(88,138,203,0)');
  ctx.fillStyle = refraction;
  ctx.fillRect(-outer, -outer, 2 * outer, 2 * outer);
  ctx.restore();
 }

 const a=t*.21+px*.15,ca=Math.cos(a),sa=Math.sin(a),tilt=.27+py*.18,ct=Math.cos(tilt),st=Math.sin(tilt);
 for (const [x, y, z, noise, size] of globe) {
  const xx = x * ca - z * sa, zz = x * sa + z * ca;
  const yy = y * ct - zz * st, depth = y * st + zz * ct;
  if (depth < -.12) continue;
  const edge = (1 - Math.max(0, depth)) ** 1.65;
  const band = .5 + .5 * Math.sin(xx * 11 + yy * 7 + t * .35 + Math.sin(yy * 9) * 1.8);
  const patch = .5 + .5 * Math.sin(xx * 17 - yy * 12 + zz * 5);
  const alpha = (.12 + edge * .65) * (.30 + .70 * band) * (.53 + .47 * patch) * (.5 + noise * .9);
  const radius = (.43 + size ** 2 * .86) * Math.max(.65, s);
  let xOffset = 0, yOffset = 0, light = 0;
  if (energy) {
   const dx = xx - ripple.x, dy = yy - ripple.y;
   const across = dx * ripple.cosine + dy * ripple.sine;
   const along = (dy * ripple.cosine - dx * ripple.sine) / ripple.aspect;
   // Points at different depths catch the wave at different times, then spring back.
   const distance = Math.hypot(across, along) + .13 * (1 - depth);
   const gap = distance - front;
   const crest = Math.exp(-((gap / .092) ** 2));
   const rebound = Math.exp(-(((gap + .19) / .12) ** 2));
   const shift = energy * (crest * .060 - rebound * .027) / Math.max(.10, distance);
   xOffset = dx * shift;
   yOffset = dy * shift;
   light = energy * (crest * (.31 + patch * .39) + rebound * band * .12);
  }
  const u = xx + xOffset, v = yy + yOffset;
  const radial = Math.min(1, u * u + v * v);
  // Keep the core steady and let the particles nearest the surface stretch with the shell.
  const strain = radial > .4 ? (sampledSurface(Math.atan2(v, u)) - 1) * radial : 0;
  dot(cx + u * (1 + strain) * R, cy + v * (1 + strain) * R, radius * (1 + light * .34), `rgba(167,210,239,${alpha + light})`);
 }
 // Internal filaments curve in several directions, with distinct depths and focus.
 for(let j=0;j<3;j++)for(let k=0;k<8;k++){const pts=[];for(let i=0;i<=76;i++){let q=i/76*2-1;pts.push([cx+q*R,cy+R*(.27+j*.21+.14*Math.sin(q*(4+j*1.1)-t*(.24+j*.11)+j*1.8+k*.10)+(k-4)*.019+.05*Math.sin(q*11+j))]);}path(pts);ctx.strokeStyle=`rgba(${j===2?'145,132,186':'104,162,204'},${.068+k*.008})`;ctx.lineWidth=.6;ctx.stroke();}
 // Uneven internal illumination around the glass limb.
 glow(cx-R*.54,cy-R*.72,R*.8,'88,139,188',.13);glow(cx+R*.75,cy+R*.42,R*.48,'99,82,140',.10);
 ctx.restore();
 // Keep the unlit edge dim and let isolated highlights catch the moving surface.
 const rim = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
 rim.addColorStop(0, '#84a9c7');rim.addColorStop(.30, '#8dafd0');rim.addColorStop(.60, '#395372');rim.addColorStop(.82, '#786d9b');rim.addColorStop(1, '#8ba8c7');
 ctx.strokeStyle = rim;
 ctx.globalAlpha = .095;
 ctx.lineWidth = 4.5 * s;
 ctx.stroke(shell);
 ctx.globalAlpha = .49;
 ctx.lineWidth = Math.max(.8, s);
 ctx.stroke(shell);
 ctx.globalAlpha = 1;
 for (let j = 0; j < 3; j++) {
  const start = t * (.18 + j * .075) + [.29, 2.33, 4.77][j];
  const end = start + [.47, .73, .35][j];
  const color = j === 1 ? '185,169,222' : '178,215,244';
  const shine = ctx.createLinearGradient(cx + R * Math.cos(start), cy + R * Math.sin(start), cx + R * Math.cos(end), cy + R * Math.sin(end));
  shine.addColorStop(0, `rgba(${color},0)`);
  shine.addColorStop(.46, `rgba(${color},.83)`);
  shine.addColorStop(1, `rgba(${color},0)`);
  ctx.strokeStyle = shine;
  ctx.lineWidth = 1.4 * s;
  ctx.shadowColor = `rgba(${color},.46)`;
  ctx.shadowBlur = 7 * s;
  ctx.stroke(surfacePath(sphere, start, end));
  ctx.shadowBlur = 0;
  const middle = (start + end) * .5, radius = R * sampledSurface(middle);
  glow(cx + radius * Math.cos(middle), cy + radius * Math.sin(middle), R * .23, color, .17);
 }
 // Front wave highlights pass around the volume and carry traveling photons.
 const waveLift = (x, j) => j === 1 ? R * .47 * Math.exp(-(((x - cx) / (R * .8)) ** 2)) : 0;
 for (let j = 0; j < 3; j++) {
  ctx.beginPath();
  ctx.moveTo(0, waveHeight(waveGrid[j][0], .47) + waveLift(0, j));
  for (let i = 1; i <= samples; i++) ctx.lineTo(i * spacing, waveHeight(waveGrid[j][i], .47) + waveLift(i * spacing, j));
  const g=ctx.createLinearGradient(0,0,w,0);g.addColorStop(0,'#247cce00');g.addColorStop(.36,'#5598c268');g.addColorStop(.64,'#99bdd59c');g.addColorStop(1,'#9a8eb888');ctx.strokeStyle=g;ctx.lineWidth=1.1*s;ctx.shadowBlur=7*s;ctx.shadowColor='#55baff';ctx.stroke();ctx.shadowBlur=0;
  const x=((t*.073+j*.22)%1)*w,y=wave(x,j,.47)+waveLift(x,j);glow(x,y,11*s,'109,169,207',.22*fade(x));dot(x,y,.95*s,'#bfd4e5');
 }

 // Orbits have different inclinations, speeds, eccentricities and particle counts.
 // Back-facing segments are occluded by the analysis volume.
 for(let j=0;j<orbits.length;j++){
  const o=orbits[j],angle=o.angle+.03*Math.sin(t*.1+o.phase),rx=R*o.rx,ry=R*o.ry,ox=cx+o.offset*R,oy=cy-R*o.offset*.5;
  const pos=a=>{const X=rx*Math.cos(a),Y=ry*Math.sin(a);return [ox+X*Math.cos(angle)-Y*Math.sin(angle),oy+X*Math.sin(angle)+Y*Math.cos(angle)];};
  const front=(a,x,y)=>Math.sin(a)>0||!spherePoint(x,y);
  for(let k=0;k<100;k++){const a=k/100*TAU,b=(k+1)/100*TAU,[x,y]=pos(a),[X,Y]=pos(b);if(!front(a,x,y))continue;const shine=.5+.5*Math.sin(a+o.phase+t*.14);ctx.strokeStyle=`rgba(139,178,211,${(.055+.23*shine)*(Math.sin(a)>0?1:.57)})`;ctx.lineWidth=j===0?.83:.55;path([[x,y],[X,Y]]);ctx.stroke();}
  for(const p of orbitDust[j]){const a=t*o.speed+p.a,[x,y]=pos(a);if(!front(a,x,y))continue;const pts=[];for(let k=0;k<=10;k++){const b=a-Math.sign(o.speed)*p.tail*(1-k/10),[X,Y]=pos(b);if(front(b,X,Y))pts.push([X,Y]);}if(pts.length>1){path(pts);ctx.strokeStyle=`rgba(140,182,213,${p.b*.3})`;ctx.lineWidth=p.r*s*.6;ctx.stroke();}glow(x,y,(6+p.r*4)*s,j===2?'137,119,177':'112,163,201',p.b*.42);dot(x,y,p.r*s,`rgba(207,224,237,${p.b})`);}
 }
 // Irregularly sampled foreground, fading with depth, without a point grid.
 for(const p of groundDust){const depth=p.d,x=p.u*w,y=h*(.77+depth*.25)+h*.035*Math.sin(p.u*TAU*1.31+t*.32+depth*3)+h*.019*Math.sin(p.u*TAU*3.2-depth*4);const patch=.38+.62*Math.sin(p.u*16+depth*7)**2;dot(x,y,p.r*(.65+depth*.7)*Math.max(.65,s),`rgba(${p.u>.72?'135,128,168':'100,153,190'},${fade(x)*p.a*patch*(1-depth*.7)})`);}
 // Cursor-responsive particles: smooth local repulsion, then elastic return.
 for(const p of stars){let x=((p.x+t*(.005+p.v*.007))%1)*w,y=(p.y*.82+.06)*h+Math.sin(t*.65+p.p)*8*s;const dx=x-mx,dy=y-my,d=Math.hypot(dx,dy),rad=100*s;let fx=0,fy=0;if(active&&d<rad&&d>1){const force=(1-d/rad)*22*s;fx=dx/d*force;fy=dy/d*force;}p.dx+=(fx-p.dx)*.10;p.dy+=(fy-p.dy)*.10;x+=p.dx;y+=p.dy;const alpha=fade(x)*(.13+.34*(.5+.5*Math.sin(t*.9+p.p)));dot(x,y,p.r*s,`rgba(165,222,255,${alpha})`);if(active&&d<rad*.65)glow(x,y,7*s,'110,169,207',.15);}
 if (pulses.length) {
  pulses = pulses.filter(pulse => now < pulse.end + sparkLifetime);
  for (const pulse of pulses) {
   if (now >= pulse.start) drawPulse(pulse, now, cx, R, s, wave, fade);
  }
 }
 if(!motion.matches&&visible&&!document.hidden)raf=requestAnimationFrame(frame);
 }
 function restart(){if(raf)cancelAnimationFrame(raf);raf=0;last=0;if(w&&h)frame(performance.now());}
 function resize(){const r=canvas.getBoundingClientRect();w=r.width;h=r.height;if(!w||!h){sphere=null;return;}dpr=Math.min(devicePixelRatio||1,2,Math.sqrt(1850000/(w*h)));canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);art.classList.add('has-field');restart();}
 new ResizeObserver(resize).observe(canvas);new IntersectionObserver(([e])=>{visible=e.isIntersecting;if(visible)restart();else if(raf){cancelAnimationFrame(raf);raf=0;}},{threshold:.01}).observe(art);
 hero.addEventListener('pointermove', event => {
  if (event.pointerType === 'touch') return;
  const rect = canvas.getBoundingClientRect();
  mx = event.clientX - rect.left;
  my = event.clientY - rect.top;
  active = !motion.matches;
  hero.classList.toggle('engine-hover', Boolean(spherePoint(mx, my)));
 }, { passive: true });
 hero.addEventListener('pointerleave', () => {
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
 motion.addEventListener('change',()=>{active=false;px=py=0;t=0;pulses=[];ripple=null;restart();});document.addEventListener('visibilitychange',()=>{if(document.hidden){if(raf)cancelAnimationFrame(raf);raf=0;}else if(visible)restart();});resize();
 }
}
