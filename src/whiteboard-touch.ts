import * as f from "fabric";
export type TouchSettings = {
  tool: string;
  color: string;
  opacity: number;
  stroke: number;
};
export function gestureViewport(
  base: number[],
  start: { x: number; y: number; distance: number },
  next: { x: number; y: number; distance: number },
): f.TMat2D {
  const zoom = Math.min(
    10,
    Math.max(0.1, (base[0] * next.distance) / Math.max(1, start.distance)),
  );
  const ratio = zoom / base[0];
  return [
    zoom,
    0,
    0,
    zoom,
    next.x - (start.x - base[4]) * ratio,
    next.y - (start.y - base[5]) * ratio,
  ];
}
/** Own touch drawing keeps a second finger from committing a stray Fabric brush stroke. */
export function installBoardTouch(
  c: f.Canvas,
  settings: () => TouchSettings,
  commit: () => void,
  text: (p: f.Point) => void,
  cancelDraft: () => void,
) {
  const element = c.upperCanvasEl;
  const erased = new Set<f.FabricObject>();
  let points: f.Point[] = [],
    delegated = false,
    multi = false,
    last = { x: 0, y: 0 },
    start = { x: 0, y: 0, distance: 1 },
    base: number[] = [];
  const owned = () =>
    ["pen", "pencil", "highlighter", "eraser", "grab", "text"].includes(
      settings().tool,
    );
  const point = (t: Touch) => {
    const b = element.getBoundingClientRect();
    return {
      x: ((t.clientX - b.left) * c.width) / b.width,
      y: ((t.clientY - b.top) * c.height) / b.height,
    };
  };
  const scene = (t: Touch) =>
    f.util.transformPoint(
      new f.Point(point(t).x, point(t).y),
      f.util.invertTransform(c.viewportTransform),
    );
  const pair = (touches: TouchList) => {
    const a = point(touches[0]),
      b = point(touches[1]);
    return {
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      distance: Math.hypot(a.x - b.x, a.y - b.y),
    };
  };
  const stop = (e: TouchEvent) => {
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  const cancelFabric = () => {
    const internal = c as any;
    if (
      internal._currentTransform?.target &&
      internal._currentTransform.original
    ) {
      internal._currentTransform.target.set(
        internal._currentTransform.original,
      );
      internal._currentTransform.target.setCoords();
    }
    internal._currentTransform = null;
    internal._groupSelector = null;
    internal._isCurrentlyDrawing = false;
    c.clearContext(c.contextTop);
  };
  function brush() {
    const s = settings();
    return {
      width:
        s.tool === "highlighter"
          ? Math.max(12, s.stroke)
          : s.tool === "pencil"
            ? Math.max(0.5, s.stroke * 0.45)
            : s.stroke,
      color: new f.Color(s.color)
        .setAlpha(
          s.tool === "highlighter"
            ? Math.min(0.3, s.opacity)
            : s.tool === "pencil"
              ? s.opacity * 0.7
              : s.opacity,
        )
        .toRgba(),
    };
  }
  function preview() {
    c.clearContext(c.contextTop);
    const ctx = c.contextTop,
      b = brush(),
      retina = c.getRetinaScaling();
    ctx.save();
    ctx.setTransform(retina, 0, 0, retina, 0, 0);
    ctx.transform(...c.viewportTransform);
    ctx.strokeStyle = b.color;
    ctx.lineWidth = b.width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    if (points.length === 1) ctx.lineTo(points[0].x + 0.01, points[0].y);
    ctx.stroke();
    ctx.restore();
  }
  function collect(t: Touch) {
    const o = c.findTarget(
      new MouseEvent("mousemove", { clientX: t.clientX, clientY: t.clientY }),
    );
    if (o) erased.add(o);
  }
  function down(e: TouchEvent) {
    if (e.touches.length >= 2) {
      stop(e);
      if (!multi) {
        multi = true;
        points = [];
        erased.clear();
        cancelFabric();
        cancelDraft();
        c.isDrawingMode = false;
        c.selection = false;
        base = [...c.viewportTransform];
        start = pair(e.touches);
      }
      return;
    }
    multi = false;
    delegated = !owned();
    if (delegated) return;
    stop(e);
    points = [];
    erased.clear();
    last = point(e.touches[0]);
    if (["pen", "pencil", "highlighter"].includes(settings().tool)) {
      points = [scene(e.touches[0])];
      preview();
    }
    if (settings().tool === "eraser") collect(e.touches[0]);
  }
  function move(e: TouchEvent) {
    if (multi) {
      stop(e);
      if (e.touches.length >= 2) {
        c.setViewportTransform(gestureViewport(base, start, pair(e.touches)));
        c.requestRenderAll();
      }
      return;
    }
    if (delegated || !e.touches.length) return;
    stop(e);
    const t = e.touches[0],
      mode = settings().tool;
    if (mode === "grab") {
      const p = point(t);
      c.relativePan(new f.Point(p.x - last.x, p.y - last.y));
      last = p;
    } else if (mode === "eraser") collect(t);
    else if (["pen", "pencil", "highlighter"].includes(mode)) {
      const p = scene(t),
        previous = points.at(-1);
      if (!previous || previous.distanceFrom(p) > 0.3) {
        points.push(p);
        preview();
      }
    }
  }
  function end(e: TouchEvent) {
    if (!multi && delegated) return;
    stop(e);
    if (e.touches.length) return;
    const wasMulti = multi;
    multi = false;
    if (wasMulti) {
      cancelFabric();
      if (delegated) (c as any)._onTouchEnd(e);
      c.isDrawingMode = ["pen", "pencil", "highlighter"].includes(
        settings().tool,
      );
      c.selection = settings().tool === "select";
    } else if (e.type !== "touchcancel") {
      const mode = settings().tool;
      if (points.length) {
        const b = brush();
        const path =
          points.map((p, i) => `${i ? "L" : "M"} ${p.x} ${p.y}`).join(" ") +
          (points.length === 1
            ? ` L ${points[0].x + 0.01} ${points[0].y}`
            : "");
        c.add(
          new f.Path(path, {
            fill: "",
            stroke: b.color,
            strokeWidth: b.width,
            strokeLineCap: "round",
            strokeLineJoin: "round",
            selectable: false,
            evented: false,
          }),
        );
      }
      if (mode === "eraser") erased.forEach((o) => c.remove(o));
      if (mode === "text" && e.changedTouches.length)
        text(scene(e.changedTouches[0]));
    }
    points = [];
    erased.clear();
    c.clearContext(c.contextTop);
    c.requestRenderAll();
    commit();
  }
  element.addEventListener("touchstart", down, {
    capture: true,
    passive: false,
  });
  element.addEventListener("touchmove", move, {
    capture: true,
    passive: false,
  });
  element.addEventListener("touchend", end, { capture: true, passive: false });
  element.addEventListener("touchcancel", end, {
    capture: true,
    passive: false,
  });
  return () => {
    element.removeEventListener("touchstart", down, true);
    element.removeEventListener("touchmove", move, true);
    element.removeEventListener("touchend", end, true);
    element.removeEventListener("touchcancel", end, true);
  };
}
