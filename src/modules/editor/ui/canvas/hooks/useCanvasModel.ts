import { useMemo, useRef, useState, useCallback } from 'react';
import type Konva from 'konva';
import { useShallow } from 'zustand/react/shallow';
import { useEditorStore } from '../../../model/editorStore';
import {
  useRuntimeOverlayStore,
  snap,
  resolveSheet,
  getChildElements,
  getElementIndex,
  selectVisibleRootKeys,
  resolveMonitorView,
  sortByZIndex,
} from '@/core/scene';
import { NON_TRANSFORMABLE, useThemeColors, type EditorRenderContext } from '@/core/canvas';
import type { CanvasMenuState } from '../types';
import { useCanvasRect } from './useCanvasRect';
import { useEditorHotkeys } from './useEditorHotkeys';
import { useZoomControls } from './useZoomControls';
import { useElementClick } from './useElementClick';

export function useCanvasModel(
  readOnly: boolean,
  editorStage?: React.RefObject<Konva.Stage | null>,
) {
  // Точечный срез вместо подписки на весь стор: без него холст перерисовывался на
  // ЛЮБОЕ изменение (sceneList, projectList, clipboard, currentProject …), а не
  // только на то, что он рисует. Ср. тот же приём в WorkSpace.
  const state = useEditorStore(
    useShallow((s) => ({
      elements: s.elements,
      selectedIds: s.selectedIds,
      selectMultiple: s.selectMultiple,
      setCanvasRect: s.setCanvasRect,
      deleteSelectedElement: s.deleteSelectedElement,
      copySelectedElement: s.copySelectedElement,
      pasteSelectedElement: s.pasteSelectedElement,
      camera: s.camera,
      scene: s.scene,
      setCameraPan: s.setCameraPan,
      updateElementVisual: s.updateElementVisual,
      activeGroupKey: s.activeGroupKey,
      enterGroup: s.enterGroup,
      exitGroup: s.exitGroup,
      clearSelection: s.clearSelection,
      canvasRect: s.canvasRect,
      moveSelectedBy: s.moveSelectedBy,
      duplicateSelected: s.duplicateSelected,
      selectAllInScope: s.selectAllInScope,
      setCamera: s.setCamera,
      pendingPlacement: s.pendingPlacement,
      setEditingTextKey: s.setEditingTextKey,
      editingTextKey: s.editingTextKey,
      groupSelected: s.groupSelected,
      ungroupSelected: s.ungroupSelected,
      setMonitorView: s.setMonitorView,
    })),
  );
  const {
    elements,
    selectedIds,
    scene,
    camera,
    canvasRect,
    activeGroupKey,
    setCamera,
    setCanvasRect,
    enterGroup,
    updateElementVisual,
    setEditingTextKey,
  } = state;
  // «Нет данных» — рантайм-слой монитора (core/scene), не стор редактора.
  const noDataElementKeys = useRuntimeOverlayStore((s) => s.noDataKeys);

  const { resolvedTheme, themeColors } = useThemeColors();

  const [contextMenu, setContextMenu] = useState<CanvasMenuState | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const localStage = useRef<Konva.Stage>(null);
  const stageRef = editorStage ?? localStage;

  useCanvasRect(containerRef, setCanvasRect);
  useEditorHotkeys({
    enabled: !readOnly,
    ...state,
  });

  // Общий индекс массива (кэшируется по ссылке на него): key→элемент и
  // parentKey→ключи детей. Раньше Canvas строил свою карту, а геометрия
  // параллельно бегала по массиву линейным поиском.
  const elementIndex = useMemo(() => getElementIndex(elements), [elements]);
  const elementsMap = elementIndex.byKey;
  // Порядок отрисовки корней — по zIndex; сортировка стабильная, поэтому при
  // равных слоях (в т.ч. у схем, где слои никто не трогал) остаётся порядок
  // массива. Сортируем ДО отсечения по видимой области: selectVisibleRootKeys
  // только фильтрует и порядок сохраняет.
  const rootElements = useMemo(
    () => sortByZIndex(getChildElements(String(scene?.id ?? ''), elementIndex)),
    [elementIndex, scene],
  );

  /** Лист сцены. Считается из elements (кэш по ссылке на массив), в сторе не хранится. */
  const sheet = useMemo(() => resolveSheet(elements), [elements]);
  // Вид, зафиксированный для монитора (замок в панели зума). В редакторе — рамка и
  // нажатая кнопка, в мониторе — камера и запрет зума/пана (см. core/scene/sheet/monitorView.ts).
  const monitorView = useMemo(() => resolveMonitorView(elements), [elements]);

  const closeMenu = useCallback(() => setContextMenu(null), []);

  const { resolveClickTarget, handleElementClick, onTableCellClick } = useElementClick();

  // ---- Transformer: одиночное выделение бокс-элементов (8 ручек + поворот) ----
  const transformTarget = useMemo(() => {
    if (selectedIds.length !== 1) return null;
    const el = elementsMap[selectedIds[0]];
    if (!el || NON_TRANSFORMABLE.has(el.type)) return null;
    return el;
  }, [selectedIds, elementsMap]);

  // ---- Culling: на больших схемах монтируем только то, что рядом с экраном ----
  const visibleRootKeys = useMemo(
    () =>
      selectVisibleRootKeys({
        rootElements,
        elementIndex,
        camera,
        canvasRect,
        selectedIds,
        activeGroupKey,
      }),
    [rootElements, elementIndex, camera, canvasRect, selectedIds, activeGroupKey],
  );

  const zoom = useZoomControls({ canvasRect, setCamera });

  // ctx СТАБИЛЕН по ссылке: только палитра и колбэки, ничего изменчивого.
  // Всё, что меняется при работе (выделение, состав схемы, активное состояние,
  // редактируемый текст, сфокусированная ячейка), каждый узел читает про себя
  // сам — см. useElementRenderState. Пока это ехало общим контекстом, React.memo
  // на узлах не срабатывал ни разу: любая правка перерисовывала всю сцену.
  const ctx: EditorRenderContext = useMemo(
    () => ({
      themeColors,
      snap,
      updateElementVisual,
      onElementClick: handleElementClick,
      enterGroup,
      resolveClickTarget,
      closeMenu,
      onStartTextEdit: setEditingTextKey,
      onTableCellClick,
    }),
    [
      themeColors,
      updateElementVisual,
      handleElementClick,
      enterGroup,
      resolveClickTarget,
      closeMenu,
      setEditingTextKey,
      onTableCellClick,
    ],
  );

  return {
    state,
    containerRef,
    stageRef,
    ctx,
    themeColors,
    resolvedTheme,
    noDataElementKeys,
    contextMenu,
    setContextMenu,
    closeMenu,
    resolveClickTarget,
    elementsMap,
    visibleRootKeys,
    sheet,
    monitorView,
    transformTarget,
    zoom,
  };
}
