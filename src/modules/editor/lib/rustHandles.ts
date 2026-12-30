import { rustMirror, parseCurvePoints, GRID, type DiagramElement } from '@/core/scene';
import type { ShapeProps } from '@/shared/contracts/rust/ShapeProps';
import type { ShapeKind } from '@/shared/contracts/rust/ShapeKind';
import type { HandleBox } from './rustCanvasLayout';
import { rustPolygonPoints } from './rustAppearance';
import { linePoints } from './rustHit';
import { turn, type Box } from './rustGeometry';

type Point = { x: number; y: number };
export type HandleMode = 'nw' | 'ne' | 'sw' | 'size' | number;
export function handles(item: HandleBox, box: Box = item): Array<Point & { mode: HandleMode }> {
  const el = item.view;
  if (el.type === 'polygon' || el.type === 'curve' || el.type === 'line') {
    const points = el.type === 'polygon' ? rustPolygonPoints(el) : linePoints(el);
    const mirror = rustMirror(el);
    return Array.from({ length: Math.floor(points.length / 2) }, (_, i) => ({
      mode: i * 2,
      x: (item.offset?.x ?? 0) + (mirror?.x ?? 0) + points[i * 2] * (mirror?.sx ?? 1),
      y: (item.offset?.y ?? 0) + (mirror?.y ?? 0) + points[i * 2 + 1] * (mirror?.sy ?? 1),
    }));
  }
  return [
    { mode: 'nw', x: 0, y: 0 },
    { mode: 'ne', x: box.w, y: 0 },
    { mode: 'sw', x: 0, y: box.h },
    { mode: 'size', x: box.w, y: box.h },
  ];
}

export function resizeCorner(
  box: HandleBox,
  mode: Exclude<HandleMode, number>,
  p: Point,
  step: number,
) {
  const left = mode === 'nw' || mode === 'sw',
    top = mode === 'nw' || mode === 'ne';
  const size = (n: number) => Math.max(1, Math.round(n / step) * step);
  let w = box.w === 0 ? 0 : size(left ? box.w - p.x : p.x);
  let h = box.h === 0 ? 0 : size(top ? box.h - p.y : p.y);
  if (box.round) w = h = Math.abs(w - box.w) >= Math.abs(h - box.h) ? w : h;
  if (mode === 'size') return { w, h };
  const delta = turn(left ? box.w - w : 0, top ? box.h - h : 0, box.rotation - box.parentAngle);
  return { x: box.localX + delta.x, y: box.localY + delta.y, w, h };
}

export function vertexDelta(box: HandleBox, start: Point, end: Point, precise: boolean) {
  const d = turn(end.x - start.x, end.y - start.y, -box.rotation);
  const mirror = rustMirror(box.view);
  const step = precise ? 1 : GRID;
  return {
    x: Math.round(d.x / step) * step * (mirror?.sx ?? 1),
    y: Math.round(d.y / step) * step * (mirror?.sy ?? 1),
  };
}

export function vertexPatch(kind: ShapeKind, p: ShapeProps, index: number, d: Point): ShapeProps {
  const check = (v: number) => {
    if (!Number.isFinite(v) || Math.abs(v) > 1e7)
      throw Error('Точка за пределами допустимых координат.');
    return v;
  };
  if (kind === 'line') {
    const x = p.x ?? 0,
      y = p.y ?? 0;
    return index === 0
      ? { x1: check((p.x1 ?? x) + d.x), y1: check((p.y1 ?? y) + d.y) }
      : { x2: check((p.x2 ?? x + 80) + d.x), y2: check((p.y2 ?? y) + d.y) };
  }
  const points = [...(kind === 'polygon' ? rustPolygonPoints(p) : parseCurvePoints(p.points))];
  if (index + 1 >= points.length) throw Error('В текущем состоянии нет такой вершины.');
  points[index] = check(points[index] + d.x);
  points[index + 1] = check(points[index + 1] + d.y);
  return { points };
}

export function vertexPreview(box: HandleBox, index: number, d: Point): HandleBox {
  const view = box.view;
  if (view.type !== 'line' && view.type !== 'curve' && view.type !== 'polygon') return box;
  const { x, y, x1, y1, x2, y2, w, h, sides, radius, points } = view;
  const patch = vertexPatch(
    view.type,
    { x, y, x1, y1, x2, y2, w, h, sides, radius, points },
    index,
    d,
  );
  return { ...box, view: { ...view, ...patch } as DiagramElement };
}
