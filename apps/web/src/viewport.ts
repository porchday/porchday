/** Keep fixed app surfaces aligned with the visible area, including Safari chrome. */
let users = 0;
let stop: (() => void) | undefined;
export function trackVisualViewport() {
  if (users++ === 0) {
    const viewport = window.visualViewport, style = document.documentElement.style;
    const properties = ['--visible-top', '--visible-left', '--visible-width', '--visible-height'];
    const previous = properties.map(name => [name, style.getPropertyValue(name), style.getPropertyPriority(name)]);
    let frame = 0;
    const update = () => {
      frame = 0;
      const width = viewport?.width ?? innerWidth, height = viewport?.height ?? innerHeight;
      // Safari exposes transient offsets outside the layout viewport during
      // rubber-banding. Applying them to fixed surfaces makes the dock bounce.
      // Keep legitimate keyboard/pinch offsets within the layout bounds.
      const layoutWidth = Math.max(innerWidth, document.documentElement.clientWidth);
      const layoutHeight = Math.max(innerHeight, document.documentElement.clientHeight);
      const left = Math.max(0, Math.min(viewport?.offsetLeft ?? 0, Math.max(0, layoutWidth - width)));
      const top = Math.max(0, Math.min(viewport?.offsetTop ?? 0, Math.max(0, layoutHeight - height)));
      const values = [top, left, width, height];
      properties.forEach((name, i) => style.setProperty(name, `${values[i]}px`));
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    viewport?.addEventListener('resize', schedule);
    viewport?.addEventListener('scroll', schedule);
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, {passive: true});
    update();
    stop = () => {
      cancelAnimationFrame(frame);
      viewport?.removeEventListener('resize', schedule);
      viewport?.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule);
      previous.forEach(([name, value, priority]) => value ? style.setProperty(name, value, priority) : style.removeProperty(name));
    };
  }
  let released = false;
  return () => { if (!released) { released = true; if (--users === 0) { stop?.(); stop = undefined; } } };
}

/** Overflow alone does not lock the page behind a dialog on mobile Safari. */
let locks = 0;
let restore: (() => void) | undefined;
export function lockViewerScroll() {
  if (locks++ === 0) {
    const {scrollX: x, scrollY: y} = window, style = document.body.style;
    const properties = ['position', 'top', 'left', 'width', 'overflow'];
    const previous = properties.map(name => [name, style.getPropertyValue(name), style.getPropertyPriority(name)]);
    style.position = 'fixed'; style.top = `${-y}px`; style.left = `${-x}px`; style.width = '100%'; style.overflow = 'hidden';
    restore = () => {
      previous.forEach(([name, value, priority]) => value ? style.setProperty(name, value, priority) : style.removeProperty(name));
      window.scrollTo({left: x, top: y, behavior: 'instant'});
    };
  }
  let released = false;
  return () => { if (!released) { released = true; if (--locks === 0) { restore?.(); restore = undefined; } } };
}
