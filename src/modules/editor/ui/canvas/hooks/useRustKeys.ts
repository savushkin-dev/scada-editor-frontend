import { leaveRustGroup } from '../../../model/rustGroup';
import type Konva from 'konva';
import { beginArrowMove, type ArrowMove } from './rustArrowMove';
import { useLayoutEffect, useRef } from 'react';
import { isModalOpen } from '@/shared/ui/dialog/modalStore';
import { useEditorStore } from '../../../model/editorStore';
import { canEditRustDraft } from '../../../model/rustEditAccess';
import { runRustAction, type RustAction } from '../../../model/rustCanvas';
import { type HandleBox } from '../../../lib/rustCanvasLayout';

export function useRustKeys(enabled: boolean, dragging: boolean, boxes: HandleBox[]) {
  const editorStage = useRef<Konva.Stage>(null);
  const outline = useRef<SVGGElement>(null);
  useLayoutEffect(() => {
    if (!enabled) return;
    let move: ArrowMove | undefined;
    function finish() {
      const current = move;
      move = undefined;
      current?.end(true);
    }
    function keyup(e: KeyboardEvent) {
      if (move?.release(e.code)) finish();
    }
    function keydown(e: KeyboardEvent) {
      if (move && !e.code.startsWith('Arrow') && !e.code.startsWith('Shift')) {
        if (e.code === 'Escape') {
          e.preventDefault();
          move.end(false);
          move = undefined;
          return;
        }
        finish();
      }
      if (e.defaultPrevented || !canEditRustDraft() || isModalOpen() || e.altKey) return;
      const state = useEditorStore.getState();
      if (state.isSaving || state.pendingPlacement) return;
      const el = e.target instanceof HTMLElement ? e.target : null;
      if (el?.closest('[role="dialog"],[role="alertdialog"],[role="listbox"],[role="menu"]'))
        return;
      const ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && e.code === 'KeyS') {
        e.preventDefault();
        if (el instanceof HTMLInputElement) el.blur();
        queueMicrotask(() => {
          const s = useEditorStore.getState();
          if (s.scene === state.scene && s.isDirty && !s.isSaving) void s.exportScene();
        });
        return;
      }
      if (el?.isContentEditable || el?.closest('input,textarea,select,[role="combobox"]')) return;
      if (e.code === 'Escape') {
        e.preventDefault();
        if (dragging || e.repeat) return;
        if (state.activeGroupKey) leaveRustGroup();
        else state.clearSelection();
        return;
      }
      const keys: Record<string, RustAction> = ctrl
        ? {
            KeyC: 'copy',
            KeyV: 'paste',
            KeyD: 'duplicate',
            KeyG: e.shiftKey ? 'ungroup' : 'group',
            KeyZ: e.shiftKey ? 'redo' : 'undo',
            KeyY: 'redo',
          }
        : { Delete: 'delete', Backspace: 'delete' };
      if (ctrl && e.code === 'KeyA') {
        e.preventDefault();
        const items = boxes;
        const parent =
          items.find((b) => state.selectedIds.includes(b.key))?.parent ??
          state.activeGroupKey ??
          state.elements.find((e) => e.rustDrawing)?.key;
        state.selectMultiple(items.filter((b) => !b.node && b.parent === parent).map((b) => b.key));
        return;
      }
      if (
        !ctrl &&
        e.shiftKey &&
        !dragging &&
        (e.code === 'KeyH' || e.code === 'KeyV') &&
        state.elements.some((el) => el.rustShape && el.key === state.selectedIds[0])
      ) {
        e.preventDefault();
        if (!e.repeat) runRustAction(e.code === 'KeyH' ? 'flipX' : 'flipY');
        return;
      }
      if (keys[e.code]) {
        e.preventDefault();
        if (!e.repeat && (ctrl || state.selectedIds.length)) {
          const stage = editorStage.current;
          const point =
            e.code === 'KeyV' && stage?.container().matches(':hover')
              ? stage.getRelativePointerPosition()
              : undefined;
          runRustAction(keys[e.code], undefined, point ?? undefined);
        }
        return;
      }
      if (ctrl || !e.code.startsWith('Arrow') || !state.selectedIds.length) return;
      if (dragging || !outline.current || !editorStage.current) return;
      move ??= beginArrowMove(state, boxes, editorStage.current, outline.current);
      if (!move) return;
      e.preventDefault();
      move.step(e.code, e.shiftKey);
    }
    window.addEventListener('keydown', keydown);
    window.addEventListener('keyup', keyup);
    window.addEventListener('blur', finish);
    window.addEventListener('pointerdown', finish, true);
    return () => {
      move?.end(false);
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
      window.removeEventListener('blur', finish);
      window.removeEventListener('pointerdown', finish, true);
    };
  }, [enabled, dragging, boxes]);
  return { editorStage, outline };
}
