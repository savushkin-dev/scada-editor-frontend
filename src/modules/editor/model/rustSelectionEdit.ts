import { toast } from 'sonner';
import { replaceRustDrawing } from '@/core/scene';
import type { ShapeProps } from '@/shared/contracts/rust/ShapeProps';
import type { Component } from '@/shared/contracts/rust/Component';
import { activeFrame, ALL_FRAMES, editFrameDrawing } from '../lib/rustFrames';
import { stylePatch, validateAppearance } from '../lib/rustAppearance';
import { transformDrawing } from '../lib/rustGeometry';
import { canEditRustDraft } from './rustEditAccess';
import { editorStore } from './editorStoreRef';
import { TEXT_MAX_CHARS } from '@/shared/contracts/rust/constants';

export function editSelectedDrawing(
  ids: string[],
  apply: (visual: Component, keys: Set<string>) => void,
) {
  const store = editorStore();
  const state = store.getState();
  const { elements, selectedIds, rustFrames, editAllStates } = state;
  const wanted = new Set(ids);
  if (
    !canEditRustDraft() ||
    state.isSaving ||
    state.pendingPlacement ||
    !ids.length ||
    selectedIds.length !== wanted.size ||
    selectedIds.some((id) => !wanted.has(id))
  )
    return false;
  const selection = elements.filter((e) => wanted.has(e.key));
  const owner = selection[0]?.rustShape?.component;
  const parent = elements.find((e) => e.rustDrawing?.key === owner);
  const c = parent?.rustDrawing;
  if (
    !parent ||
    !c ||
    selection.length !== ids.length ||
    selection.some(
      (e) => e.rustShape?.component !== owner || e.parentKey !== selection[0].parentKey,
    )
  )
    return false;
  const keys = new Set(selection.map((e) => e.rustShape!.shape));
  try {
    const frame = editAllStates ? ALL_FRAMES : activeFrame(c, parent.key, rustFrames)?.key;
    const next = editFrameDrawing(c, frame, (visual) => {
      apply(visual, keys);
      return visual;
    });
    for (const key of keys) validateAppearance(next, key);
    store.setState({ elements: replaceRustDrawing(elements, parent.key, next) });
    return true;
  } catch (error) {
    toast.error(error instanceof Error ? error.message : 'Не удалось изменить выделение.');
    return false;
  }
}

export function changeCommon(
  ids: string[],
  key: keyof ShapeProps,
  value: string | number | boolean,
) {
  return editSelectedDrawing(ids, (visual, keys) => {
    if (
      key === 'zIndex' &&
      (!Number.isInteger(value) || Number(value) < -2147483648 || Number(value) > 2147483647)
    )
      throw Error('Введите целый номер слоя в диапазоне i32.');
    if (key === 'text' && String(value).length > TEXT_MAX_CHARS)
      throw Error('Подпись слишком длинная.');
    if (key === 'w' || key === 'h') {
      for (const id of keys) transformDrawing(visual, [id], { [key]: Number(value) });
      return;
    }
    for (const s of visual.drawing) {
      if (!keys.has(s.key)) continue;
      if (key === 'zIndex') s.props.zIndex = Number(value);
      else {
        const patch = stylePatch(s, s.props, { [key]: value });
        if (key === 'checked') patch.value = Boolean(value);
        if (key === 'align') patch.autoWidth = false;
        Object.assign(s.props, patch);
      }
    }
  });
}
