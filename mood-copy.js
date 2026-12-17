window.createMoodCopy = function createMoodCopy([heading, ending], ids, initial, reduceMotion) {
  const smooth = (from, to, value) => {
    const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
    return t * t * (3 - 2 * t);
  };
  const stage = heading.querySelector(".headline-letters");
  const run = stage.querySelector(".title-run");
  const letters = new Map();
  const words = ids.map(id => {
    const source = stage.querySelector(`[data-word="${id}"]`);
    const shapes = new Map();
    const paths = Array.from(source.children);
    for (const [index, path] of paths.entries()) {
      const key = path.dataset.key;
      shapes.set(key, { path, x: Number(path.dataset.x), rank: index / (paths.length - 1) });
      if (!letters.has(key)) {
        const node = document.createElementNS(stage.namespaceURI, "use");
        node.dataset.letter = key;
        node.setAttribute("opacity", "0");
        run.append(node);
        letters.set(key, { node, x: 0, y: 0, opacity: 0 });
      }
    }
    return { shapes, width: Number(source.dataset.width) };
  });
  let titleIndex = initial, titleStart = 0, motions = [];

  function place(letter, x, y, opacity) {
    if (opacity !== letter.opacity) letter.node.setAttribute("opacity", opacity);
    if (x !== letter.x || y !== letter.y) letter.node.setAttribute("transform", `translate(${x} ${y})`);
    letter.x = x;
    letter.y = y;
    letter.opacity = opacity;
  }

  function restTitle() {
    motions = [];
    for (const [key, letter] of letters) {
      const shape = words[titleIndex].shapes.get(key);
      if (shape) letter.node.setAttribute("href", "#" + shape.path.id);
      place(letter, shape?.x ?? 0, 0, Number(Boolean(shape)));
    }
  }
  restTitle();

  function advanceTitle(now) {
    if (!motions.length) return;
    const time = Math.max(0, now - titleStart);
    const layout = smooth(0, 400, time);
    let active = layout < 1;
    for (const { letter, x, y, alpha, endX, endY, endAlpha, delay, duration } of motions) {
      const mix = smooth(delay, delay + duration, time);
      place(letter, x + (endX - x) * layout, y + (endY - y) * mix, alpha + (endAlpha - alpha) * mix);
      if (mix < 1) active = true;
    }
    if (!active) restTitle();
  }

  function retargetTitle(next, now) {
    advanceTitle(now);
    const previous = words[titleIndex], target = words[next];
    const direction = Math.sign(titleIndex - next);
    const ratio = target.width / previous.width;
    motions = [];
    for (const [key, letter] of letters) {
      const shape = target.shapes.get(key);
      if (!shape && letter.opacity === 0) continue;
      if (shape && letter.opacity === 0) {
        letter.node.setAttribute("href", "#" + shape.path.id);
        place(letter, shape.x / ratio, 6 * direction, 0);
      }
      // Shared letters keep one outline. Width changes and the local handoffs have separate timing.
      const rank = shape?.rank ?? previous.shapes.get(key)?.rank ?? .5;
      const order = direction > 0 ? rank : 1 - rank;
      const delay = 172 * (.56 * order + .44 * smooth(0, 1, order)) + (shape ? 16 : 0);
      motions.push({ letter, x: letter.x, y: letter.y, alpha: letter.opacity,
        endX: shape?.x ?? letter.x * ratio, endY: shape ? 0 : -5 * direction,
        endAlpha: Number(Boolean(shape)), delay, duration: shape ? 220 : 184 });
    }
    titleIndex = next;
    titleStart = now;
  }

  const max = ids.length - 1;
  const imageLayer = (host, id) => ({
    still: host.querySelector(`[data-copy="${id}"]`),
    drawing: host.querySelector(`[data-copy-layer="${id}"]`),
  });
  const layers = ids.map((id, index) => ({
    value: Number(index === initial), target: Number(index === initial),
    velocity: 0, direction: 1, incoming: true,
    headline: imageLayer(heading, id),
    suffix: imageLayer(ending, id),
  }));
  for (const { suffix } of layers) {
    const letters = Array.from(suffix.drawing.querySelectorAll(".copy-glyph"));
    suffix.letters = letters.map((node, i) => ({
      node, sharp: node.firstElementChild, soft: node.lastElementChild,
      delay: .52 * i / Math.max(1, letters.length - 1),
    }));
  }
  let frame = 0, lastTime, response = 11;

  function setHidden(node, hidden) {
    if (node.hasAttribute("hidden") !== hidden) node.toggleAttribute("hidden", hidden);
  }

  function paintHeadline({ headline: { drawing, still }, value, direction, incoming }, motion, index) {
    if (motion === "focus") {
      setHidden(still, motions.length > 0 || index !== titleIndex);
      setHidden(drawing, true);
      return;
    }
    setHidden(still, value !== 1);
    setHidden(drawing, value <= .001 || value === 1);
    if (drawing.hidden) return;
    const [sharp, soft] = drawing.children;
    const visibility = smooth(.075, .935, value);
    const focus = smooth(.26, .94, value);
    sharp.style.opacity = focus;
    soft.style.opacity = .94 * (1 - focus);
    drawing.style.opacity = visibility;
    drawing.style.transform = motion === "slide" ? `translateY(${direction * (1 - visibility) * 9}px)` : "";
    if (motion === "wipe") {
      const front = 4 + 108 * smooth(.035, .945, value);
      drawing.style.maskImage = `linear-gradient(to ${incoming ? "right" : "left"}, #000 ${front - 11}%, transparent ${front + 11}%)`;
    } else {
      drawing.style.maskImage = "";
    }
  }

  function paint() {
    const atRest = layers.some(layer => layer.value === 1);
    ending.toggleAttribute("data-copy-running", !atRest);
    const motion = heading.dataset.headlineMotion ?? "focus";
    setHidden(stage, motion !== "focus" || motions.length === 0);
    for (const [index, layer] of layers.entries()) {
      const visible = !atRest && layer.value >= .002;
      paintHeadline(layer, motion, index);
      setHidden(layer.suffix.still, layer.value !== 1);
      setHidden(layer.suffix.drawing, !visible);
      if (!visible) continue;
      for (const { node, sharp, soft, delay } of layer.suffix.letters) {
        const opacity = layer.incoming ? smooth(.035 + delay, .435 + delay, layer.value)
          : 1 - smooth(delay, .40 + delay, 1 - layer.value);
        const clarity = smooth(.32, .94, opacity);
        node.style.opacity = opacity;
        node.style.transform = `translateY(${layer.direction * (1 - opacity) * 14}px)`;
        sharp.style.opacity = clarity;
        soft.style.opacity = 1 - clarity;
      }
    }
  }

  function tick(now) {
    frame = 0;
    const dt = Math.max(0, (now - lastTime) / 1000);
    lastTime = now;
    const decay = Math.exp(-response * dt);
    let moving = false;
    for (const layer of layers) {
      const offset = layer.value - layer.target;
      const carry = layer.velocity + response * offset;
      layer.value = Math.max(0, Math.min(1, layer.target + (offset + carry * dt) * decay));
      layer.velocity = (layer.velocity - response * carry * dt) * decay;
      if (Math.abs(layer.value - layer.target) < .001 && Math.abs(layer.velocity) < .012) {
        layer.value = layer.target;
        layer.velocity = 0;
      } else {
        moving = true;
      }
    }
    // At this point the last glyph is already fully sharp and aligned.
    if (layers.some(layer => layer.target === 1 && layer.value >= .96) &&
      layers.every(layer => layer.target === 1 || layer.value <= .04)) {
      for (const layer of layers) {
        layer.value = layer.target;
        layer.velocity = 0;
      }
      moving = false;
    }
    advanceTitle(now);
    paint();
    if (moving || motions.length) frame = requestAnimationFrame(tick);
  }

  return function aim(value, following, nextTitle) {
    value = Math.max(0, Math.min(max, value));
    const targets = layers.map((_, index) => Math.max(0, 1 - Math.abs(index - value)));
    const from = layers.reduce((best, layer, index) => layer.value > layers[best].value ? index : best, 0);
    const to = targets.reduce((best, target, index) =>
      target - layers[index].value > targets[best] - layers[best].value ? index : best, 0);
    let changed = false;
    if (nextTitle !== titleIndex) {
      retargetTitle(nextTitle, performance.now());
      changed = true;
    }
    for (const [index, layer] of layers.entries()) {
      const target = targets[index];
      if (layer.target !== target) changed = true;
      if (target > layer.value && layer.value < .002) {
        layer.direction = Math.sign(from - index) || 1;
        layer.incoming = true;
      } else if (target < layer.value && layer.value === 1) {
        layer.direction = Math.sign(to - index) || -1;
        layer.incoming = false;
      }
      layer.target = target;
      // Retarget towards the new endpoint without carrying motion past it.
      const distance = target - layer.value;
      layer.velocity = Math.sign(distance) * Math.max(0, Math.min(Math.sign(distance) * layer.velocity, 11 * Math.abs(distance)));
    }
    if (reduceMotion.matches) {
      cancelAnimationFrame(frame);
      frame = 0;
      restTitle();
      for (const layer of layers) {
        layer.value = layer.target;
        layer.velocity = 0;
      }
      paint();
    } else if (changed) {
      response = following ? 17 : 11;
      if (!frame) {
        lastTime = performance.now();
        frame = requestAnimationFrame(tick);
      }
    }
  };
};
