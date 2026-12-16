// Facets and particle tracks share a 160 × 120 artboard.
const trident = [
  [[80,109],[75,78],[60,64],[49,57],[43,20],[60,42],[52,39],[56,53],[76,62],[76,36],[70,41],[80,10],[90,41],[84,36],[84,62],[104,53],[108,39],[100,42],[117,20],[111,57],[100,64],[85,78],[80,109]],
  [[80,109],[80,10]], [[43,20],[52,39],[49,57],[80,70],[111,57],[108,39],[117,20]],
  [[56,53],[49,57],[75,78],[80,70],[85,78],[111,57],[104,53]],
  [[70,41],[80,27],[90,41]], [[76,62],[80,70],[84,62]]
];
const kestrel = [
  [[10,19],[59,31],[90,48],[108,40],[128,43],[141,54],[127,52],[104,69],[87,85],[32,104],[68,73],[42,70],[21,53],[56,59],[34,47],[48,49],[26,36],[39,39],[10,19]],
  [[10,19],[62,41],[90,48],[81,63],[104,69],[108,40],[127,52],[128,43]],
  [[39,39],[62,41],[81,63],[32,104],[87,85],[81,63],[127,52]],
  [[48,49],[81,63],[56,59],[68,73],[21,53]], [[68,73],[104,69],[32,104]],
  [[59,31],[62,41],[48,49]], [[110,46],[120,47],[114,50],[110,46]]
];

function emblem(canvas) {
  const bird = canvas.parentElement.dataset.family === 'Kestrel';
  const paths = bird ? kestrel : trident;
  const tint = bird ? '#53f9d3' : '#68c0ff';
  const ctx = canvas.getContext('2d');
  const particles = [];
  for (const path of paths) {
    for (let i=1; i<path.length; i++) {
      const [x,y] = path[i-1], dx = path[i][0]-x, dy = path[i][1]-y;
      const count = Math.ceil(Math.hypot(dx,dy)*1.45);
      for (let n=0; n<count; n++) {
        const f = n/count, phase = particles.length * 2.39996;
        particles.push({x:x+f*dx, y:y+f*dy, phase, scatter:n%5 ? .75 : 5, node:n===0});
      }
    }
  }
  return function render(t) {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    const ratio = Math.min(devicePixelRatio, 2);
    if (!width || !height) return;
    if (canvas.width !== Math.round(width*ratio) || canvas.height !== Math.round(height*ratio)) {
      canvas.width = Math.round(width*ratio);
      canvas.height = Math.round(height*ratio);
    }
    ctx.resetTransform();
    ctx.clearRect(0,0,canvas.width,canvas.height);
    const scale = Math.min(width/160,height/120)*ratio;
    ctx.translate(canvas.width/2,canvas.height/2);
    ctx.scale(scale,scale);
    ctx.translate(-80,-60);
    const active = canvas.parentElement.matches(':hover,:focus-visible');
    const glow = ctx.createRadialGradient(80,58,2,80,58,70);
    glow.addColorStop(0,tint+(active ? '55' : '32'));
    glow.addColorStop(1,tint+'00');
    ctx.fillStyle = glow;
    ctx.fillRect(-10,-15,180,150);
    ctx.lineJoin='round';
    ctx.lineWidth=.65;
    paths.forEach((path,i) => {
      ctx.beginPath();
      for (const [x,y] of path) ctx.lineTo(x,y);
      ctx.fillStyle = tint+(i ? '11' : '21');
      ctx.fill();
      ctx.strokeStyle = tint+(i ? '90' : 'ec');
      ctx.stroke();
    });
    // Light travels up the three tines or from wingtip to beak.
    for (const {x,y,phase,scatter,node} of particles) {
      const wave = (1+Math.cos((bird ? x : 120-y)*.047 - t*1.9))*.5;
      const crest = wave ** 6;
      const spread = scatter * (1-crest*.9) * (.7+.3*Math.cos(phase*4));
      const px=x+Math.sin(phase+t)*spread, py=y+Math.cos(phase*3-t)*spread;
      const r=node ? 1.16 : .32+.38*crest;
      ctx.fillStyle = node || crest>.5 ? '#efffff' : tint;
      ctx.globalAlpha = node ? .96 : .29+.63*wave;
      if (node) {
        ctx.beginPath();
        ctx.arc(x,y,r,0,Math.PI*2);
        ctx.fill();
      } else ctx.fillRect(px-r,py-r,r*2,r*2);
    }
    ctx.fillStyle=tint;
    for (let i=0; i<130; i++) {
      const f=(i*.618+t*(.085+i%5*.015))%1, side=Math.sin(i*8.03)*Math.cos(i*4.17);
      const x=bird ? 170-f*185 : 80+side*(42+f*45);
      const y=bird ? 55+side*(44+f*14)+12*f : 125-f*130;
      ctx.globalAlpha=Math.sin(f*Math.PI)*(.28+.12*(i%4));
      ctx.fillRect(x,y, bird ? (active ? 5 : 2) : .82, bird ? .82 : (active ? 5 : 2));
    }
    ctx.globalAlpha=1;
  };
}

let dispose;
export function drawEmblems(directory) {
  dispose?.();
  const renderers = [...directory.querySelectorAll('canvas')].map(emblem);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let visible=false, frame, last=-Infinity;
  function draw(now) {
    if (now-last >= 1000/30) {
      for (const render of renderers) render(reduced.matches ? 1 : now/1000);
      last=now;
    }
    if (!reduced.matches) frame=requestAnimationFrame(draw);
  }
  function update() {
    cancelAnimationFrame(frame);
    last=-Infinity;
    if (visible && !document.hidden) draw(performance.now());
  }
  const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;update();});
  const size=new ResizeObserver(update);
  observer.observe(directory);
  size.observe(directory);
  document.addEventListener('visibilitychange',update);
  reduced.addEventListener('change',update);
  dispose=()=>{
    cancelAnimationFrame(frame);
    observer.disconnect();
    size.disconnect();
    document.removeEventListener('visibilitychange',update);
    reduced.removeEventListener('change',update);
  };
}
