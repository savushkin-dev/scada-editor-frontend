import type Konva from 'konva';
import { GRID } from '@/core/scene';
import { selectionBox, type HandleBox } from '../../../lib/rustCanvasLayout';
import { turn } from '../../../lib/rustGeometry';
import { useEditorStore, type EditorState } from '../../../model/editorStore';
import { runRustAction } from '../../../model/rustCanvas';

export type ArrowMove = NonNullable<ReturnType<typeof beginArrowMove>>;

// Во время автоповтора меняем только узлы Konva и контур. Запись в документ
// перестраивает дерево Rust и историю, поэтому выполняем её один раз на жест.
export function beginArrowMove(
  state: EditorState,
  boxes: HandleBox[],
  stage: Konva.Stage,
  outline: SVGGElement,
) {
  const ids = new Set(state.selectedIds);
  const selected = boxes.filter((b) => ids.has(b.key));
  if (!selected.length || selected.length !== ids.size) return;
  const first = selected[0];
  const origin =
    selected.length === 1 ? { x: first.localX, y: first.localY } : selectionBox(selected);
  const nodes = stage
    .find((node: Konva.Node) => ids.has(node.id()))
    .map((node) => ({ node, start: node.position() }));
  const held = new Set<string>();
  let x = 0,
    y = 0;
  return {
    step(code: string, precise: boolean) {
      held.add(code);
      const distance = precise ? 1 : GRID;
      x += code === 'ArrowRight' ? distance : code === 'ArrowLeft' ? -distance : 0;
      y += code === 'ArrowDown' ? distance : code === 'ArrowUp' ? -distance : 0;
      for (const { node, start } of nodes) node.position({ x: start.x + x, y: start.y + y });
      const delta = turn(x, y, first.parentAngle);
      const zoom = useEditorStore.getState().camera.zoom;
      outline.setAttribute('transform', `translate(${delta.x * zoom} ${delta.y * zoom})`);
    },
    release(code: string) {
      return held.delete(code) && held.size === 0;
    },
    end(commit: boolean) {
      for (const { node, start } of nodes) node.position(start);
      outline.removeAttribute('transform');
      const now = useEditorStore.getState();
      if (
        !commit ||
        (!x && !y) ||
        now.elements !== state.elements ||
        now.scene !== state.scene ||
        now.selectedIds !== state.selectedIds ||
        now.activeGroupKey !== state.activeGroupKey ||
        now.rustFrames !== state.rustFrames ||
        now.editAllStates !== state.editAllStates ||
        now.pendingPlacement
      )
        return;
      runRustAction({ x: origin.x + x, y: origin.y + y });
    },
  };
}
