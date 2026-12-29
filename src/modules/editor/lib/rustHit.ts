import {
  circleRadius,
  GRID,
  measureText,
  parseCurvePoints,
  rustMirror,
  type LeafElement,
} from '@/core/scene';
import type { HandleBox } from './rustCanvasLayout';
import { rustPolygonPoints } from './rustAppearance';
import { turn } from './rustGeometry';

type Point = { x: number; y: number };

export function arcPath(el: LeafElement) {
  const r = Math.max(GRID, el.radius ?? (el.w || 2 * GRID) / 2);
  const inner = Math.min(r, Math.max(0, el.innerRadius ?? 0));
  const a = ((el.rotate ?? 0) * Math.PI) / 180;
  const degrees = (((el.angle ?? 90) % 360) + 360) % 360 || 360;
  const b = a + (degrees * Math.PI) / 180;
  const point = (radius: number, t: number) =>
    [r + radius * Math.cos(t), r + radius * Math.sin(t)].join(' ');
  const segment = (radius: number, reverse: boolean) => {
    const cmd = 'A' + radius + ' ' + radius + ' 0 0 ' + (reverse ? 0 : 1) + ' ';
    return cmd + point(radius, (a + b) / 2) + cmd + point(radius, reverse ? a : b);
  };
  let d = 'M' + point(r, a) + segment(r, false);
  if (inner) d += 'L' + point(inner, b) + segment(inner, true) + 'Z';
  else if (el.arcClosed && degrees !== 360) d += 'L' + r + ' ' + r + 'Z';
  return d;
}

export function linePoints(el: LeafElement) {
  return el.type === 'curve'
    ? parseCurvePoints(el.points)
    : [
        (el.x1 ?? el.x) - el.x,
        (el.y1 ?? el.y) - el.y,
        (el.x2 ?? el.x + 80) - el.x,
        (el.y2 ?? el.y) - el.y,
      ];
}

export function linePath(el: LeafElement, p: number[]) {
  return 'M' + p.slice(0, 2).join(' ') + (el.type === 'curve' ? 'C' : 'L') + p.slice(2).join(' ');
}

export function arrowPoints(el: LeafElement, p: number[], reverse = false) {
  const end = reverse ? 0 : p.length - 2;
  const before = reverse ? 2 : p.length - 4;
  const angle = (Math.atan2(p[end + 1] - p[before + 1], p[end] - p[before]) * 180) / Math.PI;
  const length = Math.max(8, (el.strokeWidth || 2) * 2.5),
    half = Math.max(7, (el.strokeWidth || 2) * 2.2) / 2;

  const a = turn(-length, half, angle),
    b = turn(-length, -half, angle);
  const x = p[end],
    y = p[end + 1];
  return [x, y, x + a.x, y + a.y, x + b.x, y + b.y];
}

function segment(p: Point, x: number, y: number, u: number, v: number, tolerance: number) {
  const dx = u - x,
    dy = v - y;
  const t = Math.max(0, Math.min(1, ((p.x - x) * dx + (p.y - y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - x - t * dx, p.y - y - t * dy) <= tolerance;
}

function polygon(points: number[], p: Point, edge: number) {
  let inside = false;
  for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
    const x = points[i],
      y = points[i + 1],
      u = points[j],
      v = points[j + 1];
    if (segment(p, x, y, u, v, edge)) return true;
    if (y > p.y !== v > p.y && p.x < ((u - x) * (p.y - y)) / (v - y) + x) inside = !inside;
  }
  return inside;
}

// Один контекст для геометрических запросов. Пиксели холста не читаются.
let context: CanvasRenderingContext2D | null | undefined;
const paths = new WeakMap<LeafElement, Path2D>();
function pathHit(el: LeafElement, p: Point, pad: number, closed: boolean) {
  if (typeof Path2D === 'undefined') return false;
  context ??= document.createElement('canvas').getContext('2d');
  if (!context) return false;
  let path = paths.get(el);
  if (!path) {
    path = new Path2D(
      el.type === 'arc' ? arcPath(el) : el.type === 'curve' ? linePath(el, linePoints(el)) : el.d,
    );
    paths.set(el, path);
  }
  context.lineWidth = pad * 2;
  context.lineCap = 'round';
  return (
    (closed && context.isPointInPath(path, p.x, p.y)) || context.isPointInStroke(path, p.x, p.y)
  );
}

function leafHit(el: LeafElement, p: Point, pad: number) {
  const edge = (el.strokeWidth ?? 0) / 2;
  const tolerance = Math.max(pad, edge);
  if (el.type === 'circle') {
    const r = circleRadius(el.radius, el.w);
    return Math.hypot(p.x - r, p.y - r) <= r + edge;
  }
  if (el.type === 'polygon') return polygon(rustPolygonPoints(el), p, edge);
  if (el.type === 'arc')
    return pathHit(el, p, tolerance, !!(el.innerRadius || el.arcClosed || el.angle === 360));
  if (el.type === 'path' && el.d) return pathHit(el, p, tolerance, /[zZ]/.test(el.d));
  if (el.type === 'line' || el.type === 'curve') {
    const a = linePoints(el);
    return (
      (el.type === 'line'
        ? segment(p, a[0], a[1], a[2], a[3], tolerance)
        : pathHit(el, p, tolerance, false)) ||
      !!(el.arrowStart && polygon(arrowPoints(el, a, true), p, edge)) ||
      !!(el.arrowEnd && polygon(arrowPoints(el, a), p, edge))
    );
  }
  const text = el.type === 'text';
  const { w, h } = text ? measureText(el) : { w: el.w || 80, h: el.h || 40 };
  const { x, y } = !text && el.rotate ? turn(p.x, p.y, -el.rotate) : p;
  if (x < -edge || y < -edge || x > w + edge || y > h + edge) return false;
  const rx = Math.min(w / 2, el.rx ?? (el.type === 'gauge' ? 6 : 0)),
    ry = Math.min(h / 2, el.ry ?? rx);
  if (!rx || !ry || text) return true;
  return (
    Math.hypot(
      Math.max(0, rx - Math.min(x, w - x)) / (rx + edge),
      Math.max(0, ry - Math.min(y, h - y)) / (ry + edge),
    ) <= 1
  );
}

// Внутри экземпляра шаблона применяем обратное масштабирование до перехода к детям.
function hitLocal(box: HandleBox, p: Point, pad: number, showText: boolean): boolean {
  const el = box.view;
  if (el.type === 'text' && !showText) return false;
  // Сначала отсекаем далёкие точки, не обходя все вершины при каждом движении мыши.
  if (el.type === 'polygon' || el.type === 'curve' || el.type === 'line') {
    const margin = Math.max(
      pad,
      (el.strokeWidth ?? 0) / 2,
      el.arrowStart || el.arrowEnd ? Math.max(10, (el.strokeWidth || 2) * 3) : 0,
    );
    const x = p.x + (box.offset?.x ?? 0),
      y = p.y + (box.offset?.y ?? 0);
    if (x < -margin || x > box.w + margin || y < -margin || y > box.h + margin) return false;
  }
  const mirror = rustMirror(el);
  if (mirror) p = { x: (p.x - mirror.x) * mirror.sx, y: (p.y - mirror.y) * mirror.sy };
  if (el.type !== 'group') return leafHit(el as LeafElement, p, pad);
  if (!box.parts?.length) return p.x >= 0 && p.x <= box.w && p.y >= 0 && p.y <= box.h;
  const tr = 'groupTransform' in el ? el.groupTransform : undefined;
  const sx = tr?.scaleX || 1,
    sy = tr?.scaleY || 1;
  return box.parts.some((child) => {
    const local = turn(
      p.x / sx - child.view.x,
      p.y / sy - child.view.y,
      child.parentAngle - child.rotation,
    );
    return hitLocal(child, local, pad / Math.min(sx, sy), showText);
  });
}
export function hitOutline(box: HandleBox, p: Point, zoom: number) {
  return hitLocal(
    box,
    { x: p.x - (box.offset?.x ?? 0), y: p.y - (box.offset?.y ?? 0) },
    4 / zoom,
    !!box.textOnly,
  );
}
