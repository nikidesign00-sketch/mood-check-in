// A single sheet of studio-lit Blender poses keeps the flight identical on the live mesh and the poster.
(() => {
  const canvas = document.querySelector('.good-burst');
  const art = canvas.parentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const ctx = canvas.getContext('2d');
  const sheet = new Image();
  const tile = 144, columns = 10, frames = 60;
  const width = 390, height = 346, originX = 195, originY = 173;
  const opening = [
    // Start just behind a lobe, then travel continuously out into the clear space around Good.
    { from:[35,-32], to:[143,-112], lift:21, size:59, delay:0,   duration:1030 }, // raspberry heart
    { from:[-23,-51],to:[-101,-133],lift:15, size:50, delay:46,  duration:1040 }, // golden Good star
    { from:[-51,-4], to:[-158,35],  lift:25, size:40, delay:16,  duration:890 },  // turquoise ring
    { from:[54,12],  to:[147,81],   lift:20, size:38, delay:84,  duration:920 },  // lilac glint
  ].map((piece, shape) => ({...piece, shape}));
  const range = (low, high) => low + Math.random()*(high-low);
  // Alternating sectors keep successive impulses apart, even when every tap lands in the same spot.
  const bearings = [-43, 149, -112, 22, -156, -66, 166, -14];
  let sector = Math.floor(Math.random()*bearings.length), nextShape = 0;
  let lastTapEmission = -Infinity, pendingTap = null, flights = [];
  function tapPiece(bearing, side, at) {
    const angle = (bearing + range(-10,10) + side*8)*Math.PI/180;
    const x = Math.cos(angle), y = Math.sin(angle);
    const shape = nextShape++ % opening.length;
    const poseA = range(0,.27), poseB = range(.72,1);
    const forwards = Math.random()<.5;
    return {shape, from:[x*range(55,74),y*range(50,65)],
      to:[x*range(151,173),y*(y<0?range(127,140):range(120,134))],
      lift:range(7,y>.55?17:31), bend:range(-16,16), drag:range(1.55,2.38),
      size:opening[shape].size*range(.86,1.08), delay:at, duration:range(755,1050),
      poseA:forwards?poseA:poseB, poseB:forwards?poseB:poseA,
      roll:range(-.28,.28), spin:range(-.54,.54)};
  }
  const clamp = t => Math.max(0, Math.min(1,t));
  const smooth = t => { const x=clamp(t); return x*x*(3-2*x); };
  let phase = 'idle', elapsed = 0, start = 0, raf = 0;
  let offset = 0, distance = 0, introTimer, introObserver, introPending = true;
  let lastPreviewStamp = 0, previewTarget = 0, nextPaint = 0;

  function place() {
    const scale = 1 - .16*smooth(distance);
    canvas.style.transform = `translate3d(${offset}px,${5*distance}px,0) scale(${scale})`;
  }
  function draw() {
    if (!ctx || !sheet.naturalWidth) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(width*dpr) || canvas.height !== Math.round(height*dpr)) {
      canvas.width = Math.round(width*dpr); canvas.height = Math.round(height*dpr);
    }
    ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
    ctx.clearRect(0,0,width,height);
    for (const p of flights) {
      const t = (elapsed - p.delay)/p.duration;
      if (t <= 0 || t >= 1) continue;
      const travel = 1-(1-t)**(p.drag ?? 2.12);
      const arc = 4*travel*(1-travel);
      const x = originX+p.from[0]+(p.to[0]-p.from[0])*travel + (p.bend ?? 0)*arc;
      const y = originY+p.from[1]+(p.to[1]-p.from[1])*travel - p.lift*arc;
      const size = p.size*(.65+.35*smooth(t/.19))*(1-.32*smooth((t-.65)/.35));
      const turn = 1-(1-t)**1.35;
      const pose = (p.poseA ?? 0)*(1-turn) + (p.poseB ?? 1)*turn;
      const frame = Math.round((frames-1)*pose);
      const row = p.shape*(frames/columns)+Math.floor(frame/columns);
      const tail = p.retireAt == null ? 1 : 1-smooth((elapsed-p.retireAt)/165);
      ctx.save();
      ctx.globalAlpha = tail*smooth(t/.12)*(1-smooth((t-.65)/.35));
      ctx.translate(x,y);
      ctx.rotate((p.roll ?? 0) + (p.spin ?? 0)*turn);
      ctx.drawImage(sheet,(frame%columns)*tile,row*tile,tile,tile,-size/2,-size/2,size,size);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    canvas.hidden = false;
  }
  function clear() {
    cancelAnimationFrame(raf); raf=0; phase='idle'; elapsed=previewTarget=nextPaint=0;
    flights=[]; pendingTap=null; lastTapEmission=-Infinity;
    canvas.hidden = true;
  }
  function stopIntro() {
    introPending=false; clearTimeout(introTimer); introObserver?.disconnect();
  }
  function stop() { stopIntro(); clear(); }
  function frame(now) {
    raf=0;
    if (now+1 < nextPaint) { schedule(); return; }
    const interval = 1000/60;
    if (now-nextPaint > interval) nextPaint=now;
    nextPaint+=interval;
    if (phase === 'flight') {
      elapsed = now-start;
      flights = flights.filter(p => elapsed<p.delay+p.duration && (p.retireAt==null || elapsed<p.retireAt+165));
      if (pendingTap!==null && now-lastTapEmission>=95) addTap(pendingTap,now);
      if (!flights.length) { clear(); return; }
    } else if (phase==='preview') {
      // Ease into a held launch pose; releasing continues the same clock from this sample.
      elapsed += (previewTarget-elapsed)*(1-Math.exp(-Math.max(0,now-lastPreviewStamp)/65));
      lastPreviewStamp=now;
    } else return;
    draw();
    if (phase==='flight' || Math.abs(previewTarget-elapsed)>.4) raf=requestAnimationFrame(frame);
  }
  function schedule() { if (!raf) raf=requestAnimationFrame(frame); }
  function launch() {
    if (document.hidden || reduced.matches || !ctx || phase==='flight') return;
    if (!flights.length) flights=opening.map(p => ({...p}));
    start = performance.now()-(phase==='preview' ? elapsed : 0);
    phase='flight';place();schedule();
  }
  function preview(amount) {
    stopIntro();
    if (reduced.matches || document.hidden || !ctx || phase==='flight') return;
    if (amount<=0) { if (phase==='preview') clear(); return; }
    if (phase!=='preview' || !raf) lastPreviewStamp=performance.now();
    if (!flights.length) flights=opening.map(p => ({...p}));
    phase='preview'; previewTarget=285*smooth(amount);place();schedule();
  }
  function addTap(side, now) {
    const at = now-start;
    // The first impulse is a fan. Once in motion, each following tap emits one more charm.
    const first = !flights.length;
    if (first) {
      const firstBearing = bearings[sector++ % bearings.length];
      const flip = side < -.22 ? -1 : side > .22 ? 1 : (Math.random()<.5 ? -1 : 1);
      for (const [i,spread] of [0,93,185,268].entries()) {
        flights.push(tapPiece((firstBearing+spread)*flip,side,at+i*range(9,24)));
      }
      // Rotate the colour-to-direction assignment on the next isolated tap.
      nextShape++;
    } else {
      const live = flights.filter(p => p.retireAt==null);
      if (live.length>=7) live[0].retireAt=at;
      flights.push(tapPiece(bearings[sector++ % bearings.length],side,at));
    }
    pendingTap=null;lastTapEmission=now;
  }
  function tap(id, side=0) {
    stopIntro();
    if (id!=='good' || reduced.matches || document.hidden || !ctx) return;
    const now=performance.now();
    if (phase==='idle') { start=now;phase='flight';place(); }
    if (now-lastTapEmission<95) pendingTap=side;
    else addTap(side,now);
    schedule();
  }
  window.moodEmotions = {
    track(value,offsets) {
      offset=offsets[3]; distance=Math.min(1,Math.abs(3-value));
      if (phase!=='idle') place();
    },
    gesture(from, value) {
      if (from===2) preview((value-2-.18)/.57);
      else if (from===3 && value<2.88) stop();
      else stopIntro();
    },
    select(id,changed) {
      if (id!=='good') stop();
      else if (changed) { stopIntro(); launch(); }
    },
    tap,
    stop,
  };
  function introduce() {
    if (!introPending || !sheet.naturalWidth || !(art.dataset.liveMood==='good' || art.dataset.liveMoodFallback)) return;
    introObserver?.disconnect();clearTimeout(introTimer);
    introTimer=setTimeout(() => { if (introPending) { stopIntro(); launch(); } },290);
  }
  introObserver = new MutationObserver(introduce);
  introObserver.observe(art,{attributes:true,attributeFilter:['data-live-mood','data-live-mood-fallback']});
  sheet.onload = () => { if (phase!=='idle') draw(); introduce(); };
  sheet.src = 'assets/mood/good-charms.webp';
  art.closest('button').addEventListener('pointerdown',stopIntro);
  document.addEventListener('visibilitychange',() => { if (document.hidden) stop(); });
  reduced.addEventListener('change',stop);
})();
