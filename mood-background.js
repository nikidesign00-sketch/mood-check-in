(() => {
  const canvas = document.querySelector('.mood-fluid');
  const atmosphere = canvas.parentElement;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const context = canvas.getContext('2d', { alpha: false });
  const palettes = {
    good: [65, 123, 30],
    normal: [111, 121, 34],
    'not-great': [133, 87, 30],
    bad: [101, 57, 123],
  };
  const tintFor = id => palettes[id].join(' ');
  const ink = 6;
  const waveDuration = 1800;
  const frameInterval = 1000 / 60;
  let palette = 'good';
  let wave;

  function applyPalette(id) {
    atmosphere.dataset.palette = id;
    document.documentElement.dataset.moodPalette = id;
  }

  if (!context) {
    window.moodBackground = { setPalette: applyPalette, tintFor };
    return;
  }

  const { width, height } = canvas;
  const frame = context.createImageData(width, height);
  const colors = new Float32Array(width * height * 3);
  const waveOrigin = new Float32Array(colors.length);
  const warp = new Float32Array(width);
  const horizontal = Float32Array.from({ length: width }, (_, column) => column / (width - 1));
  for (let i = 3; i < frame.data.length; i += 4) frame.data[i] = 255;
  const clamp = value => Math.max(0, Math.min(1, value));
  const square = value => value * value;
  const softEdge = value => value * value * (3 - 2 * value);
  // The field only uses exp(-x) for nonnegative distances.
  const expTable = Float32Array.from({ length: 4097 }, (_, i) => Math.exp(-i / 256));
  function attenuate(x) {
    const at = Math.min(4095, x * 256), index = at | 0;
    return expTable[index] + (expTable[index + 1] - expTable[index]) * (at - index);
  }
  let time = 0;
  let request = 0;
  let nextPaint = 0;
  let latestTick = 0;

  const advance = progress => Math.pow(clamp(progress), .54);

  function render(now) {
    const phase = time * .33;
    const [red, green, blue] = palettes[palette];
    if (wave && now - wave.start >= wave.duration) wave = undefined;
    let head = 0;
    const retract = wave?.retractFrom;
    if (wave) {
      const progress = advance((now - wave.start) / wave.duration);
      head = retract === undefined ? -.105 + 1.54 * progress : retract - (retract + .51) * progress;
      wave.head = head;
    }
    for (let column = 0; column < width; column++) {
      const x = horizontal[column];
      warp[column] = .17 * Math.sin(x * 6.4 + phase) + .087 * Math.sin(x * 12.2 - phase * .84);
    }

    let pixel = 0;
    let color = 0;
    for (let row = 0; row < height; row++) {
      const y = row / (width - 1);
      // Each current has its own moving path and width. Warping the cross-section lets the edges fold into one another.
      const upperX = .65 - .28 * y + .19 * Math.sin(4.8 * y - .96 - phase) + .08 * Math.sin(8.6 * y + .32 + .75 * phase);
      const lowerX = .72 + .24 * Math.sin(4.2 * y + .65 - phase * .83);
      const middleX = .29 + .27 * Math.sin(4.1 * y + .8 + phase * 1.14);
      const upperWidth = 1 / (.25 + .09 * Math.sin(3.9 * y + .35 + phase * .98));
      const lowerWidth = 1 / (.32 + .105 * Math.sin(3.4 * y + phase * .9));
      const middleWidth = 1 / (.26 + .095 * Math.sin(4.8 * y - phase * .78));
      const upperY = (y - .29 - .16 * Math.sin(phase * .76)) / .60;
      const lowerY = (y - 1.81 - .17 * Math.sin(phase * .92)) / .62;
      const middleY = (y - 1.13 + .19 * Math.sin(phase * .84)) / .56;
      const darkX = .64 + .24 * Math.sin(3.6 * y + 1.35 + phase * 1.08);
      const darkY = (y - 1.08 - .27 * Math.sin(phase * .81)) / .47;
      const darkWidth = 1 / (.20 + .075 * Math.sin(4.2 * y + phase));
      const pocketX = .22 + .23 * Math.sin(5.2 * y - 1.2 - phase * .73);
      const pocketY = (y - 1.86 + .18 * Math.sin(phase * .92)) / .35;
      const bend = .11 * Math.sin(y * 4.7 - .96) + .027 * Math.sin(y * 9.5);

      for (let column = 0; column < width; column++, pixel += 4, color += 3) {
        const x = horizontal[column];
        const curl = warp[column];
        const upper = .71 * attenuate(square((x - upperX) * upperWidth) + square(upperY + curl * 1.8));
        const lower = .60 * attenuate(square((x - lowerX) * lowerWidth) + square(lowerY - curl * 1.5));
        const middle = .45 * attenuate(square((x - middleX) * middleWidth) + square(middleY + curl));
        const shadow = .45 * attenuate(square((x - darkX) * darkWidth) + square(darkY - curl));
        const pocket = .33 * attenuate(square((x - pocketX) * 5.2) + square(pocketY + curl));
        const light = (upper + lower + middle) * Math.max(.18, 1 - shadow * 1.8 - pocket * 1.7);
        const tone = .026 + .86 * clamp(1 - attenuate(light * 1.55));

        let mix = 1;
        if (wave) {
          const across = (wave.direction > 0 ? x : 1 - x) + bend;
          mix = softEdge(clamp(retract === undefined ? (head - across) / .32 : (across - head) / .32));
        }
        colors[color] = waveOrigin[color] * (1 - mix) + red * mix;
        colors[color + 1] = waveOrigin[color + 1] * (1 - mix) + green * mix;
        colors[color + 2] = waveOrigin[color + 2] * (1 - mix) + blue * mix;
        // A little ordered variation keeps the darkest gradient from stepping between shades.
        const dither = ((column * 13 + row * 7) % 17) / 17 - .5;
        for (let channel = 0; channel < 3; channel++) {
          frame.data[pixel + channel] = ink + tone * colors[color + channel] + dither;
        }
      }
    }
    context.putImageData(frame, 0, 0);
    window.moodGlass?.refreshBackground();
  }

  function tick(now) {
    const delta = now - latestTick;
    latestTick = now;
    time += Math.max(0, Math.min(delta, 80)) / 1000;
    if (now >= nextPaint - 1) {
      render(now);
      // Keep the 60 Hz clock aligned when the display refreshes faster.
      nextPaint += frameInterval * Math.max(1, Math.floor((now - nextPaint) / frameInterval) + 1);
    }
    request = requestAnimationFrame(tick);
  }

  function syncMotion() {
    cancelAnimationFrame(request);
    if (reduceMotion.matches) {
      wave = undefined;
      time = 0;
      render(performance.now());
      return;
    }
    if (document.hidden) return;
    latestTick = performance.now();
    nextPaint = latestTick;
    request = requestAnimationFrame(tick);
  }

  function setPalette(id, direction, returning = false) {
    if (id === palette) return;
    const now = performance.now();
    applyPalette(id);
    // Capture the tint actually on screen. A reversed swipe starts from that mixed state.
    waveOrigin.set(colors);
    const retractFrom = wave?.solidOrigin === id ? wave.head : undefined;
    wave = reduceMotion.matches ? undefined : {
      start: retractFrom === undefined ? now - 84 : now,
      direction: retractFrom === undefined ? direction : wave.direction,
      duration: retractFrom === undefined && !returning ? waveDuration : 530,
      solidOrigin: wave ? undefined : palette,
      retractFrom,
    };
    palette = id;
    render(now);
    nextPaint = now + frameInterval;
  }

  window.moodBackground = { setPalette, tintFor };
  render(performance.now());
  canvas.hidden = false;
  syncMotion();
  reduceMotion.addEventListener('change', syncMotion);
  document.addEventListener('visibilitychange', syncMotion);
})();
