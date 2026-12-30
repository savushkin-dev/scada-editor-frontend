import { changeCommon } from '@/modules/editor/model/rustSelectionEdit';
import { vertexPatch } from '@/modules/editor/lib/rustHandles';
import { afterEach, it, expect, vi } from 'vitest';
import { readRustScene } from '@/core/project';
import {
  renderRustScene,
  templateParams,
  collectRustPositionEdits,
  applyRustPositionEdits,
  treeRoot,
} from '@/core/scene';
import type { SceneDocument } from '@/shared/contracts/rust/SceneDocument';
import type { TemplateDocument } from '@/shared/contracts/rust/TemplateDocument';
import { useEditorStore as store } from '@/modules/editor/model/editorStore';
import { applyLoadedScene } from '@/modules/editor/model/editorStoreInternals';
import { editRustNode, placeRustNode } from '@/modules/editor/model/rustNodes';
import { runRustAction as act } from '@/modules/editor/model/rustCanvas';
import { placeRustShape } from '@/modules/editor/model/placeRustShape';
import { editRustProperty } from '@/modules/editor/model/editRustProperty';
import { enterRustGroup, leaveRustGroup } from '@/modules/editor/model/rustGroup';
import {
  canvasLayout,
  canvasScope,
  hitBox,
  dragChange,
  containsPoint,
} from '@/modules/editor/lib/rustCanvasLayout';
import { changeNode, validateTree } from '@/modules/editor/lib/rustNodes';
const place = { x: 0, y: 0, w: 800, h: 600 };
const document: SceneDocument = {
  v: 1,
  name: 'Линия',
  params: [],
  canvas: { w: 800, h: 600 },
  root: {
    key: 'root',
    name: 'Корень',
    place,
    children: [],
    links: [],
    properties: [],
    internalTags: [],
    reactions: [],
    actions: [],
    gestures: [],
    bindings: [],
    frames: [],
    drawing: [],
  },
};
const ref = { id: 8, version: 3 };
const template: TemplateDocument = {
  v: 1,
  name: 'Насос',
  params: [
    {
      name: 'rate',
      label: 'Расход',
      key: 'p',
      target: { kind: 'tagDefault', component: 'root', tag: 'tag' },
    },
  ],
  root: {
    ...document.root,
    place: { ...place, w: 120, h: 80 },
    internalTags: [
      {
        key: 'tag',
        name: 'rate',
        valueType: 'int',
        default: 7,
        storage: { kind: 'transient' },
        writers: [{ kind: 'operator', level: 2 }],
      },
    ],
    drawing: [{ kind: 'text', key: 's', props: { text: '{rate}' } }],
  },
};
const version = { versionNo: 7 };
async function open() {
  const entry = await readRustScene({ document, version }, 1, 2);
  store.setState({
    currentProject: {
      id: 1,
      name: 'Проект',
      access: { edit: true, operate: false, view: true, level: 1 },
    },
    sceneSource: 'draft',
  });
  applyLoadedScene(entry.scene, 7, entry.elements);
  store.temporal.getState().clear();
  return entry;
}
it('Ctrl+C хранит снимок компонента с дочерними узлами после удаления оригинала', async () => {
  const { scene } = await open();
  await placeRustNode(scene, 'component', { x: 40, y: 80 });
  const id = selected();
  await placeRustNode(scene, 'component', { x: 60, y: 90 }, id);
  const child = selected();
  await placeRustShape(scene, 'rectangle', 90, 110, child);
  expect(act('copy', [id])).toBe(true);
  expect(act('delete', [id])).toBe(true);
  expect(act('paste')).toBe(true);
  expect(selected()).not.toBe(id);
  expect(act('paste')).toBe(true);
  const copies = treeRoot(current()).children;
  expect(copies).toHaveLength(2);
  expect(copies[0]).toMatchObject({
    component: { children: [{ component: { drawing: [{ kind: 'rectangle' }] } }] },
  });
  validateTree(treeRoot(current()));
  expect(act('undo')).toBe(true);
  expect(treeRoot(current()).children).toHaveLength(1);
});
const current = () => store.getState().elements;
const selected = () => store.getState().selectedIds[0];
afterEach(() => {
  vi.unstubAllGlobals();
  store.setState({ scene: null, elements: [], selectedIds: [], isSaving: false });
});
it('сохраняет правки фигур до и после поворота родителя, удаляет и возвращает поддерево', async () => {
  const { scene, elements } = await open();
  expect(await placeRustNode(scene, 'component', { x: 200, y: 100 })).toBe(true);
  const id = selected();
  expect(editRustNode(id, { place: { rotation: 90 }, label: 'Бак' })).toBe(true);
  expect(await placeRustShape(scene, 'rectangle', 160, 120, id)).toBe(true);
  expect(editRustProperty(selected(), { style: { color: 'red' } })).toBe(true);
  expect(await placeRustNode(scene, 'component', { x: 100, y: 160 }, id)).toBe(true);
  const inner = selected();
  expect(editRustNode(inner, { label: 'Труба', device: { relative: 'Pipe' } })).toBe(true);
  expect(await placeRustShape(scene, 'circle', 80, 200, inner)).toBe(true);
  const changes = collectRustPositionEdits(document, elements, current());
  const saved = applyRustPositionEdits(document, changes);
  expect(saved.root.children[0]).toMatchObject({
    component: {
      name: 'Бак',
      drawing: [{ props: { color: 'red', x: 20, y: 40 } }],
      children: [
        {
          component: {
            name: 'Труба',
            device: { relative: 'Pipe' },
            place: { x: 60, y: 100 },
            drawing: [{ props: { x: 40, y: 20 } }],
          },
        },
      ],
    },
  });
  expect(document.root.children).toEqual([]);
  expect(act('delete', [id])).toBe(true);
  expect(treeRoot(current()).children).toHaveLength(0);
  expect(act('undo')).toBe(true);
  expect(treeRoot(current())).toEqual(saved.root);
  const fresh = await renderRustScene(saved, 2, vi.fn());

  expect(applyRustPositionEdits(saved, collectRustPositionEdits(saved, fresh, current()))).toEqual(
    saved,
  );
});
it('выбирает целое поддерево, входит по одному уровню и переносит в координатах родителя', async () => {
  const { scene, elements } = await open();
  await placeRustNode(scene, 'component', { x: 200, y: 100 });
  const outer = selected();
  editRustNode(outer, { place: { rotation: 90, w: 50, h: 50 } });
  await placeRustNode(scene, 'component', { x: 100, y: 160 }, outer);
  const inner = selected();
  await placeRustShape(scene, 'rectangle', 80, 200, inner);
  const shape = selected();
  const scope = () => canvasScope(current(), store.getState().activeGroupKey);
  const point = { x: 70, y: 210 };
  const hit = () => hitBox(scope().boxes, [], point, 1)?.box;
  expect(store.getState().activeGroupKey).toBe(inner);
  expect(hit()?.key).toBe(shape);
  leaveRustGroup();
  expect(selected()).toBe(inner);
  expect(store.getState().activeGroupKey).toBe(outer);
  expect(containsPoint(scope().container!, point)).toBe(true);
  expect(containsPoint(scope().container!, { x: 500, y: 500 })).toBe(false);
  leaveRustGroup();
  expect(selected()).toBe(outer);
  expect(store.getState().activeGroupKey).toBeNull();
  expect(scope().boxes.map((b) => b.key)).toEqual([outer]);
  expect(hit()?.key).toBe(outer);
  enterRustGroup(inner);
  expect(store.getState().activeGroupKey).toBeNull();
  const before = current();
  enterRustGroup(outer);
  expect(hit()?.key).toBe(inner);
  enterRustGroup(inner);
  expect(hit()?.key).toBe(shape);
  leaveRustGroup();
  expect(current()).toBe(before);
  const box = hit()!;
  const child = before.find((e) => e.key === inner)!.rustDrawing!;
  expect(act(dragChange(box, 'move', point, { x: 50, y: 250 }, true))).toBe(true);
  const saved = applyRustPositionEdits(
    document,
    collectRustPositionEdits(document, elements, current()),
  );
  expect(saved.root.children[0]).toMatchObject({
    component: {
      place: { x: 200, y: 100 },
      children: [{ component: { ...child, place: { ...child.place, x: 100, y: 120 } } }],
    },
  });
  expect(store.getState().activeGroupKey).toBe(outer);
  expect(act('undo')).toBe(true);
  expect(treeRoot(current())).toEqual(treeRoot(before));
});
it('вставляет экземпляр с исходной версией и параметрами после удаления', async () => {
  const { scene } = await open();
  const get = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ version: { versionNo: 3 }, document: template }));
  vi.stubGlobal('fetch', get);
  expect(await placeRustNode(scene, ref, { x: 20, y: 20 })).toBe(true);
  const first = selected();
  expect(editRustNode(first, { args: [{ param: 'rate', value: 0 }] })).toBe(true);
  expect(act('copy')).toBe(true);
  expect(act('delete')).toBe(true);
  expect(act('paste')).toBe(true);
  expect(selected()).not.toBe(first);
  expect(treeRoot(current()).children[0]).toMatchObject({
    instance: { template: ref, args: [{ param: 'rate', value: 0 }] },
  });
  expect(current().some((e) => e.type === 'text' && 'text' in e && e.text === '0')).toBe(true);
  expect(get).toHaveBeenCalledTimes(1);
});

it('изолирует параметры экземпляров, не разворачивает шаблон в PUT', async () => {
  const { scene, elements } = await open();
  const get = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ version: { versionNo: 3 }, document: template }));
  vi.stubGlobal('fetch', get);
  expect(await placeRustNode(scene, ref, { x: 20, y: 20 })).toBe(true);
  const first = selected();
  expect(await placeRustNode(scene, ref, { x: 300, y: 20 })).toBe(true);
  expect(get).toHaveBeenCalledTimes(1);
  expect(templateParams(template)[0]).toMatchObject({ name: 'rate', type: 'int', value: 7 });
  expect(
    editRustNode(first, { place: { w: 240 }, label: 'А', args: [{ param: 'rate', value: 0 }] }),
  ).toBe(true);
  expect(canvasLayout(current())).toHaveLength(2);
  enterRustGroup(first);
  expect(store.getState().activeGroupKey).toBeNull();
  expect(
    current()
      .filter((e) => e.type === 'text')
      .map((e) => 'text' in e && e.text),
  ).toEqual(['0', '7']);
  expect(current().some((e) => e.rustShape)).toBe(false);
  const saved = applyRustPositionEdits(
    document,
    collectRustPositionEdits(document, elements, current()),
  );
  expect(saved.root.children[0]).toMatchObject({
    instance: { template: ref, place: { w: 240 }, label: 'А', args: [{ param: 'rate', value: 0 }] },
  });
  expect(JSON.stringify(saved)).not.toContain('internalTags":[{');
  expect(template.root.internalTags[0].default).toBe(7);
});
it('переносит узел в другой компонент, не допускает циклы, дублирует с новыми ключами', async () => {
  const { scene } = await open();
  await placeRustNode(scene, 'component', { x: 20, y: 20 });
  const first = selected(),
    key = current().find((e) => e.key === first)!.rustDrawing!.key;
  await placeRustNode(scene, 'component', { x: 300, y: 20 });
  expect(editRustNode(selected(), { parent: key })).toBe(true);
  const child = current().find((e) => e.key === selected())!.rustDrawing!.key;
  expect(() =>
    changeNode(structuredClone(treeRoot(current())), 'root', key, { parent: child }),
  ).toThrow();
  expect(act('duplicate', [first])).toBe(true);
  const root = treeRoot(current());
  expect(root.children).toHaveLength(2);
  validateTree(root);
});
it('визуал выбранного компонента меняет только его рисунок и слой', async () => {
  const { scene, elements } = await open();
  await placeRustShape(scene, 'rectangle', 20, 20);
  const outside = selected();
  await placeRustNode(scene, 'component', { x: 200, y: 120 });
  const owner = selected();
  await placeRustShape(scene, 'rectangle', 240, 160, owner);
  const inside = selected();
  store.getState().select(owner);
  const edit = { style: { opacity: 0.4 } };
  expect(editRustProperty(outside, edit, owner)).toBe(false);
  expect(editRustProperty(inside, edit)).toBe(false);
  expect(editRustProperty(inside, edit, owner)).toBe(true);
  expect(editRustNode(owner, { zIndex: 1.5 })).toBe(false);
  expect(editRustNode(owner, { zIndex: -3 })).toBe(true);
  expect(selected()).toBe(owner);
  const saved = applyRustPositionEdits(
    document,
    collectRustPositionEdits(document, elements, current()),
  );
  expect(saved.root.children[0]).toMatchObject({
    component: { zIndex: -3, drawing: [{ props: { opacity: 0.4 } }] },
  });
  expect(saved.root.drawing[0].props.opacity).not.toBe(0.4);
  store.setState({ sceneSource: 'release' });
  expect(editRustProperty(inside, { style: { opacity: 1 } }, owner)).toBe(false);
});
it('не перезаписывает поддерево при параллельной правке', async () => {
  const { scene, elements } = await open();
  await placeRustNode(scene, 'component', { x: 20, y: 20 });
  const changes = collectRustPositionEdits(document, elements, current());
  const latest = structuredClone(document);
  latest.root.children.push({ instance: { template: ref, key: 'other', place, args: [] } });
  expect(() => applyRustPositionEdits(latest, changes)).toThrow(/компоненты/);
});
it('не меняет схему после ухода из редактора или во время сохранения', async () => {
  const { scene } = await open();
  store.setState({ isSaving: true });
  expect(await placeRustNode(scene, 'component', { x: 0, y: 0 })).toBe(false);
  store.setState({ isSaving: false });
  vi.stubGlobal('fetch', async () => {
    store.setState({ scene: null });
    return Response.json({ version: { versionNo: 3 }, document: template });
  });
  expect(await placeRustNode(scene, ref, { x: 0, y: 0 })).toBe(false);
  expect(treeRoot(current()).children).toHaveLength(0);
});
it('сохраняет положение и угол при переносе между повёрнутыми уровнями', async () => {
  const { scene } = await open();
  await placeRustNode(scene, 'component', { x: 200, y: 100 });
  const a = selected();
  editRustNode(a, { place: { rotation: 90 } });
  await placeRustNode(scene, 'component', { x: 160, y: 120 }, a);
  const b = selected();
  editRustNode(b, { place: { rotation: 30 } });
  const key = current().find((e) => e.key === b)!.rustDrawing!.key;
  await placeRustNode(scene, 'component', { x: 360, y: 240 });
  const before = canvasLayout(current()).find((e) => e.key === selected())!;
  expect(editRustNode(selected(), { parent: key })).toBe(true);
  const after = canvasLayout(current(), b).find((e) => e.key === selected())!;
  expect(after.x).toBeCloseTo(before.x);
  expect(after.y).toBeCloseTo(before.y);
  expect(after.rotation).toBeCloseTo(before.rotation);
});
it('применяет общую правку только к выделению и сохраняет порядок слоёв', async () => {
  const { scene, elements } = await open();
  await placeRustShape(scene, 'rectangle', 20, 20);
  const a = selected();
  await placeRustShape(scene, 'polygon', 20, 20);
  const b = selected();
  await placeRustShape(scene, 'rectangle', 300, 300);
  const shapes = () => treeRoot(current()).drawing;
  const original = structuredClone(shapes());
  expect(original.map((s) => s.props.color)).toEqual(Array(3).fill('transparent'));
  store.getState().selectMultiple([a, b]);
  expect(changeCommon([a, b], 'color', '#112233')).toBe(true);
  expect(shapes().map((s) => s.props.color)).toEqual(['#112233', '#112233', 'transparent']);
  expect(act('undo')).toBe(true);
  expect(shapes()).toEqual(original);
  store.getState().selectMultiple([a]);
  expect(changeCommon([a], 'zIndex', 12)).toBe(true);
  const saved = applyRustPositionEdits(
    document,
    collectRustPositionEdits(document, elements, current()),
  );
  expect(saved.root.drawing[0].props.zIndex).toBe(12);
  expect(saved.root.drawing[1]).toEqual(original[1]);
});
it('привязывает вставку к сетке у указателя и сохраняет противоположный угол при растяжении', async () => {
  const { scene } = await open();
  await placeRustShape(scene, 'rectangle', 20, 20);
  expect(act('copy')).toBe(true);
  expect(act('paste', undefined, { x: 307, y: 256 })).toBe(true);
  const box = canvasLayout(current()).find((e) => e.key === selected())!;
  expect(box.x + box.w / 2).toBeCloseTo(300);
  expect(box.y + box.h / 2).toBeCloseTo(260);
  const delta = dragChange(box, 'nw', box, { x: box.x - 10, y: box.y - 15 }, true);
  expect(act(delta)).toBe(true);
  const after = canvasLayout(current()).find((e) => e.key === selected())!;
  expect(after.x + after.w).toBeCloseTo(box.x + box.w);
  expect(after.y + after.h).toBeCloseTo(box.y + box.h);
  expect(after.w).toBe(box.w + 10);
});
it('при вставке округляет координаты компонента, даже если его высота нечётна в клетках', async () => {
  const { scene } = await open();
  await placeRustNode(scene, 'component', { x: 20, y: 20 });
  expect(act('copy')).toBe(true);
  expect(act('paste', undefined, { x: 307, y: 256 })).toBe(true);
  const box = canvasLayout(current()).find((e) => e.key === selected())!;
  expect(box).toMatchObject({ x: 200, y: 180, w: 200, h: 140 });
});
it.each([3, 6])('двигает только одну из %i вершин', (sides) => {
  const points = Array.from({ length: 2 * sides }, (_, i) => 10 * i);
  const patch = vertexPatch('polygon', { points, sides }, 2, { x: 12, y: -7 });
  expect(patch.points).toEqual([0, 10, 32, 23, ...points.slice(4)]);
});
