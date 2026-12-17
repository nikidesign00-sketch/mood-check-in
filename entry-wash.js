window.createEntryWash = function createEntryWash(veil, motionPreference) {
  const edge = veil.parentElement.querySelector(".entry-wave-edge");
  let progress = 0;
  let opening = false;
  let previousTime;
  let animationFrame;
  let onReveal;
  let onClosed;

  function paint() {
    const eased = 1 - (1 - progress) ** 1.85;
    const front = 1.27 - 1.62 * eased;
    const bend = .36 + .15 * Math.sin(progress * 5.1 - .5);
    const flank = .83 + .075 * Math.sin(progress * 4.4 + .25);
    const shoulder = front - .107 + .061 * Math.sin(progress * 6.4 - .42);
    const trailing = front + .134 - .058 * Math.sin(progress * 5.1 + .7);
    // Broad curves continue past the viewport while their bend shifts sideways.
    edge.setAttribute("d", `M -.54 ${front - .17}
      C -.27 ${front - .23} ${bend - .28} ${shoulder - .10} ${bend} ${shoulder}
      C ${bend + .245} ${shoulder + .088} ${flank - .14} ${trailing + .025} ${flank} ${trailing}
      C ${flank + .17} ${trailing - .03} 1.27 ${front + .074} 1.52 ${front + .104}
      L 1.52 1.58 H -.54 Z`);
    veil.style.setProperty("--veil-front", `${(front * 100).toFixed(3)}%`);
    veil.style.setProperty("--veil-bend", `${(35 + 33 * bend).toFixed(2)}%`);
    veil.style.setProperty("--veil-bloom", .49 * Math.sin(Math.PI * progress) ** 1.1);
    veil.toggleAttribute("data-veil-covered", progress === 1);
  }

  function tick(now) {
    animationFrame = undefined;
    const elapsed = Math.max(0, now - previousTime);
    previousTime = now;
    if (motionPreference.matches) {
      progress = Number(opening);
    } else {
      progress = opening ? Math.min(1, progress + elapsed / 730) : Math.max(0, progress - elapsed / 445);
    }
    paint();

    // Let the coloured crest enter the viewport before revealing the form.
    if (opening && progress >= .57 && onReveal) {
      const reveal = onReveal;
      onReveal = undefined;
      reveal();
    }

    if (progress !== Number(opening)) {
      animationFrame = requestAnimationFrame(tick);
    } else if (!opening) {
      const notify = onClosed;
      onClosed = undefined;
      notify?.();
    }
  }

  function resume() {
    cancelAnimationFrame(animationFrame);
    previousTime = performance.now();
    tick(previousTime);
  }

  motionPreference.addEventListener("change", () => {
    if (animationFrame !== undefined) resume();
  });

  return {
    open(tint, reveal) {
      veil.style.setProperty("--veil-tint", tint);
      opening = true;
      onReveal = reveal;
      onClosed = undefined;
      resume();
    },
    close(done) {
      opening = false;
      onReveal = undefined;
      onClosed = done;
      resume();
    },
    reset() {
      cancelAnimationFrame(animationFrame);
      animationFrame = undefined;
      opening = false;
      progress = 0;
      onReveal = undefined;
      onClosed = undefined;
      paint();
    },
  };
};

// Render just the short exposure of the moving plane. The interactive grid
// stays native and the underlying character continues animating independently.
window.createFactorFlight = function (layer, grid) {
  const film = document.createElement('canvas');
  film.className = 'factor-flight';
  film.setAttribute('aria-hidden', 'true');
  film.hidden = true;
  layer.append(film);
  const plate = document.createElement('canvas');
  const paint = plate.getContext('2d');
  const out = film.getContext('2d');
  const ratio = Math.min(devicePixelRatio || 1, 1.5);

  function artwork(id, x, y, size, weight = 1.5) {
    paint.save();
    paint.translate(x, y);
    paint.scale(size / 24, size / 24);
    paint.strokeStyle = '#fff';
    paint.lineWidth = weight;
    paint.lineJoin = paint.lineCap = 'round';
    for (const shape of document.querySelectorAll('#solar-' + id + ' :is(path,circle)')) {
      if (shape.tagName === 'circle') {
        paint.beginPath();
        paint.arc(+shape.getAttribute('cx'), +shape.getAttribute('cy'), +shape.getAttribute('r'), 0, 2 * Math.PI);
        paint.stroke();
      } else {
        paint.stroke(new Path2D(shape.getAttribute('d')));
      }
    }
    paint.restore();
  }

  function glass(host, rect, fallback) {
    const canvas = host.querySelector('canvas');
    if (canvas && host.hasAttribute('data-lens')) {
      const r = rect(canvas);
      paint.drawImage(canvas, r.x, r.y, r.w, r.h);
    } else {
      const r = rect(host);
      paint.fillStyle = fallback;
      paint.beginPath();
      paint.arc(r.x + r.w/2, r.y + r.h/2, r.w/2, 0, 2 * Math.PI);
      paint.fill();
    }
  }

  function expose() {
    const box = layer.getBoundingClientRect();
    const scale = layer.offsetWidth / box.width;
    const rect = element => {
      const r = element.getBoundingClientRect();
      return { x: (r.left - box.left) * scale, y: (r.top - box.top) * scale,
        w: r.width * scale, h: r.height * scale };
    };
    const width = layer.offsetWidth, height = layer.offsetHeight;
    if (!out || !paint || !width || !height) return false;
    const w = Math.round(width * ratio), h = Math.round(height * ratio);
    if (film.width !== w || film.height !== h) {
      film.width = plate.width = w;
      film.height = plate.height = h;
    }
    paint.setTransform(ratio, 0, 0, ratio, 0, 0);
    paint.clearRect(0, 0, width, height);
    const style = getComputedStyle(grid.querySelector('.factor-choice'));
    paint.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
    paint.letterSpacing = style.letterSpacing;
    paint.textAlign = 'center';
    paint.textBaseline = 'middle';
    for (const item of grid.querySelectorAll('.factor-choice')) {
      const input = item.querySelector('input');
      const badge = item.querySelector('.factor-badge');
      const mark = rect(item.querySelector('.factor-mark'));
      glass(item.querySelector('.factor-lens'), rect, input.checked ? '#ffffff40' : '#ffffff19');
      artwork(input.value, mark.x + 12, mark.y + 12, 24);
      if (input.checked) {
        glass(badge, rect, style.getPropertyValue('--badge-color'));
        const r = rect(badge);
        artwork('selected', r.x + 2.5, r.y + 2.5, 13, 2.45);
      }
      const label = item.lastElementChild, r = rect(label);
      paint.fillStyle = '#fff';
      paint.fillText(label.textContent, r.x + r.w/2, r.y + r.h/2 + .5);
    }
    return true;
  }

  // One geometric series of 27 exposure samples around the optical centre.
  // Three separable passes replace 27 full-size draws. Once composited, the
  // streaks scale with their distance from the centre without a JS frame loop.
  function integrate(source, target, step) {
    const { width: w, height: h } = source;
    target.setTransform(1, 0, 0, 1, 0, 0);
    target.clearRect(0, 0, w, h);
    target.globalCompositeOperation = "lighter";
    target.globalAlpha = 1 / 3;
    for (let i = -1; i <= 1; i++) {
      const z = Math.exp(step * i);
      target.drawImage(source, (1-z)*w/2, (1-z)*h/2, w*z, h*z);
    }
    target.globalAlpha = 1;
    target.globalCompositeOperation = "source-over";
  }

  function play() {
    if (!expose()) return;
    integrate(plate, out, .011);
    integrate(film, paint, .033);
    integrate(plate, out, .099);
    film.hidden = false;
  }
  return { play, stop() { film.hidden = true; } };
};
