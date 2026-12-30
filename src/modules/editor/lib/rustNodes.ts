import { RUST_MAX_COORDINATE, type DiagramElement } from '@/core/scene';
import type { Component } from '@/shared/contracts/rust/Component';
import type { Node } from '@/shared/contracts/rust/Node';
import type { Place } from '@/shared/contracts/rust/Place';
import type { Device } from '@/shared/contracts/rust/Device';
import type { ParamArg } from '@/shared/contracts/rust/ParamArg';
import {
  DEPTH_MAX,
  COMPONENTS_MAX,
  PATH_MAX_CHARS,
  NAME_MAX_CHARS,
} from '@/shared/contracts/rust/constants';
import { createUuid } from '@/shared/lib/createUuid';
import { turn } from './rustGeometry';

export function placementFrame(elements: DiagramElement[], parent?: string) {
  const index = new Map(elements.map((e) => [e.key, e]));
  const owner = parent ? index.get(parent) : elements.find((e) => e.rustDrawing);
  if (!owner?.rustDrawing) throw new Error('Выберите компонент для вставки.');
  let frame = { ...owner.rustDrawing.place, rotation: owner.rustDrawing.place.rotation ?? 0 };
  let ancestor = index.get(owner.parentKey ?? '');
  while (ancestor?.rustDrawing) {
    const { x, y, rotation = 0 } = ancestor.rustDrawing.place;
    const p = turn(frame.x, frame.y, rotation);
    frame = { ...frame, x: x + p.x, y: y + p.y, rotation: frame.rotation + rotation };
    ancestor = index.get(ancestor.parentKey ?? '');
  }
  return { owner, frame };
}
export const payload = (node: Node) => ('component' in node ? node.component : node.instance);
export function findParent(root: Component, key: string): Component {
  const pending = [root];
  while (pending.length) {
    const c = pending.pop()!;
    if (c.key === key) return c;
    for (const n of c.children) if ('component' in n) pending.push(n.component);
  }
  throw new Error('Родитель не найден. Нельзя переместить компонент внутрь себя.');
}
export function validateTree(root: Component) {
  const seen = new Set<string>();
  function check(node: Node, depth: number) {
    const { key, place } = payload(node);
    if (seen.has(key) || depth > DEPTH_MAX || seen.size >= COMPONENTS_MAX)
      throw new Error('Проверьте ключи, глубину и число компонентов.');
    seen.add(key);
    if (
      [place.x, place.y, place.w, place.h, place.rotation ?? 0].some(
        (n) => !Number.isFinite(n) || Math.abs(n) > RUST_MAX_COORDINATE,
      ) ||
      place.w <= 0 ||
      place.h <= 0
    )
      throw new Error('Недопустимый размер или положение компонента.');
    if ('component' in node) for (const child of node.component.children) check(child, depth + 1);
  }
  check({ component: root }, 1);
}
export type NodeChange =
  | 'delete'
  | 'duplicate'
  | {
      place?: Partial<Place>;
      zIndex?: number;
      label?: string;
      device?: Device | null;
      args?: ParamArg[];
      parent?: string;
    };

export function insertNodeCopy(
  parent: Component,
  current: Node,
  offset: number | { x: number; y: number },
) {
  const copy = structuredClone(current);
  function rekey(node: Node) {
    payload(node).key = createUuid();
    if ('component' in node) node.component.children.forEach(rekey);
  }
  rekey(copy);
  const data = payload(copy);
  data.place.x += typeof offset === 'number' ? offset : offset.x;
  data.place.y += typeof offset === 'number' ? offset : offset.y;
  if ('component' in copy) copy.component.name += ' (копия)';
  parent.children.push(copy);
  return data.key;
}

// Положение дочернего узла задаётся в системе координат его родителя.
function worldPlace(
  c: Component,
  key: string,
  origin = { x: 0, y: 0, rotation: 0 },
): typeof origin | undefined {
  const offset = turn(c.place.x, c.place.y, origin.rotation);
  const world = {
    x: origin.x + offset.x,
    y: origin.y + offset.y,
    rotation: origin.rotation + (c.place.rotation ?? 0),
  };
  if (c.key === key) return world;
  for (const n of c.children)
    if ('component' in n) {
      const match = worldPlace(n.component, key, world);
      if (match) return match;
    }
}

export function changeNode(root: Component, parentKey: string, key: string, change: NodeChange) {
  const parent = findParent(root, parentKey);
  const index = parent.children.findIndex((n) => payload(n).key === key);
  const current = parent.children[index];
  if (!current) throw new Error('Вложенный компонент не найден.');
  if (change === 'delete') {
    parent.children.splice(index, 1);
    return;
  }
  if (change === 'duplicate') return insertNodeCopy(parent, current, 20);
  const data = payload(current);
  if (change.zIndex !== undefined) {
    if (
      !Number.isInteger(change.zIndex) ||
      change.zIndex < -2147483648 ||
      change.zIndex > 2147483647
    )
      throw Error('Введите целый номер слоя в диапазоне i32.');
    data.zIndex = change.zIndex;
  }
  if (change.place) data.place = { ...data.place, ...change.place };
  if (change.label !== undefined) {
    const name = change.label.trim();
    if (name.length > NAME_MAX_CHARS) throw new Error('Слишком длинное имя.');
    if ('component' in current) {
      if (!name) throw new Error('Введите имя компонента.');
      current.component.name = name;
    } else if (name) current.instance.label = name;
    else delete current.instance.label;
  }
  if (change.device === null) delete data.device;
  else if (change.device) {
    const path = 'absolute' in change.device ? change.device.absolute : change.device.relative;
    if (path.length > PATH_MAX_CHARS || path.split('.').some((p) => !p.trim() || p.trim() !== p))
      throw new Error('Проверьте путь устройства.');
    data.device = change.device;
  }
  if (change.args && 'instance' in current) current.instance.args = change.args;
  if (change.parent && change.parent !== parentKey) {
    const from = worldPlace(root, parentKey)!;
    if ('component' in current && worldPlace(current.component, change.parent))
      throw Error('Родитель не найден. Нельзя переместить компонент внутрь себя.');
    const dest = findParent(root, change.parent);
    const to = worldPlace(root, dest.key)!;
    const d = turn(data.place.x, data.place.y, from.rotation);
    const p = turn(from.x + d.x - to.x, from.y + d.y - to.y, -to.rotation);
    const rotation = ((data.place.rotation ?? 0) + from.rotation - to.rotation) % 360;
    data.place = {
      ...data.place,
      ...p,
      ...(rotation || data.place.rotation !== undefined ? { rotation } : {}),
    };
    parent.children.splice(index, 1);
    dest.children.push(current);
  }
  return data.key;
}
