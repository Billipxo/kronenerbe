/** Touch und Maus: Tippen wählt aus, Ziehen verschiebt, zwei Finger oder Mausrad zoomen. */
export interface InputHandlers {
  tap(x: number, y: number): void;
  pan(dx: number, dy: number): void;
  zoomStep(dir: 1 | -1, x: number, y: number): void;
  activity(): void;
}

export function attachInput(el: HTMLElement, h: InputHandlers) {
  const dpr = () => Math.min(window.devicePixelRatio || 1, 3);
  const pts = new Map<number, { x: number; y: number; sx: number; sy: number }>();
  let dragging = false;
  let pinchBase = 0;
  let lastMid: { x: number; y: number } | null = null;
  let multi = false;

  const pos = (e: PointerEvent) => {
    const r = el.getBoundingClientRect();
    return { x: (e.clientX - r.left) * dpr(), y: (e.clientY - r.top) * dpr() };
  };
  const mid = () => {
    const a = [...pts.values()];
    return { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2, d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) };
  };

  el.addEventListener('pointerdown', (e) => {
    h.activity();
    el.setPointerCapture(e.pointerId);
    const p = pos(e);
    pts.set(e.pointerId, { ...p, sx: p.x, sy: p.y });
    if (pts.size === 2) {
      multi = true;
      const m = mid();
      pinchBase = m.d;
      lastMid = m;
    }
  });

  el.addEventListener('pointermove', (e) => {
    const p0 = pts.get(e.pointerId);
    if (!p0) return;
    h.activity();
    const p = pos(e);
    if (pts.size === 1) {
      const dx = p.x - p0.x, dy = p.y - p0.y;
      if (!dragging && Math.hypot(p.x - p0.sx, p.y - p0.sy) > 10 * dpr()) dragging = true;
      if (dragging) h.pan(dx, dy);
      p0.x = p.x;
      p0.y = p.y;
    } else if (pts.size === 2) {
      p0.x = p.x;
      p0.y = p.y;
      const m = mid();
      if (lastMid) h.pan(m.x - lastMid.x, m.y - lastMid.y);
      lastMid = m;
      if (pinchBase > 0) {
        const ratio = m.d / pinchBase;
        if (ratio > 1.3) {
          h.zoomStep(1, m.x, m.y);
          pinchBase = m.d;
        } else if (ratio < 0.77) {
          h.zoomStep(-1, m.x, m.y);
          pinchBase = m.d;
        }
      }
    }
  });

  const end = (e: PointerEvent) => {
    const p0 = pts.get(e.pointerId);
    if (!p0) return;
    pts.delete(e.pointerId);
    if (pts.size === 0) {
      if (!dragging && !multi && e.type === 'pointerup') h.tap(p0.x, p0.y);
      dragging = false;
      multi = false;
      lastMid = null;
    } else if (pts.size === 1) {
      lastMid = null;
    }
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);

  el.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      h.activity();
      const r = el.getBoundingClientRect();
      h.zoomStep(e.deltaY < 0 ? 1 : -1, (e.clientX - r.left) * dpr(), (e.clientY - r.top) * dpr());
    },
    { passive: false },
  );
}
