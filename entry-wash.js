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
