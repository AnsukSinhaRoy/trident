// Procedural conceptual illustration. No market feed, network access or trade logic.
const canvas = document.querySelector('#observatory-field');
if (canvas) {
 const ctx=canvas.getContext('2d', {alpha:true});
 if(ctx){
 const art=canvas.parentElement,hero=art.closest('.hero'),motion=matchMedia('(prefers-reduced-motion: reduce)'),TAU=Math.PI*2;
 let w=0,h=0,dpr=1,raf=0,visible=true,t=0,last=0, mx=-1e4,my=-1e4,px=0,py=0,active=false;
 let pulseUntil=0; hero.addEventListener("trident:signal",()=>{if(!motion.matches){pulseUntil=performance.now()+1800;restart();}});
 let seed=82417; const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const stars=Array.from({length:210},()=>({x:rand(),y:rand(),r:.4+rand()*1.25,p:rand()*TAU,v:rand(),dx:0,dy:0}));
 // Seeded, irregular samples: no per-frame randomness or flickering.
 const globe=Array.from({length:4200},(_,i)=>{const y=Math.max(-.999,Math.min(.999,1-2*(i+.5)/4200+(rand()-.5)*.023)),a=i*2.3999632297+(rand()-.5)*.16,r=Math.sqrt(1-y*y);return [r*Math.cos(a),y,r*Math.sin(a),rand(),rand()];});
 const ribbons=[{phase:.7,base:-.11,amp:.125,freq:1.37,width:.165,drift:.29,twist:1.2},{phase:2.4,base:.012,amp:.084,freq:2.04,width:.095,drift:-.19,twist:2.8},{phase:4.9,base:.15,amp:.12,freq:1.08,width:.12,drift:.23,twist:4.5}];
 const waveDust=ribbons.map((_,j)=>Array.from({length:440},()=>{const cluster=rand(),u=cluster<.45?(.2+rand()*.39):cluster<.78?(.57+rand()*.4):rand();return {u,v:rand(),speed:.009+rand()*.026,size:.25+rand()**2*1.05,alpha:.08+rand()**2*.48,phase:rand()*TAU};}));
 const groundDust=Array.from({length:1150},()=>({u:rand(),d:rand()**1.3,r:.25+rand()**2*.65,p:rand()*TAU,a:.07+rand()*.19}));
 const orbits=[{rx:1.53,ry:.38,angle:-.57,phase:.4,speed:.36,count:3,offset:.035},{rx:1.19,ry:.74,angle:.67,phase:2.2,speed:-.23,count:2,offset:-.02},{rx:1.67,ry:.25,angle:.14,phase:4.1,speed:.18,count:4,offset:.07},{rx:1.28,ry:.52,angle:-1.04,phase:1.2,speed:-.28,count:2,offset:-.03}];
 const orbitDust=orbits.map(o=>Array.from({length:o.count},()=>({a:rand()*TAU,r:.65+rand()*1.1,b:.35+rand()*.5,tail:.05+rand()*.15})));
 const candles=[];let val=0;for(let i=0;i<190;i++){const o=val;val+= (rand()-.48)*.13;val=Math.max(-.52,Math.min(.52,val));candles.push({o,c:val,hi:Math.max(o,val)+.025+rand()*.06,lo:Math.min(o,val)-.025-rand()*.06});}
 function path(points){ctx.beginPath();for(let i=0;i<points.length;i++){const [x,y]=points[i];i?ctx.lineTo(x,y):ctx.moveTo(x,y);}}
 function glow(x,y,r,color,alpha=1){const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,`rgba(${color},${alpha})`);g.addColorStop(.18,`rgba(${color},${alpha*.45})`);g.addColorStop(1,`rgba(${color},0)`);ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);}
 function dot(x,y,r,c){ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();}
 function ellipse(cx,cy,rx,ry,angle,a,b){ctx.beginPath();ctx.ellipse(cx,cy,rx,ry,angle,a,b);}
 function frame(now){raf=0;const dt=last?Math.max(0,Math.min((now-last)/1000,.045)):0;last=now;if(!motion.matches)t+=dt*.68;const mobile=matchMedia('(max-width:900px)').matches,s=mobile?Math.max(.60,Math.min(w/700,h/400)):Math.min(w/940,h/520),cx=w*(mobile?.50:.61)+px*4,cy=h*(mobile?.43:.49)+py*3,R=Math.min(w*(mobile?.225:.187),h*(mobile?.34:.29));ctx.clearRect(0,0,w,h);
 px+=(active?((mx/w)-.5)-px:-px)*.045;py+=(active?((my/h)-.5)-py:-py)*.045;
 // Soft atmospheric illumination and a layered particle sea.
 glow(cx,cy,R*2.5,'20,44,73',.09);glow(w*.93,h*.72,h*.5,'42,36,62',.055);
 const fade=x=>Math.min(1,Math.max(0,x/w*4.2))*Math.min(1,(w-x)/w*15+.2);
 function wave(x,j,k){
  const q=ribbons[j],u=x/w,ph=t*q.drift+q.phase,local=(x-cx)/R;
  const pinch=1-.46*Math.exp(-((local+.21)**2)*1.1),spread=.32+.74*Math.exp(-((u-(.42+j*.17))**2)/.12);
  const crest=Math.sin(u*TAU*q.freq+ph)*q.amp + .041*Math.sin(u*TAU*(2.45+j*.44)-ph*.72+q.twist)+.013*Math.sin(u*TAU*5.1+ph*.4+j);
  const fold=(k-.5)*q.width*spread*(.7+.3*Math.sin(u*9+q.twist+t*.13))+.023*Math.sin(k*4+u*11+q.twist+t*.24);
  return cy+h*(q.base+pinch*crest+fold)+R*.10*Math.exp(-((local-.3)**2))*Math.sin(k*5+q.phase);
 }
 // Three independent, nonparallel signal ribbons. Irregular density and local folds.
 for(let j=0;j<ribbons.length;j++){
  for(let k=0;k<9;k++){const pts=[];for(let i=0;i<=80;i++){const x=w*i/80;pts.push([x,wave(x,j,k/9)]);}for(let i=80;i>=0;i--){const x=w*i/80;pts.push([x,wave(x,j,(k+1)/9)]);}path(pts);ctx.closePath();const g=ctx.createLinearGradient(0,0,w,0),a=.008+.021*Math.sin(k/9*Math.PI);g.addColorStop(0,'#216dd000');g.addColorStop(.35,`rgba(49,103,155,${a})`);g.addColorStop(.68,`rgba(68,123,177,${a*1.45})`);g.addColorStop(1,`rgba(105,91,157,${a*1.3})`);ctx.fillStyle=g;ctx.fill();}
  for(let k=0;k<19;k++){const f=(k/18)**(j===1?1.65:.82),pts=[];for(let i=0;i<=100;i++){const x=w*i/100;pts.push([x,wave(x,j,f)]);}path(pts);const g=ctx.createLinearGradient(0,0,w,0),a=(.08+.13*Math.sin(f*Math.PI))*(.65+.35*Math.sin(k*2.7+j)**2);g.addColorStop(0,'#2e82cf00');g.addColorStop(.3,`rgba(77,143,194,${a*.75})`);g.addColorStop(.61,`rgba(106,168,211,${a*1.1})`);g.addColorStop(1,`rgba(141,125,188,${a*.9})`);ctx.strokeStyle=g;ctx.lineWidth=.45+(k%5===0?.25:0);ctx.stroke();}
  for(const p of waveDust[j]){const x=((p.u+t*p.speed)%1)*w,y=wave(x,j,p.v)+Math.sin(t*.5+p.phase)*2.5*s;if((x-cx)**2+(y-cy)**2<R*R*.96)continue;dot(x,y,p.size*s,`rgba(${j===2?'171,158,211':'137,199,239'},${fade(x)*p.alpha*1.52*(.72+.28*Math.sin(t*.7+p.phase)**2)})`);}
 }
 // Moving illustrative candles. The y values are bounded and include rising and falling bars.
 const step=Math.max(8,13*s),shift=t*24*s,offset=shift%step,idx=Math.floor(shift/step),count=Math.ceil(w/step)+2;
 for(let i=0;i<count;i++){const x=i*step-offset, c=candles[((i+idx)%candles.length+candles.length)%candles.length],u=x/w;const base=cy+h*.025+Math.sin(u*TAU*1.55+t*.12)*h*.09,scale=h*.36;const y=v=>base-v*scale;const a=fade(x)*.60,up=c.c>=c.o;ctx.strokeStyle=up?`rgba(106,219,255,${a})`:`rgba(169,143,253,${a})`;ctx.fillStyle=up?`rgba(106,219,255,${a*.75})`:`rgba(146,125,243,${a*.62})`;ctx.lineWidth=.85;ctx.beginPath();ctx.moveTo(x,y(c.hi));ctx.lineTo(x,y(c.lo));ctx.stroke();ctx.fillRect(x-step*.28,Math.min(y(c.o),y(c.c)),step*.56,Math.max(3,Math.abs(y(c.o)-y(c.c))));}
 // A shallow, perspective-projected surface. Interfering expanding wavefronts,
 // directional reflections and irregular crest spacing suggest physical ripples.
 const floorY=cy+R*1.17;
 glow(cx-R*.09,floorY,R*1.55,'47,82,115',.13);
 for(let j=0;j<2;j++){
  const ox=cx+R*(j?.48:-.08),oy=floorY+R*(j?.10:0),speed=j?.085:.105;
  for(let i=0;i<(j?5:9);i++){
   const f=((i/(j?5:9)+t*speed+(j?.27:0))%1),radius=R*(.12+f*(j?1.35:2.02)),strength=(1-f)**1.5*(j?.48:1)*Math.min(1,f*9);
   for(let band=0;band<3;band++){
    const pts=[];for(let k=0;k<=112;k++){const a=k/112*TAU,pert=1+.035*Math.sin(a*3+t*.45+i*.6)+.021*Math.sin(a*7-t*.32+i)+.018*Math.sin(a*2+j*2);const r=radius*pert+band*R*.017;const z=Math.sin(a)*r;const perspective=1+z/(R*6);pts.push([ox+Math.cos(a)*r*perspective,oy+z*.19*perspective+Math.sin(a*4+t*.48)*R*.004*f]);}path(pts);
    const g=ctx.createLinearGradient(ox-radius,oy-radius*.22,ox+radius,oy+radius*.22);g.addColorStop(0,`rgba(34,57,81,${strength*.025})`);g.addColorStop(.31,`rgba(93,141,184,${strength*(band===1?.30:.075)})`);g.addColorStop(.51,`rgba(150,178,204,${strength*(band===1?.43:.10)})`);g.addColorStop(.77,`rgba(105,120,160,${strength*(band===1?.17:.045)})`);g.addColorStop(1,'rgba(35,49,74,0)');ctx.strokeStyle=g;ctx.lineWidth=(band===1?1.15:2.5)*Math.max(.6,s);ctx.stroke();
   }
  }
 }
 // Short, soft specular streaks reflected beneath the engine, not a rigid platform.
 const reflection=ctx.createLinearGradient(0,floorY-R*.08,0,floorY+R*.32);reflection.addColorStop(0,'rgba(139,178,208,0)');reflection.addColorStop(.28,'rgba(115,160,196,.17)');reflection.addColorStop(1,'rgba(76,107,149,0)');ctx.fillStyle=reflection;
 for(let i=0;i<19;i++){const f=i/19,xx=cx+R*(.07*Math.sin(i*2.1+t*.55)-.03),ww=R*(.05+.28*f)*(.5+.5*Math.sin(i*1.6+t*.4)**2);ctx.fillRect(xx-ww/2,floorY-R*.07+f*R*.38,ww,Math.max(.6,s*.7));}
 ctx.save();ctx.beginPath();ctx.arc(cx,cy,R,0,TAU);ctx.clip();const core=ctx.createRadialGradient(cx-R*.20,cy-R*.28,R*.05,cx,cy,R);core.addColorStop(0,'rgba(5,11,20,.96)');core.addColorStop(.59,'rgba(7,19,32,.91)');core.addColorStop(.85,'rgba(16,38,65,.82)');core.addColorStop(.96,'rgba(48,87,126,.65)');core.addColorStop(1,'rgba(91,130,168,.72)');ctx.fillStyle=core;ctx.fillRect(cx-R,cy-R,R*2,R*2);
 const a=t*.21+px*.15,ca=Math.cos(a),sa=Math.sin(a),tilt=.27+py*.18,ct=Math.cos(tilt),st=Math.sin(tilt);
 for(const [x,y,z,noise,size] of globe){const xx=x*ca-z*sa,zz=x*sa+z*ca,yy=y*ct-zz*st,depth=y*st+zz*ct;if(depth<-.12)continue;const X=cx+xx*R,Y=cy+yy*R;const edge=Math.pow(1-Math.max(0,depth),1.65),band=.5+.5*Math.sin(xx*11+yy*7+t*.35+Math.sin(yy*9)*1.8),patch=.5+.5*Math.sin(xx*17-yy*12+zz*5);const alpha=(.12+edge*.65)*(.30+.70*band)*(.53+.47*patch)*(.5+noise*.9);if(noise<.13&&band<.45)continue;dot(X,Y,(.43+size**2*.86)*Math.max(.65,s),`rgba(167,210,239,${alpha})`);}
 // Internal filaments curve in several directions, with distinct depths and focus.
 for(let j=0;j<3;j++)for(let k=0;k<8;k++){const pts=[];for(let i=0;i<=76;i++){let q=i/76*2-1;pts.push([cx+q*R,cy+R*(.27+j*.21+.14*Math.sin(q*(4+j*1.1)-t*(.24+j*.11)+j*1.8+k*.10)+(k-4)*.019+.05*Math.sin(q*11+j))]);}path(pts);ctx.strokeStyle=`rgba(${j===2?'145,132,186':'104,162,204'},${.068+k*.008})`;ctx.lineWidth=.6;ctx.stroke();}
 // Uneven internal illumination around the glass limb.
 glow(cx-R*.54,cy-R*.72,R*.8,'88,139,188',.13);glow(cx+R*.75,cy+R*.42,R*.48,'99,82,140',.10);
 ctx.restore();
 // Luminous rim: a continuous gradient, plus moving specular arcs.
 if(now<pulseUntil){const u=1-(pulseUntil-now)/1800;ctx.beginPath();ctx.arc(cx,cy,R*(1+u*.6),0,TAU);ctx.strokeStyle=`rgba(167,213,244,${.42*(1-u)})`;ctx.lineWidth=1.2*s;ctx.stroke();}
 const rim=ctx.createLinearGradient(cx-R,cy-R,cx+R,cy+R);rim.addColorStop(0,'#88b8d5');rim.addColorStop(.30,'#c1d9ec');rim.addColorStop(.60,'#5577a3');rim.addColorStop(.82,'#a69bc9');rim.addColorStop(1,'#93bce0');
 for(const [width,alpha] of [[19,.035],[9,.075],[3,.25],[1.25,.94]]){ctx.beginPath();ctx.arc(cx,cy,R,0,TAU);ctx.strokeStyle=rim;ctx.globalAlpha=alpha;ctx.lineWidth=width*s;ctx.stroke();}ctx.globalAlpha=1;
 for(let j=0;j<3;j++){const a=t*(.21+j*.09)+[.25,2.48,4.81][j];ctx.beginPath();ctx.arc(cx,cy,R,a,a+[.29,.66,.16][j]);ctx.strokeStyle=j===1?'#c5b4e3':'#d0e9fc';ctx.lineWidth=1.4*s;ctx.shadowBlur=8*s;ctx.shadowColor=ctx.strokeStyle;ctx.stroke();ctx.shadowBlur=0;glow(cx+R*Math.cos(a+.18),cy+R*Math.sin(a+.18),R*.25,j===1?'126,107,171':'104,163,204',.34);}
 // Front wave highlights pass around the volume and carry traveling photons.
 for(let j=0;j<3;j++){const pts=[];for(let i=0;i<=130;i++){const x=w*i/130;let y=wave(x,j,.47);if(j===1)y+=R*.47*Math.exp(-Math.pow((x-cx)/(R*.8),2));pts.push([x,y]);}path(pts);const g=ctx.createLinearGradient(0,0,w,0);g.addColorStop(0,'#247cce00');g.addColorStop(.36,'#5598c268');g.addColorStop(.64,'#99bdd59c');g.addColorStop(1,'#9a8eb888');ctx.strokeStyle=g;ctx.lineWidth=1.1*s;ctx.shadowBlur=7*s;ctx.shadowColor='#55baff';ctx.stroke();ctx.shadowBlur=0;for(let k=0;k<3;k++){const x=((t*.073+j*.22+k*.37)%1)*w,y=wave(x,j,.47)+(j===1?R*.47*Math.exp(-Math.pow((x-cx)/(R*.8),2)):0);glow(x,y,14*s,'109,169,207',.33*fade(x));dot(x,y,1.15*s,'#bfd4e5');}}
 // Orbits have different inclinations, speeds, eccentricities and particle counts.
 // Back-facing segments are occluded by the analysis volume.
 for(let j=0;j<orbits.length;j++){
  const o=orbits[j],angle=o.angle+.03*Math.sin(t*.1+o.phase),rx=R*o.rx,ry=R*o.ry,ox=cx+o.offset*R,oy=cy-R*o.offset*.5;
  const pos=a=>{const X=rx*Math.cos(a),Y=ry*Math.sin(a);return [ox+X*Math.cos(angle)-Y*Math.sin(angle),oy+X*Math.sin(angle)+Y*Math.cos(angle)];};
  const front=(a,x,y)=>Math.sin(a)>0||Math.hypot(x-cx,y-cy)>R*.99;
  for(let k=0;k<100;k++){const a=k/100*TAU,b=(k+1)/100*TAU,[x,y]=pos(a),[X,Y]=pos(b);if(!front(a,x,y))continue;const shine=.5+.5*Math.sin(a+o.phase+t*.14);ctx.strokeStyle=`rgba(139,178,211,${(.055+.23*shine)*(Math.sin(a)>0?1:.57)})`;ctx.lineWidth=j===0?.83:.55;path([[x,y],[X,Y]]);ctx.stroke();}
  for(const p of orbitDust[j]){const a=t*o.speed+p.a,[x,y]=pos(a);if(!front(a,x,y))continue;const pts=[];for(let k=0;k<=10;k++){const b=a-Math.sign(o.speed)*p.tail*(1-k/10),[X,Y]=pos(b);if(front(b,X,Y))pts.push([X,Y]);}if(pts.length>1){path(pts);ctx.strokeStyle=`rgba(140,182,213,${p.b*.3})`;ctx.lineWidth=p.r*s*.6;ctx.stroke();}glow(x,y,(6+p.r*4)*s,j===2?'137,119,177':'112,163,201',p.b*.42);dot(x,y,p.r*s,`rgba(207,224,237,${p.b})`);}
 }
 // Irregularly sampled foreground, fading with depth, without a point grid.
 for(const p of groundDust){const depth=p.d,x=p.u*w,y=h*(.77+depth*.25)+h*.035*Math.sin(p.u*TAU*1.31+t*.32+depth*3)+h*.019*Math.sin(p.u*TAU*3.2-depth*4);const patch=.38+.62*Math.sin(p.u*16+depth*7)**2;dot(x,y,p.r*(.65+depth*.7)*Math.max(.65,s),`rgba(${p.u>.72?'135,128,168':'100,153,190'},${fade(x)*p.a*patch*(1-depth*.7)})`);}
 // Cursor-responsive particles: smooth local repulsion, then elastic return.
 for(const p of stars){let x=((p.x+t*(.005+p.v*.007))%1)*w,y=(p.y*.82+.06)*h+Math.sin(t*.65+p.p)*8*s;const dx=x-mx,dy=y-my,d=Math.hypot(dx,dy),rad=100*s;let fx=0,fy=0;if(active&&d<rad&&d>1){const force=(1-d/rad)*22*s;fx=dx/d*force;fy=dy/d*force;}p.dx+=(fx-p.dx)*.10;p.dy+=(fy-p.dy)*.10;x+=p.dx;y+=p.dy;const alpha=fade(x)*(.13+.34*(.5+.5*Math.sin(t*.9+p.p)));dot(x,y,p.r*s,`rgba(165,222,255,${alpha})`);if(active&&d<rad*.65)glow(x,y,7*s,'110,169,207',.15);}
 if(!motion.matches&&visible&&!document.hidden)raf=requestAnimationFrame(frame);
 }
 function restart(){if(raf)cancelAnimationFrame(raf);raf=0;last=0;if(w&&h)frame(performance.now());}
 function resize(){const r=canvas.getBoundingClientRect();w=r.width;h=r.height;if(!w||!h)return;dpr=Math.min(devicePixelRatio||1,2.25,Math.sqrt(2400000/(w*h)));canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);art.classList.add('has-field');restart();}
 new ResizeObserver(resize).observe(canvas);new IntersectionObserver(([e])=>{visible=e.isIntersecting;if(visible)restart();else if(raf){cancelAnimationFrame(raf);raf=0;}},{threshold:.01}).observe(art);
 hero.addEventListener('pointermove',e=>{if(motion.matches||e.pointerType==='touch')return;const r=canvas.getBoundingClientRect();mx=e.clientX-r.left;my=e.clientY-r.top;active=true;},{passive:true});hero.addEventListener('pointerleave',()=>{active=false;});
 motion.addEventListener('change',()=>{active=false;px=py=0;t=0;restart();});document.addEventListener('visibilitychange',()=>{if(document.hidden){if(raf)cancelAnimationFrame(raf);raf=0;}else if(visible)restart();});resize();
 }
}
