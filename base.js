(() => {
  const viewport = document.querySelector(".viewport");
  const screen = viewport.querySelector(".screen");

  function fitFrame() {
    const width = screen.offsetWidth;
    const height = screen.offsetHeight;
    const scale = Math.min(1, document.body.clientWidth / width, document.body.clientHeight / height);
    viewport.style.width = `${width * scale}px`;
    viewport.style.height = `${height * scale}px`;
    screen.style.setProperty("--frame-scale", scale);
  }

  fitFrame();
  new ResizeObserver(fitFrame).observe(document.body);

  const release = new WeakMap();
  screen.addEventListener("click", (event) => {
    const control = event.target.closest("button[data-interaction]");
    if (!control) return;

    window.clearTimeout(release.get(control));
    control.setAttribute("data-pressed", "");
    release.set(control, window.setTimeout(() => control.removeAttribute("data-pressed"), 160));

    // Let each prototype handle its own interactions.
    control.dispatchEvent(new CustomEvent("prototype:activate", {
      bubbles: true,
      detail: { interaction: control.dataset.interaction },
    }));
  });
})();
