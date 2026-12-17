(() => {
  const screen = document.querySelector(".screen");
  const moodPanel = screen.querySelector(".mood-panel");
  const entryPanel = screen.querySelector(".entry-panel");
  const figure = screen.querySelector(".mood-good");
  const artwork = figure.querySelector(".figure-crop");
  const neighbor = screen.querySelector(".mood-neighbor");
  const ending = entryPanel.querySelector(".entry-ending");
  const spokenIntro = entryPanel.querySelector(".entry-intro .screen-reader-only");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

  const moods = [
    { id: "bad", label: "Bad", wording: "bad" },
    { id: "not-great", label: "Not great", wording: "not great" },
    { id: "normal", label: "Normal", wording: "okay" },
    { id: "good", label: "Good", wording: "good" },
  ];
  const firstMood = moods.length - 1;
  const factors = [
    ["sleep", "Sleep"], ["work", "Work"], ["relationships", "Relationships"],
    ["movement", "Movement"], ["quiet", "Quiet time"], ["food", "Food"],
    ["health", "Health"], ["outdoors", "Time outdoors"], ["plans", "Plans"],
    ["money", "Money"], ["screens", "Screen time"], ["other", "Something else"],
  ];
  const initialFactors = ["sleep", "work", "relationships", "movement", "quiet", "food"];
  let selectedMood = firstMood;
  let influences = new Set(initialFactors);
  let note = "";

  const step = 266;
  const max = firstMood;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const smooth = (start, end, value) => {
    const t = clamp((value - start) / (end - start), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const panelsByMood = moods.map(({ id }) => ({
    portrait: artwork.querySelector(`[data-portrait="${id}"]`),
  }));
  const heading = figure.querySelector(".figure-label");
  const aimCopy = window.createMoodCopy([heading, ending], moods.map(mood => mood.id), firstMood, reduceMotion);
  reduceMotion.addEventListener("change", () => { if (reduceMotion.matches) aimCopy(selectedMood, false, selectedMood); });
  let position = firstMood;
  let paletteMood = firstMood;
  let trackFrame;
  let destination = firstMood;
  let trackSpeed = 0;
  let lastFrameTime = 0;
  let response = 15;
  let following = false;

  function setPalette(index, returning = false) {
    if (paletteMood === index) return;
    window.moodBackground.setPalette(moods[index].id, Math.sign(paletteMood - index), returning);
    paletteMood = index;
  }

  function paintTrack(value, velocity = 0, engaged = false) {
    position = value;
    const offsets = [];
    for (const [index, panel] of panelsByMood.entries()) {
      const signed = index - value;
      const distance = Math.abs(signed);
      const revealNeighbor = index === 2 ? smooth(2.64, 3, value) : 0;
      const offset = signed * step + Math.sign(signed) * 70 * smooth(.67, 1, distance) * (1 - revealNeighbor);
      offsets.push(offset);
      panel.portrait.hidden = Math.abs(offset) > 310;
      if (!panel.portrait.hidden) {
        panel.portrait.style.setProperty("--portrait-x", `${offset}px`);
        panel.portrait.style.setProperty("--portrait-scale", 1 - .16 * smooth(0, 1, distance));
      }
    }
    window.moodCharacter?.setTrack?.(value, velocity, engaged, offsets);
    window.moodEmotions?.track(value, offsets);
  }

  function runTrack(now) {
    trackFrame = 0;
    const dt = Math.max(0, (now - lastFrameTime) / 1000);
    lastFrameTime = now;
    const offset = position - destination;
    const carry = trackSpeed + response * offset;
    const decay = Math.exp(-response * dt);
    const next = destination + (offset + carry * dt) * decay;
    trackSpeed = (trackSpeed - response * carry * dt) * decay;
    if (Math.abs(next - destination) < .00024 && Math.abs(trackSpeed) < .007) {
      trackSpeed = 0;
      paintTrack(destination, 0, following);
      return;
    }
    paintTrack(next, trackSpeed, following);
    trackFrame = requestAnimationFrame(runTrack);
  }

  function aim(value, rate, isFollowing) {
    const instant = reduceMotion.matches && isFollowing;
    aimCopy(instant ? selectedMood : value, isFollowing, instant ? selectedMood : paletteMood);
    destination = value;
    response = rate;
    following = isFollowing;
    if (!isFollowing && trackSpeed * (value - position) > 0) {
      const maxSpeed = rate * Math.abs(value - position);
      trackSpeed = clamp(trackSpeed, -maxSpeed, maxSpeed);
    }
    if (reduceMotion.matches) {
      cancelAnimationFrame(trackFrame);
      trackFrame = trackSpeed = 0;
      paintTrack(isFollowing ? selectedMood : value);
    } else if (!trackFrame) {
      lastFrameTime = performance.now();
      trackFrame = requestAnimationFrame(runTrack);
    }
  }

  function follow(value, rate) {
    const base = clamp(value, 0, max);
    const delta = value - selectedMood;
    const candidate = selectedMood + Math.sign(delta);
    const threshold = paletteMood === selectedMood ? .17 : .12;
    const preview = Math.abs(delta) >= threshold && moods[candidate] ? candidate : selectedMood;
    window.moodEmotions?.gesture(selectedMood, base);
    setPalette(preview, preview === selectedMood);
    aim(base + .18 * Math.tanh(value - base), rate, true);
  }

  function showMood(index, velocity = 0) {
    const mood = moods[index];
    if (!mood) return;
    wheelTail = undefined;
    if (wheel) {
      clearTimeout(wheel.timeout);
      wheel = undefined;
    }
    const direction = Math.sign(index - selectedMood);
    if (direction) window.moodGlass.reset();
    const focused = document.activeElement;
    selectedMood = index;
    const isGood = mood.id === "good";
    screen.dataset.mood = mood.id;
    setPalette(index, !direction);
    spokenIntro.textContent = `Right now, I'm feeling ${mood.wording}.`;
    figure.setAttribute("aria-label", `Tap the ${mood.label} character`);
    neighbor.hidden = !isGood;
    if (focused === neighbor && neighbor.hidden) {
      figure.focus({ preventScroll: true });
    }
    if (direction) window.moodCharacter?.arrive?.(mood.id, direction, velocity, isGood);
    window.moodEmotions?.select(mood.id, Boolean(direction));
    aim(index, 15, false);
  }

  if (window.parent !== window && new URLSearchParams(location.search).get("preview") === "headline") {
    window.addEventListener("message", event => {
      if (event.source !== window.parent || event.data?.type !== "mood-headline-preview") return;
      const { motion } = event.data;
      if (!["focus", "slide", "wipe"].includes(motion)) return;
      heading.dataset.headlineMotion = motion;
      showMood(selectedMood === firstMood ? firstMood - 1 : firstMood);
    });
  }

  paintTrack(firstMood);

  const influenceButton = entryPanel.querySelector(".influence-pill");
  const factorIcons = Array.from(influenceButton.querySelectorAll("[data-factor]"));
  const count = influenceButton.querySelector(".influence-count");
  const originalCount = count.querySelector("img");
  const activeCount = count.querySelector(".current-count");
  const influenceText = influenceButton.querySelector(".influence-text");
  const noteButton = entryPanel.querySelector(".note-pill");
  const noteLabel = entryPanel.querySelector(".note-current");
  const noteRow = noteLabel.closest(".note-row");

  function updateInfluences() {
    const selected = factors.filter(([id]) => influences.has(id));
    factorIcons.forEach((icon, index) => {
      const item = selected[index];
      icon.hidden = !item;
      if (!item) return;
      icon.dataset.factor = item[0];
      icon.querySelector("use").setAttribute("href", "#solar-" + item[0]);
    });
    const otherCount = Math.max(0, selected.length - factorIcons.length);
    count.hidden = otherCount === 0;
    originalCount.hidden = otherCount !== 3;
    activeCount.hidden = otherCount === 3;
    activeCount.textContent = otherCount + "+";
    influenceText.hidden = selected.length > 0;
    influenceText.textContent = "Add influences";
    const names = selected.map(([, label]) => label);
    influenceButton.setAttribute("aria-label", names.length ? `Edit influences: ${names.join(", ")}` : "Add influences");
  }

  function updateNote() {
    noteButton.querySelector("img").hidden = Boolean(note);
    noteButton.querySelector("svg").toggleAttribute("hidden", !note);
    noteButton.setAttribute("aria-label", note ? "Edit note" : "Add note");
    noteLabel.toggleAttribute("data-filled", Boolean(note));
    // Keep the pen on the final line, including for a long unbroken word.
    const lastWord = note.slice(note.lastIndexOf(" ") + 1);
    const tail = characters(lastWord).slice(-8).join("");
    noteLabel.querySelector(".note-start").textContent = note.slice(0, note.length - tail.length);
    noteLabel.querySelector(".note-tail").textContent = tail;
    // Leave room for the primary action even with very wide glyphs.
    noteLabel.style.fontSize = "";
    for (let size = 22; note && noteRow.offsetHeight > 122 && size >= 16; size--) {
      noteLabel.style.fontSize = size + "px";
    }
  }

  const layer = screen.querySelector(".sheet-layer");
  const dialog = layer.querySelector(".mood-sheet");
  const title = dialog.querySelector("#sheet-title");
  const panels = Object.fromEntries(Array.from(dialog.querySelectorAll("[data-sheet-panel]"), panel => [
    panel.dataset.sheetPanel, panel,
  ]));
  const noteField = panels.note.querySelector("textarea");
  const factorOptions = panels.influences.querySelector(".influence-options");
  const wash = window.createEntryWash(layer.querySelector(".entry-wash"), reduceMotion);
  const apply = dialog.querySelector(".sheet-apply");
  const titles = { note: "Note", influences: "What affected your mood?" };
  let returnFocus;
  let applyTimer;

  function solarIcon(name) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const use = document.createElementNS(svg.namespaceURI, "use");
    use.setAttribute("href", `#solar-${name}`);
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.classList.add("solar-icon");
    svg.append(use);
    return svg;
  }

  for (const [id, name] of factors) {
    const label = document.createElement("label");
    label.className = "factor-choice";
    const control = document.createElement("input");
    control.type = "checkbox";
    control.name = "factor";
    control.value = id;
    const mark = document.createElement("span");
    mark.className = "factor-mark";
    mark.setAttribute("aria-hidden", "true");
    const lens = document.createElement("span");
    lens.className = "factor-lens glass-face";
    const badge = document.createElement("span");
    badge.className = "factor-badge";
    const tick = solarIcon("selected");
    const tickPath = screen.querySelector("#solar-selected path").cloneNode();
    tickPath.setAttribute("pathLength", "1");
    tickPath.setAttribute("stroke-width", "2.45");
    tick.replaceChildren(tickPath);
    badge.append(tick);
    const splash = document.createElement("span");
    splash.className = "glass-splash";
    for (let i = 0; i < 5; i++) splash.append(document.createElement("i"));
    mark.append(lens, solarIcon(id), splash, badge);
    control.addEventListener("change", () => {
      mark.dataset.motion = control.checked ? "join" : "release";
    });
    const caption = document.createElement("span");
    caption.textContent = name;
    label.append(control, mark, caption);
    factorOptions.append(label);
  }
  window.moodGlass.registerFactors(factorOptions);

  function prepareFactorEntrance() {
    const grid = factorOptions.getBoundingClientRect();
    const travelX = Math.min(factorOptions.offsetWidth * .46, 130);
    const travelY = Math.min(factorOptions.offsetHeight * .36, 112);
    // Measure the slots so changes to the grid or icon artwork keep the same motion.
    const positions = Array.from(factorOptions.children, option => {
      const box = option.getBoundingClientRect();
      const x = (box.left + box.width / 2 - grid.left) / grid.width - .5;
      const y = (box.top + box.height / 2 - grid.top) / grid.height - .5;
      return { option, x, y };
    });
    for (const { option, x, y } of positions) {
      option.style.setProperty("--factor-entry-x", `${x * travelX}px`);
      option.style.setProperty("--factor-entry-y", `${y * travelY + 9}px`);
      option.style.setProperty("--factor-entry-delay", `${Math.round(Math.hypot(x, y) * 64 + x * 9)}ms`);
    }
  }

  const veil = layer.querySelector(".entry-wash");
  const flight = window.createFactorFlight(layer, factorOptions);
  function openSheet(name, trigger) {
    flight.stop();
    layer.removeAttribute("data-through");
    window.moodGlass.reset();
    window.moodEmotions?.stop();
    returnFocus = trigger;
    if (name === "note") noteField.value = note;
    if (name === "influences") {
      for (const checkbox of factorOptions.querySelectorAll("input")) {
        delete checkbox.nextElementSibling.dataset.motion;
        checkbox.checked = influences.has(checkbox.value);
      }
    }
    apply.hidden = false;
    apply.setAttribute("form", panels[name].id);
    apply.setAttribute("aria-label", name === "note" ? "Done" : "Apply");
    title.textContent = titles[name];
    for (const [key, panel] of Object.entries(panels)) panel.hidden = key !== name;
    layer.setAttribute("data-immersive", "");
    layer.hidden = false;
    layer.inert = false;
    if (name === "influences" && !reduceMotion.matches) prepareFactorEntrance();
    screen.setAttribute("data-entry-open", "");
    wash.open(window.moodBackground.tintFor(moods[selectedMood].id), () => screen.setAttribute("data-entry-content", ""));
    moodPanel.inert = true;
    entryPanel.inert = true;
    if (name === "note") {
      noteField.focus({ preventScroll: true });
      noteField.setSelectionRange(note.length, note.length);
      fitNote();
    } else {
      title.focus({ preventScroll: true });
    }
  }

  function closeSheet(through = false) {
    if (layer.hidden || layer.inert) return;
    clearTimeout(applyTimer);
    applyTimer = undefined;
    apply.removeAttribute("data-confirming");
    apply.removeAttribute("aria-disabled");
    if (through && !reduceMotion.matches) flight.play();
    layer.inert = true;
    screen.removeAttribute("data-entry-open");
    screen.removeAttribute("data-entry-content");
    const retire = () => {
      if (layer.inert) {
        flight.stop();
        layer.hidden = true;
        layer.removeAttribute("data-through");
      }
    };
    if (through && !reduceMotion.matches) {
      // Keep the entire veil visible while the focal plane passes through the grid.
      wash.reset();
      layer.setAttribute("data-through", "");
      const fade = veil.getAnimations().find(a => a.animationName === "veil-dissolve");
      if (fade) fade.onfinish = fade.oncancel = retire;
      else retire();
    } else {
      wash.close(retire);
    }
    moodPanel.inert = false;
    entryPanel.inert = false;
    const target = returnFocus?.getClientRects().length ? returnFocus : figure;
    target.focus({ preventScroll: true });
  }

  const noteLimit = 30;
  const counter = document.querySelector("#note-count");
  const segmenter = typeof Intl.Segmenter === "function" && new Intl.Segmenter(undefined, { granularity: "grapheme" });
  function characters(value) {
    return segmenter ? Array.from(segmenter.segment(value), part => part.segment) : Array.from(value);
  }
  function fitNote() {
    const count = characters(noteField.value).length;
    counter.textContent = count + " / " + noteLimit;
    noteField.style.height = "auto";
    noteField.style.height = Math.ceil(noteField.scrollHeight + 1) + "px";
    noteField.scrollTop = 0;
  }
  // Limit a paste or an insertion without overwriting existing text after the caret.
  noteField.addEventListener("beforeinput", event => {
    if (event.isComposing || !event.inputType?.startsWith("insert")) return;
    if (event.inputType === "insertLineBreak") {
      event.preventDefault();
      panels.note.requestSubmit();
      return;
    }
    const start = noteField.selectionStart, end = noteField.selectionEnd;
    const value = noteField.value;
    const space = noteLimit - characters(value.slice(0, start) + value.slice(end)).length;
    const added = event.data ?? event.dataTransfer?.getData("text/plain");
    if (added == null) return;
    const clean = characters(added.replace(/[\r\n\t]+/g, " ")).slice(0, Math.max(space, 0)).join("");
    if (clean !== added) {
      event.preventDefault();
      if (clean) noteField.setRangeText(clean, start, end, "end");
      fitNote();
    }
  });
  function normalizeNote(event) {
    if (!event.isComposing) {
      const value = characters(noteField.value.replace(/[\r\n\t]+/g, " ")).slice(0, noteLimit).join("");
      if (value !== noteField.value) noteField.value = value;
    }
    fitNote();
  }
  noteField.addEventListener("input", normalizeNote);
  noteField.addEventListener("compositionend", normalizeNote);

  // The keyboard may cover the lower part of the layout viewport on phones.
  // Align the action and the caret with the visible part while editing.
  function placeNote() {
    if (layer.hidden || panels.note.hidden) return;
    const viewport = window.visualViewport;
    const box = screen.getBoundingClientRect();
    const scale = box.height / screen.offsetHeight;
    const covered = viewport ? Math.max(0, box.bottom - viewport.height - viewport.offsetTop) / scale : 0;
    layer.style.setProperty("--keyboard", Math.min(covered, 540) + "px");
  }
  window.visualViewport?.addEventListener("resize", placeNote);
  window.visualViewport?.addEventListener("scroll", placeNote);
  noteField.addEventListener("focus", placeNote);

  function confirmSheet(event) {
    event.preventDefault();
    if (applyTimer !== undefined || layer.inert || layer.hidden) return;
    const form = event.currentTarget;
    if (form.hidden) return;
    const text = noteField.value.trim();
    const selection = new Set(new FormData(panels.influences).getAll("factor"));
    const finish = () => {
      if (form === panels.note) {
        note = text;
        updateNote();
      } else {
        influences = selection;
        updateInfluences();
      }
      closeSheet(form === panels.influences);
    };
    if (reduceMotion.matches) return finish();
    apply.setAttribute("data-confirming", "");
    apply.setAttribute("aria-disabled", "true");
    window.moodGlass.pulseApply();
    if (form === panels.influences) return finish();
    applyTimer = setTimeout(finish, 200);
  }
  for (const panel of Object.values(panels)) panel.addEventListener("submit", confirmSheet);
  apply.addEventListener("pointerdown", event => {
    if (document.activeElement === noteField) event.preventDefault();
  });
  layer.addEventListener("click", (event) => {
    if (event.target === layer) return closeSheet();
    const option = event.target.closest("[data-sheet-action]");
    if (!option) return;
    if (option.dataset.sheetAction === "close") closeSheet();
  });

  let ignoreFigureClick = 0;
  screen.addEventListener("prototype:activate", (event) => {
    const trigger = event.target;
    switch (event.detail.interaction) {
      case "mood-normal": showMood(selectedMood - 1); break;
      case "note": openSheet("note", trigger); break;
      case "influences": openSheet("influences", trigger); break;
    }
  });

  // UniSafe calendar-prev and point-menu. Keep the glass drag pose on the SVG
  // and animate its paths separately, once per pointer entry.
  for (const control of screen.querySelectorAll(".app-bar [data-glass]")) {
    const parts = control.querySelectorAll(".nav-glyph > *");
    const back = control.dataset.glass === "back";
    const poses = back
      ? [[.18, "translateX(.65px) scaleX(.84)"], [.52, "translateX(-2.2px) scaleX(1.04)"]]
      : [[.42, "translateY(-2.6px) scale(1.09)"], [.75, "translateY(.25px)"]];
    const frames = [[0, "none"], ...poses, [1, "none"]].map(([offset, transform]) =>
      ({ offset, transform, easing: "cubic-bezier(.38,0,.22,1)" }));
    control.addEventListener("pointerenter", event => {
      if (reduceMotion.matches || event.pointerType === "touch" || parts[0].getAnimations().length) return;
      parts.forEach((part, i) => part.animate(frames, { duration: back ? 380 : 342, delay: i * 62 }));
    });
  }

  const glassDeformation = .55;
  for (const control of screen.querySelectorAll("[data-glass]")) {
    let pointer, startX, startY, pressedAt, releaseTimer;
    let releasedOutside = false;
    function shapeAt(event) {
      const box = control.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width;
      const y = (event.clientY - box.top) / box.height;
      control.style.setProperty("--touch-x", `${clamp(x, 0, 1) * 100}%`);
      control.style.setProperty("--touch-y", `${clamp(y, 0, 1) * 100}%`);

      // Use the short dimension for drag distance on both the circle and the capsule.
      const unit = Math.min(box.width, box.height);
      const dx = (event.clientX - startX) / unit;
      const dy = (event.clientY - startY) / unit;
      const distance = Math.hypot(dx, dy);
      const ux = distance ? dx / distance : 0;
      const uy = distance ? dy / distance : 0;
      const progress = Math.tanh(distance * 1.35);
      const pull = glassDeformation * progress;
      const tap = glassDeformation * (1 - progress);

      // Stretch along the gesture and narrow across it, without rotating the symbol.
      const cross = 1 - .105 * pull;
      const axis = .405 * pull;
      // Keep the edge displacement proportional to the capsule's height.
      const aspect = unit / box.width;
      const xx = 1 + (cross - 1 + axis * ux * ux + .055 * tap) * aspect;
      const yy = cross + axis * uy * uy - .095 * tap;
      const xy = axis * ux * uy * aspect;
      const shift = 7.3 * pull;
      control.style.setProperty("--glass-pose", `matrix(${xx},${xy},${xy},${yy},${shift * ux},${shift * uy + .8 * tap})`);
      const determinant = xx * yy - xy * xy;
      // Cancel most of the stretch on the icon so the three dots stay legible.
      const correction = .78 * progress;
      const shear = -xy / determinant * correction;
      control.style.setProperty("--glass-ink", `matrix(${1 + (yy / determinant - 1) * correction},${shear},${shear},${1 + (xx / determinant - 1) * correction},0,0)`);
      control.toggleAttribute("data-pulling", distance > .025);
    }
    function clear() {
      clearTimeout(releaseTimer);
      releaseTimer = undefined;
      pointer = undefined;
      control.removeAttribute("data-contact");
      control.removeAttribute("data-pulling");
      control.style.removeProperty("--glass-pose");
      control.style.removeProperty("--glass-ink");
    }
    control.addEventListener("pointerdown", event => {
      if (event.button !== 0 || !event.isPrimary || pointer !== undefined) return;
      clearTimeout(releaseTimer);
      releaseTimer = undefined;
      releasedOutside = false;
      pointer = event.pointerId;
      startX = event.clientX;
      startY = event.clientY;
      pressedAt = performance.now();
      shapeAt(event);
      control.setPointerCapture(pointer);
      control.setAttribute("data-contact", "");
    });
    control.addEventListener("pointermove", event => {
      if (pointer === event.pointerId) shapeAt(event);
    });
    control.addEventListener("pointerup", event => {
      if (pointer !== event.pointerId) return;
      // Capture keeps the stretch alive outside the hit area. Native buttons still
      // cancel activation when the user releases there.
      releasedOutside = !control.contains(document.elementFromPoint(event.clientX, event.clientY));
      pointer = undefined;
      // Give a quick tap one visible downstroke before the spring returns.
      releaseTimer = setTimeout(clear, Math.max(0, 90 - (performance.now() - pressedAt)));
    });
    for (const type of ["pointercancel", "lostpointercapture"]) {
      control.addEventListener(type, event => { if (pointer === event.pointerId) clear(); });
    }
    if (control.matches("button")) {
      control.addEventListener("click", event => {
        if (releasedOutside && event.detail > 0) {
          event.preventDefault();
          event.stopPropagation();
        }
      });
    }
    window.addEventListener("blur", clear);
  }

  let drag;

  figure.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !event.isPrimary) return;
    finishWheel();
    ignoreFigureClick = 0;
    cancelAnimationFrame(trackFrame);
    trackFrame = trackSpeed = 0;
    const mood = moods[selectedMood].id;
    window.moodCharacter.press(mood, true);
    drag = { id: event.pointerId, mood, x: event.clientX, y: event.clientY, start: position, lastValue: position,
      lastTime: event.timeStamp, velocity: 0, scale: screen.getBoundingClientRect().width / screen.offsetWidth };
    figure.setPointerCapture(event.pointerId);
  });
  figure.addEventListener("pointermove", (event) => {
    if (drag?.id !== event.pointerId) return;
    const x = (event.clientX - drag.x) / drag.scale;
    const y = (event.clientY - drag.y) / drag.scale;
    if (!drag.moved && Math.hypot(x, y) >= 6) {
      drag.moved = true;
      window.moodCharacter.press(drag.mood, false);
    }
    if (!drag.horizontal && (Math.abs(x) < 6 || Math.abs(x) < Math.abs(y) * 1.12)) return;
    drag.horizontal = true;
    const value = drag.start - x / step;
    const delta = Math.max(14, event.timeStamp - drag.lastTime);
    drag.velocity = clamp((value - drag.lastValue) * 1000 / delta, -3.2, 3.2);
    drag.lastValue = value;
    drag.lastTime = event.timeStamp;
    figure.setAttribute("data-dragging", "");
    follow(clamp(value, selectedMood - 1, selectedMood + 1), 76);
  });
  function finishDrag(event) {
    if (drag?.id !== event.pointerId) return;
    const active = drag;
    drag = undefined;
    figure.removeAttribute("data-dragging");
    const distance = (active.x - event.clientX) / (active.scale * step);
    const velocity = event.timeStamp - active.lastTime < 95 ? active.velocity : 0;
    const flick = Math.abs(distance) >= .095 && Math.abs(velocity) > .72 && Math.sign(velocity) === Math.sign(distance);
    const commit = event.type === "pointerup" && active.horizontal && (Math.abs(distance) >= .225 || flick);
    window.moodCharacter.press(active.mood, false);
    if (active.moved || active.horizontal || event.type !== "pointerup") ignoreFigureClick = performance.now() + 350;
    const next = commit ? clamp(selectedMood + Math.sign(distance), 0, max) : selectedMood;
    showMood(next, next === selectedMood ? 0 : velocity);
  }
  figure.addEventListener("pointerup", finishDrag);
  figure.addEventListener("pointercancel", finishDrag);
  figure.addEventListener("lostpointercapture", finishDrag);

  function reactToTap(x = 0) {
    const id = moods[selectedMood].id;
    window.moodEmotions?.tap(id, x);
    window.moodCharacter.tap(id, Math.abs(x) < .14 ? .5 : x);
  }
  screen.addEventListener("mood:save-wave", () => reactToTap());
  figure.addEventListener("click", event => {
    const rect = figure.getBoundingClientRect();
    if (event.detail && (performance.now() <= ignoreFigureClick ||
        event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) return;
    const x = event.detail ? clamp((event.clientX - rect.left) / rect.width * 2 - 1, -1, 1) : 0;
    reactToTap(x);
  });

  let wheel, wheelTail;
  function finishWheel() {
    if (!wheel) return;
    clearTimeout(wheel.timeout);
    const { amount, lastEvent } = wheel;
    wheel = undefined;
    const next = Math.abs(amount) >= .09 ? clamp(selectedMood + Math.sign(amount), 0, max) : selectedMood;
    const direction = Math.sign(next - selectedMood);
    showMood(next, 0);
    if (direction) wheelTail = { direction, lastEvent, reverse: 0, continued: 0 };
  }
  figure.addEventListener("wheel", (event) => {
    if (event.ctrlKey || drag) return;
    const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY);
    const delta = horizontal ? event.deltaX : -event.deltaY;
    if (!delta) return;
    event.preventDefault();
    const now = event.timeStamp;
    let px = delta * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? step : 1);
    if (wheelTail && now - wheelTail.lastEvent < 300) {
      const gap = now - wheelTail.lastEvent;
      wheelTail.lastEvent = now;
      if (Math.sign(px) === wheelTail.direction) {
        wheelTail.reverse = 0;
        wheelTail.continued += Math.abs(px);
        if (wheelTail.continued < step && !(gap > 135 && Math.abs(px) >= 70)) return;
      } else {
        wheelTail.reverse += px;
        if (Math.abs(wheelTail.reverse) < 14) return;
        px = wheelTail.reverse;
      }
    }
    wheelTail = undefined;
    if (!wheel) {
      wheel = { start: position, amount: 0 };
    }
    wheel.lastEvent = now;
    wheel.amount = clamp(wheel.amount + px / step, -.96, .96);
    follow(wheel.start + wheel.amount, 34);
    clearTimeout(wheel.timeout);
    wheel.timeout = setTimeout(finishWheel, 118);
  }, { passive: false });

  screen.addEventListener("keydown", (event) => {
    if (!layer.hidden && !layer.inert) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeSheet();
      }
      if (event.key === "Tab") {
        const stops = Array.from(dialog.querySelectorAll("button, textarea, input"))
          .filter(control => !control.disabled && control.getClientRects().length);
        const first = stops[0];
        const last = stops.at(-1);
        if (event.shiftKey && (document.activeElement === first || document.activeElement === title)) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
      return;
    }
    if (!event.target.closest(".mood-good, .mood-neighbor")) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      showMood(selectedMood + (event.key === "ArrowLeft" ? -1 : 1));
    }
  });
})();
