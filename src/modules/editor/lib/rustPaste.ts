import { snap, type DiagramElement } from '@/core/scene';
import { canvasScope, localPoint } from './rustCanvasLayout';
import { bounds, drawingGeometry, turn } from './rustGeometry';
import type { copyDrawing } from './rustDrawingActions';
import type { Component } from '@/shared/contracts/rust/Component';

export type Cursor = { x: number; y: number };

export function centered(
  point: Cursor,
  box: { x: number; y: number; w: number; h: number; rotation?: number },
) {
  const center = turn(box.w / 2, box.h / 2, box.rotation ?? 0);
  // Привязываем начало копии в координатах родителя, как при создании из палитры.
  return { x: snap(point.x - center.x) - box.x, y: snap(point.y - center.y) - box.y };
}

// Вставляем в исходного родителя. Одинаковая дельта для всех кадров
// сохраняет взаимные смещения, включая отличия от базового рисунка.
export function pasteDelta(
  elements: DiagramElement[],
  id: string,
  copy: ReturnType<typeof copyDrawing>,
  cursor: Cursor,
) {
  const c = elements.find((e) => e.key === id)?.rustDrawing;
  if (!c) throw Error('Не найден исходный компонент.');
  const group = copy.shapes.find((s) => s.key === copy.keys[0])?.parent;
  const key = group ? id + '/drawing/' + group : id;
  const { container, scene } = canvasScope(elements, key);
  const parent = container ?? (scene?.key === key ? scene : undefined);
  if (!parent) throw Error('Исходная группа скрыта или удалена.');
  const p = localPoint(parent, cursor);
  if (group) {
    const { boxes } = drawingGeometry(c);
    const origin = boxes.get(group)!;
    p.x += origin.x;
    p.y += origin.y;
  }
  const snapshot: Component = { ...c, drawing: copy.shapes, frames: copy.frames };
  const { boxes } = drawingGeometry(snapshot);
  const roots = copy.keys.map((key) => boxes.get(key)!);
  return centered(p, roots.length === 1 ? roots[0] : bounds(roots));
}
