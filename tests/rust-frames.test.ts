import { it, expect } from 'vitest';
import type { SceneDocument } from '@/shared/contracts/rust/SceneDocument';
import { readRustScene } from '@/core/project';
import { applyRustPositionEdits, collectRustPositionEdits } from '@/core/scene';
import { changeFrame, editFrameDrawing } from '@/modules/editor/lib/rustFrames';
import { useEditorStore as store } from '@/modules/editor/model/editorStore';
import { previewElements } from '@/modules/editor/model/rustFramePreview';
import { applyLoadedScene } from '@/modules/editor/model/editorStoreInternals';
import { editComponent, editRustProperty } from '@/modules/editor/model/editRustProperty';
import { runRustAction } from '@/modules/editor/model/rustCanvas';

const doc: SceneDocument = {
  v: 1,
  name: 'Линия',
  params: [],
  canvas: { w: 800, h: 600, background: '#ffffff' },
  root: {
    key: 'root',
    name: 'Корень',
    place: { x: 0, y: 0, w: 800, h: 600 },
    children: [],
    links: [],
    properties: [],
    internalTags: [],
    reactions: [],
    gestures: [],
    bindings: [],
    actions: [],
    frames: [{ key: 'stop', name: 'Стоп', overrides: [{ shape: 'rect', props: { x: 40 } }] }],
    drawing: [
      { key: 'rect', kind: 'rectangle', props: { x: 10, y: 15, w: 100, h: 60, color: '#223344' } },
    ],
  },
};
async function load(document = doc) {
  const entry = await readRustScene(
    { document, version: { versionNo: 7, kind: 'manual', createdAt: '2026-12-08T10:00:00Z' } },
    7,
    70,
  );
  store.setState({
    rustFrames: new Map(),
    currentProject: {
      id: 7,
      name: 'Проект',
      access: { edit: true, view: true, operate: false, level: 1 },
    },
    sceneSource: 'draft',
  });
  applyLoadedScene(entry.scene, 7, entry.elements);
  const id = entry.elements.find((e) => e.rustDrawing)!.key;
  const shape = entry.elements.find((e) => e.rustShape)!.key;
  store.setState({ selectedIds: [shape] });
  return {
    id,
    shape,
    changes: () => collectRustPositionEdits(document, entry.elements, store.getState().elements),
  };
}
it('разделяет состояния двух компонентов с одинаковыми локальными ключами кадров и фигур', async () => {
  const document = structuredClone(doc);
  const a = { ...structuredClone(doc.root), key: 'c1', name: 'Клапан' };
  const b = { ...structuredClone(doc.root), key: 'c2', name: 'Насос' };
  b.frames[0].name = 'Пауза';
  document.root.children = [{ component: a }, { component: b }];
  const { changes } = await load(document);
  const { elements } = store.getState();
  const owner = elements.find((e) => e.rustDrawing?.key === 'c1')!;
  const shape = elements.find((e) => e.rustShape?.component === 'c1')!;
  store.setState({
    selectedIds: [shape.key],
    editAllStates: true,
    rustFrames: new Map([[owner.key, 'stop']]),
  });
  expect(editRustProperty(shape.key, { style: { text: 'Привод' } })).toBe(true);
  const saved = applyRustPositionEdits(document, changes());
  expect(saved.root.children[0]).toMatchObject({
    component: { drawing: [{ props: { text: 'Привод' } }], frames: [{ name: 'Стоп' }] },
  });
  expect(saved.root.children[1]).toEqual({ component: b });
  expect(saved.root.frames).toEqual(doc.root.frames);
  expect(saved.root.drawing).toEqual(doc.root.drawing);
  await load();
  expect(store.getState().editAllStates).toBe(false);
});

it('применяет оформление и геометрию ко всем кадрам одной командой, сохраняет остальные отличия', async () => {
  const { id, shape, changes } = await load();
  editComponent(id, doc.root, (c) => ({
    ...c,
    frames: [
      ...c.frames,
      {
        key: 'on',
        name: 'Пуск',
        overrides: [{ shape: 'rect', props: { color: '#cccccc', x: 20, y: 90 } }],
      },
    ],
  }));
  store.setState({ rustFrames: new Map([[id, 'stop']]) });
  store.getState().setEditAllStates(true);
  const saved = () => applyRustPositionEdits(doc, changes()).root;
  expect(editRustProperty(shape, { style: { color: '#ff0000' } })).toBe(true);
  expect(saved().drawing[0].props.color).toBe('#ff0000');
  expect(saved().frames[1].overrides[0].props).toEqual({ x: 20, y: 90 });
  expect(runRustAction({ x: 85 })).toBe(true);
  expect(saved().drawing[0].props.x).toBe(85);
  expect(saved().frames.map((f) => f.overrides)).toEqual([
    [],
    [{ shape: 'rect', props: { y: 90 } }],
  ]);
  expect(runRustAction('undo')).toBe(true);
  expect(saved().frames[0].overrides[0].props.x).toBe(40);
  expect(saved().frames[1].overrides[0].props.x).toBe(20);
  expect(runRustAction('redo')).toBe(true);
  store.getState().setEditAllStates(false);
  expect(editRustProperty(shape, { style: { color: '#abcdef' } })).toBe(true);
  expect(saved().frames[0].overrides[0].props.color).toBe('#abcdef');
  expect(saved().drawing[0].props.color).toBe('#ff0000');
});

it('переключает кадр без записи в документ и историю, сохраняет только отличия', async () => {
  const { id, shape, changes } = await load();
  const history = store.temporal.getState().pastStates.length;
  const x = () => previewElements(store.getState()).find((e) => e.key === shape)?.x;
  expect(x()).toBe(10);
  store.setState({ rustFrames: new Map([[id, 'stop']]) });
  expect(x()).toBe(40);
  expect(changes()).toEqual([]);
  expect(store.temporal.getState().pastStates).toHaveLength(history);
  expect(editRustProperty(shape, { style: { color: '#ff0000' } })).toBe(true);
  expect(runRustAction({ x: 10, y: 55 })).toBe(true);
  const saved = applyRustPositionEdits(doc, changes());
  expect(saved.root.drawing).toEqual(doc.root.drawing);
  expect(saved.root.initialFrame).toBeUndefined();
  expect(saved.root.frames[0].overrides).toEqual([
    { shape: 'rect', props: { color: '#ff0000', y: 55 } },
  ]);
  expect(runRustAction('undo')).toBe(true);
  expect(x()).toBe(40);
  expect(runRustAction('redo')).toBe(true);
  expect(x()).toBe(10);
});
it('сохраняет отдельное изменение начального кадра и обнаруживает удаление на сервере', async () => {
  const { id, changes } = await load();
  editComponent(id, doc.root, (c) => changeFrame(c, { initial: 'stop' }));
  expect(applyRustPositionEdits(doc, changes()).root.initialFrame).toBe('stop');
  const remote = structuredClone(doc);
  remote.root.frames = [];
  expect(() => applyRustPositionEdits(remote, changes())).toThrow(/Кадры/);
});
it('не теряет чужие изменения при переименовании', async () => {
  const { id, changes } = await load();
  editComponent(id, doc.root, (c) => changeFrame(c, { rename: 'Пауза', key: 'stop' }));
  const remote = structuredClone(doc);
  remote.root.frames[0].overrides[0].props.x = 200;
  expect(() => applyRustPositionEdits(remote, changes())).toThrow(/Кадры/);
});
it('проверяет имена, сохраняет ключ при переименовании и очищает удалённый начальный кадр', () => {
  const c = changeFrame(doc.root, { add: 'Работа' });
  const key = c.frames[1].key;
  expect(() => changeFrame(c, { add: 'Работа' })).toThrow();
  expect(() => changeFrame(c, { rename: ' ', key })).toThrow();
  const initial = changeFrame(c, { initial: key });
  const renamed = changeFrame(initial, { rename: 'Включён', key });
  expect(renamed.frames[1].key).toBe(key);
  expect(changeFrame(renamed, { remove: key })).toEqual(doc.root);
});
it('сбрасывает отличия фигуры и не дублирует значения базы', () => {
  const reset = changeFrame(doc.root, { reset: 'stop', shape: 'rect' });
  expect(reset.frames[0].overrides).toEqual([]);
  const updatedBase = editFrameDrawing(doc.root, undefined, (c) => {
    c.drawing[0].props.x = 40;
    return c;
  });
  expect(updatedBase.frames[0].overrides).toEqual([]);
  expect(doc.root.drawing[0].props.x).toBe(10);
  expect(
    editFrameDrawing(doc.root, 'stop', (c) => {
      c.drawing[0].props.x = 10;
      return c;
    }),
  ).toEqual(reset);
});
