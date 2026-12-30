import { centered, type Cursor } from '../lib/rustPaste';
import { changeLayer, type LayerAction } from '../lib/rustLayers';
import { emptyComponent, extractComponent, unpackComponent } from '../lib/rustComponentConversion';
import { toast } from 'sonner';
import { loadRustTemplate } from '@/core/project';
import {
  treeRoot,
  loadedTemplates,
  prepareTemplates,
  renderLoadedRustScene,
  snap,
  type SceneType,
} from '@/core/scene';
import type { TemplateRef } from '@/shared/contracts/rust/TemplateRef';
import { createUuid } from '@/shared/lib/createUuid';
import { turn } from '../lib/rustGeometry';
import {
  payload,
  insertNodeCopy,
  placementFrame,
  changeNode,
  findParent,
  validateTree,
  type NodeChange,
} from '../lib/rustNodes';
import { editorStore } from './editorStoreRef';
import { canEditRustDraft } from './rustEditAccess';

function snapshot(scene: SceneType) {
  const { elements } = editorStore().getState();
  const root = structuredClone(treeRoot(elements));
  const templates = loadedTemplates(elements);
  function commit(key?: string, shapes?: string[], preview?: string | null) {
    const store = editorStore();
    const state = store.getState();
    if (
      !canEditRustDraft() ||
      state.scene !== scene ||
      state.elements !== elements ||
      state.isSaving ||
      !scene.rustDocument
    )
      throw new Error('Схема изменилась. Повторите операцию.');
    validateTree(root);
    const next = renderLoadedRustScene({ ...scene.rustDocument, root }, scene.id, templates);
    // Перестроение дерева не должно сбрасывать ещё не сохранённый вид листа.
    next[0] = elements[0];
    const selected =
      key && next.find((e) => e.rustDrawing?.key === key || e.rustInstance?.key === key);
    const shapeIds = new Set(shapes);
    store.setState({
      ...(selected &&
        preview !== undefined && {
          rustFrames: new Map(state.rustFrames).set(selected.key, preview),
        }),
      elements: next,
      selectedIds: shapes
        ? next
            .filter(
              (e) =>
                e.rustShape && e.rustShape.component === key && shapeIds.has(e.rustShape.shape),
            )
            .map((e) => e.key)
        : selected
          ? [selected.key]
          : [],
      pendingPlacement: null,
    });
    return true;
  }
  return { root, templates, elements, commit };
}

export function editRustLayer(action: LayerAction) {
  const { scene, isSaving, selectedIds, pendingPlacement } = editorStore().getState();
  if (!scene || isSaving || pendingPlacement || !canEditRustDraft()) return false;
  try {
    const { root, elements, commit } = snapshot(scene);
    const ids = new Set(selectedIds);
    const selected = elements.filter((e) => ids.has(e.key));
    const first = selected[0];
    if (
      !first ||
      selected.length !== ids.size ||
      selected.some((e) => e.parentKey !== first.parentKey)
    )
      return false;
    const node = first.rustDrawing ?? first.rustInstance;
    if (node) {
      const owner = elements.find((e) => e.key === first.parentKey)?.rustDrawing;
      if (!owner || selected.length !== 1) return false;
      changeLayer(findParent(root, owner.key), [node.key], true, action);
      return commit(node.key);
    }
    const owner = first.rustShape?.component;
    if (!owner || selected.some((e) => e.rustShape?.component !== owner)) return false;
    const keys = selected.map((e) => e.rustShape!.shape);
    changeLayer(findParent(root, owner), keys, false, action);
    return commit(owner, keys);
  } catch (error) {
    toast.error(error instanceof Error ? error.message : 'Не удалось изменить слой.');
    return false;
  }
}

export function copyRustNode(id: string) {
  const { elements } = editorStore().getState();
  const el = elements.find((e) => e.key === id);
  const parent = elements.find((e) => e.key === el?.parentKey)?.rustDrawing;
  const key = (el?.rustInstance ?? el?.rustDrawing)?.key;
  const source =
    parent &&
    findParent(treeRoot(elements), parent.key).children.find((n) => payload(n).key === key);
  if (!source || !parent) throw Error('Выберите вложенный компонент.');
  return {
    parent: parent.key,
    node: structuredClone(source),
    templates: loadedTemplates(elements),
  };
}

export function pasteRustNode(
  scene: SceneType,
  copy: ReturnType<typeof copyRustNode>,
  offset: number,
  cursor?: Cursor,
) {
  const { root, templates, commit } = snapshot(scene);
  const parent = findParent(root, copy.parent);
  for (const [key, doc] of copy.templates) if (!templates.has(key)) templates.set(key, doc);
  if (!cursor) return commit(insertNodeCopy(parent, copy.node, offset));
  const owner = editorStore()
    .getState()
    .elements.find((e) => e.rustDrawing?.key === copy.parent);
  if (!owner) throw Error('Не найден родитель.');
  const { frame } = placementFrame(editorStore().getState().elements, owner.key);
  const point = turn(cursor.x - frame.x, cursor.y - frame.y, -frame.rotation);
  return commit(insertNodeCopy(parent, copy.node, centered(point, payload(copy.node).place)));
}

export function editRustNode(id: string, change: NodeChange) {
  const { scene, isSaving } = editorStore().getState();
  if (!scene || isSaving || !canEditRustDraft()) return false;
  try {
    const { root, elements, commit } = snapshot(scene);
    const el = elements.find((e) => e.key === id);
    const parent = elements.find((e) => e.key === el?.parentKey)?.rustDrawing;
    const data = el?.rustInstance ?? el?.rustDrawing;
    if (!parent || !data) return false;
    return commit(changeNode(root, parent.key, data.key, change));
  } catch (error) {
    toast.error(error instanceof Error ? error.message : 'Не удалось изменить компонент.');
    return false;
  }
}

export function convertRustSelection(operation: 'extract' | 'unpack') {
  const { scene, isSaving, selectedIds } = editorStore().getState();
  if (!scene || isSaving || !canEditRustDraft()) return false;
  try {
    const { root, elements, commit } = snapshot(scene);
    const ids = new Set(selectedIds);
    const selection = elements.filter((e) => ids.has(e.key));
    if (!selection.length || selection.length !== selectedIds.length)
      throw Error('Повторите выделение.');
    const first = selection[0];
    if (operation === 'unpack') {
      const parent = elements.find((e) => e.key === first.parentKey)?.rustDrawing;
      if (selection.length !== 1 || !first.rustDrawing || !parent)
        throw Error('Выберите один вложенный компонент.');
      return commit(
        parent.key,
        unpackComponent(findParent(root, parent.key), first.rustDrawing.key),
      );
    }
    const key = first.rustShape?.component;
    if (!key || selection.some((e) => e.rustShape?.component !== key))
      throw Error('Выберите фигуры одного компонента.');
    const child = extractComponent(
      findParent(root, key),
      selection.map((e) => e.rustShape!.shape),
    );
    const owner = elements.find((e) => e.rustDrawing?.key === key);
    const preview =
      owner && child.frames.length ? editorStore().getState().rustFrames.get(owner.key) : undefined;
    return commit(
      child.key,
      undefined,
      preview && !child.frames.some((f) => f.key === preview) ? null : preview,
    );
  } catch (error) {
    toast.error(error instanceof Error ? error.message : 'Не удалось преобразовать выделение.');
    return false;
  }
}

export async function placeRustNode(
  scene: SceneType,
  type: 'component' | TemplateRef,
  point: { x: number; y: number },
  parentKey?: string,
) {
  const state = editorStore().getState();
  if (!canEditRustDraft() || state.isSaving || scene !== state.scene) return false;
  try {
    const { root, templates, elements, commit } = snapshot(scene);
    const { owner, frame } = placementFrame(elements, parentKey);
    const parent = findParent(root, owner.rustDrawing!.key);
    const local = turn(point.x - frame.x, point.y - frame.y, -frame.rotation);
    const place = { x: snap(local.x), y: snap(local.y), w: 200, h: 140 };
    if (type === 'component') {
      const component = emptyComponent(parent, place);
      parent.children.push({ component });
      return commit(component.key);
    }
    const key = createUuid();
    parent.children.push({ instance: { key, place, template: type, args: [] } });
    await prepareTemplates(root, templates, loadRustTemplate);
    const size = templates.get(type.id + ':' + type.version)!.root.place;
    place.w = size.w;
    place.h = size.h;
    return commit(key);
  } catch (error) {
    toast.error(error instanceof Error ? error.message : 'Не удалось добавить компонент.');
    return false;
  }
}
