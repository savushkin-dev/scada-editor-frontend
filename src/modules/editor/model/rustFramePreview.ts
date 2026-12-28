import {
  getElementIndex,
  replaceRustDrawing,
  type DiagramElement,
  type SceneViewState,
} from '@/core/scene';
import { activeFrame, type FrameSelection } from '../lib/rustFrames';
import type { EditorState } from './editorStore';

// Выбор кадра не является правкой. Проекция нужна только отрисовке и хит-тесту.
// Один массив на все подписки фигур, пока не изменились рисунок или выбор.
const cache = new WeakMap<
  DiagramElement[],
  { selection: FrameSelection; view: DiagramElement[] }
>();
export function previewElements(state: EditorState) {
  const { elements, rustFrames: selection } = state;
  if (
    !selection.size ||
    state.scene?.backend !== 'rust' ||
    state.versionPreview ||
    state.sceneSource !== 'draft'
  )
    return elements;
  const cached = cache.get(elements);
  if (cached?.selection === selection) return cached.view;
  let view = elements;
  for (const el of elements) {
    const c = el.rustDrawing;
    if (!c || !selection.has(el.key)) continue;
    const key = activeFrame(c, el.key, selection)?.key;
    if (key === c.initialFrame) continue;
    view = replaceRustDrawing(view, el.key, { ...c, initialFrame: key });
  }
  cache.set(elements, { selection, view });
  return view;
}
// Меняем только проекцию Konva. Измерения, сохранение и undo читают исходные элементы.
const faded = new WeakMap<DiagramElement, DiagramElement>();
export function focusDrawing(
  elements: DiagramElement[],
  active: string | null,
  selection: string[],
) {
  if (!active) return elements;
  const { byKey } = getElementIndex(elements);
  const group = byKey[active];
  if (!group?.rustShape && !group?.rustDrawing) return elements;
  const bright = new Set(selection.length ? selection : [active]);
  for (const key of bright) {
    const part = byKey[key];
    if (part?.type === 'group') {
      for (const child of part.composition) bright.add(child);
      for (const child of part.children) bright.add(child);
    }
  }
  return elements.map((el) => {
    if (!el.explicitShapeText || el.type === 'group' || bright.has(el.key)) return el;
    const cached = faded.get(el);
    if (cached) return cached;
    const copy = { ...el, opacity: ('opacity' in el ? (el.opacity ?? 1) : 1) * 0.3 };
    faded.set(el, copy);
    return copy;
  });
}
let previous: EditorState | undefined;
let projection: SceneViewState;
export function sceneView(state: EditorState) {
  if (previous !== state) {
    const source = previewElements(state);
    const elements =
      state.scene?.backend === 'rust' &&
      state.sceneSource === 'draft' &&
      !state.versionPreview &&
      state.activeGroupKey
        ? previous &&
          source === previewElements(previous) &&
          state.activeGroupKey === previous.activeGroupKey &&
          state.selectedIds === previous.selectedIds
          ? projection.elements
          : focusDrawing(source, state.activeGroupKey, state.selectedIds)
        : source;
    projection = elements === state.elements ? state : { ...state, elements };
    previous = state;
  }
  return projection;
}
