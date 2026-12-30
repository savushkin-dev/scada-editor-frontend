import { getRenderedElement, sortByZIndex, type DiagramElement } from '@/core/scene';
import { handles, resizeCorner, type HandleMode } from './rustHandles';
import { hitOutline } from './rustHit';
import { bounds, measuredBox, turn, type Box } from './rustGeometry';
type Point = { x: number; y: number };
export type HandleBox = Box & {
  key: string;
  parentAngle: number;
  localX: number;
  localY: number;
  parent: string | null;
  round: boolean;
  node?: boolean;
  offset?: Point;
  parts?: HandleBox[];
  view: DiagramElement;
  textOnly: boolean;
};
export const localPoint = (box: Box, p: Point) => turn(p.x - box.x, p.y - box.y, -box.rotation);

export function canvasLayout(elements: DiagramElement[], activeGroupKey: string | null = null) {
  return canvasScope(elements, activeGroupKey).boxes;
}

// Только прямые дети открытого контейнера доступны для выбора. У закрытого
// учитываем и выступающие части рисунка, но возвращаем ключ самого контейнера.
export function canvasScope(elements: DiagramElement[], activeGroupKey: string | null) {
  const index = new Map(elements.map((e) => [e.key, e]));
  const root = elements.find((e) => e.rustDrawing);
  let container: HandleBox | undefined;
  function visit(el: DiagramElement, origin: Point, angle: number): HandleBox | undefined {
    const view = getRenderedElement(el);
    if (view.visible === false) return;
    const measured = measuredBox(view);
    const localX = measured?.x ?? view.x,
      localY = measured?.y ?? view.y;
    const delta = turn(localX, localY, angle);
    const x = origin.x + delta.x,
      y = origin.y + delta.y;
    const rotation =
      angle +
      ('groupTransform' in view ? (view.groupTransform?.rotation ?? 0) : (view.rustRotation ?? 0));
    const node = !!el.rustInstance || !!el.rustDrawing;
    const box: HandleBox = {
      key: el.key,
      view,
      textOnly: view.type === 'text',
      node,
      parent: el.parentKey,
      localX,
      localY,
      offset: measured && turn(view.x - localX, view.y - localY, -measured.rotation),
      x,
      y,
      rotation,
      parentAngle: angle,
      w: measured?.w ?? (view.w || 80),
      h: measured?.h ?? Math.max(view.h || 40, 1),
      round: el.type === 'circle' || el.type === 'arc',
    };
    if (el.type === 'group') {
      if (el !== root && el.key === activeGroupKey) container = box;
      const children = [...el.composition, ...el.children]
        .map((key) => index.get(key))
        .filter((e): e is DiagramElement => !!e);
      box.parts = sortByZIndex(children)
        .map((child) => visit(child, { x, y }, rotation))
        .filter((b): b is HandleBox => !!b);
      box.textOnly = box.parts.length > 0 && box.parts.every((b) => b.textOnly);
    }
    return box;
  }
  const scene = root && visit(root, { x: 0, y: 0 }, 0);
  return { boxes: (container ?? scene)?.parts ?? [], container, scene };
}
export function containsPoint(box: HandleBox, point: Point, pad = 0): boolean {
  const p = localPoint(box, point);
  return (
    (p.x >= -pad && p.y >= -pad && p.x <= box.w + pad && p.y <= box.h + pad) ||
    !!box.parts?.some((part) => containsPoint(part, point, pad))
  );
}
export function hitBox(items: HandleBox[], selected: string[], point: Point, zoom: number) {
  const chosen = items.filter((item) => selected.includes(item.key));
  if (chosen.length === 1) {
    const box = chosen[0],
      p = localPoint(box, point);
    const handle = handles(box).find((h) => Math.hypot(p.x - h.x, p.y - h.y) * zoom <= 8);
    if (handle) return { box, mode: handle.mode };
    if (Math.hypot(p.x - box.w / 2, p.y + 26 / zoom) * zoom <= 10)
      return { box, mode: 'turn' } as const;
  }
  for (let i = items.length - 1; i >= 0; i--) {
    const box = items[i];
    if (hitOutline(box, localPoint(box, point), zoom)) return { box, mode: 'move' } as const;
  }
}
export function dragChange(
  box: HandleBox,
  mode: 'move' | HandleMode | 'turn',
  start: Point,
  point: Point,
  precise: boolean,
): Partial<Box> {
  const step = precise ? 1 : 20;
  const snap = (n: number) => Math.round(n / step) * step;
  if (mode === 'move') {
    const d = turn(point.x - start.x, point.y - start.y, -box.parentAngle);
    return { x: box.localX + snap(d.x), y: box.localY + snap(d.y) };
  }
  if (typeof mode === 'number') return {};
  if (mode !== 'turn') return resizeCorner(box, mode, localPoint(box, point), step);
  const angle = (p: Point) => (Math.atan2(p.y - box.y, p.x - box.x) * 180) / Math.PI;
  const rotation = box.rotation - box.parentAngle + angle(point) - angle(start);
  return { rotation: (Math.round(rotation / (precise ? 1 : 15)) * (precise ? 1 : 15)) % 360 };
}
export function selectionBox(boxes: HandleBox[]) {
  return bounds(
    boxes.map((b) => ({ ...b, x: b.localX, y: b.localY, rotation: b.rotation - b.parentAngle })),
  );
}
