'use client';
import type Konva from 'konva';
import { Stage, Layer } from 'react-konva';
import { monitorViewFromCamera } from '@/core/scene';
import { CanvasNode, RuntimeNoticeLayer } from '@/core/canvas';
import { useCanvasModel } from './hooks/useCanvasModel';
// Импорт ради побочного эффекта: глобальные настройки Konva (порог начала drag'а)
// должны примениться до создания Stage.
import './lib/konvaConfig';

import { TextEditorOverlay } from './TextEditorOverlay';
import { ZoomControls } from './ZoomControls';
import { CanvasContextMenu } from './CanvasContextMenu';
import { useStageInteractions } from './hooks/useStageInteractions';
import { useMultiDragAndGuides } from './hooks/useMultiDragAndGuides';
import { useHoverHighlight } from './hooks/useHoverHighlight';
import { usePendingPlacement } from './hooks/usePendingPlacement';
import { MonitorInteractionLayer } from './layers/MonitorInteractionLayer';
import { CanvasModals } from './CanvasModals';
import { BackgroundLayer } from './layers/BackgroundLayer';
import { OverlayLayer } from './layers/OverlayLayer';
import { useMonitorClicks } from './hooks/useMonitorClicks';
import { useEditorContextMenu } from './hooks/useEditorContextMenu';

interface CanvasProps {
  editorStage?: React.RefObject<Konva.Stage | null>;
  /**
   * Режим монитора: сцена только отображается. Layer выключается из hit-графа
   * Konva (listening=false) — клики/drag/dblclick по фигурам не работают,
   * маркиз/хоткеи/контекст-меню отключены; пан/зум камеры остаются.
   */
  readOnly?: boolean;
  /**
   * Монитор в режиме «Архив»: действия выключены — слой кликов по скриптам не монтируется,
   * а меню элемента сводится к «Открыть тренд». Записей в ПЛК из архива быть не может.
   */
  archive?: boolean;
}

export function Canvas({ editorStage, readOnly = false, archive = false }: CanvasProps) {
  const {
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
  } = useCanvasModel(readOnly, editorStage);
  const { elements, selectedIds, camera, canvasRect } = state;
  const { handleStagePlacementClick, placementDropProps } = usePendingPlacement({
    stageRef,
    pendingPlacement: state.pendingPlacement,
  });

  const {
    selectionRect,
    handleWheel,
    handleStageMouseDown,
    handleStageMouseMove,
    handleStageMouseUp,
  } = useStageInteractions({
    stageRef,
    setCameraPan: state.setCameraPan,
    elements,
    elementsMap,
    selectedIds,
    selectMultiple: state.selectMultiple,
    activeGroupKey: state.activeGroupKey,
    exitGroup: state.exitGroup,
    closeMenu,
    resolveClickTarget,
    readOnly,
  });

  // ---- Hover-подсветка (как в Figma: показываем рамку того, что выберется по клику) ----
  const { hoverHighlight, handleStageMouseOver, clearHover } = useHoverHighlight({
    elementsMap,
    elements,
    selectedIds,
    resolveClickTarget,
  });

  const { guides, handleStageDragStart, handleStageDragMove, handleStageDragEnd } =
    useMultiDragAndGuides({
      stageRef,
      zoom: camera.zoom,
      elements,
      elementsMap,
      selectedIds,
      moveSelectedBy: state.moveSelectedBy,
      clearHover,
    });

  const { handleMonitorContextMenu, handleMonitorClick, handleMonitorDblClick } = useMonitorClicks({
    stageRef,
    readOnly,
    archive,
    closeMenu,
    setContextMenu,
    enterGroup: state.enterGroup,
  });

  const {
    handleEditorContextMenu,
    moveToGroupState,
    closeMoveToGroup,
    addComponentState,
    closeAddComponent,
  } = useEditorContextMenu({
    elements,
    elementsMap,
    resolveClickTarget,
    closeMenu,
    setContextMenu,
  });

  const handleStageContextMenu = (e: Konva.KonvaEventObject<PointerEvent>) => {
    e.evt.preventDefault();
    if (readOnly) {
      handleMonitorContextMenu(e);
      return;
    }
    handleEditorContextMenu(e);
  };

  return (
    <div
      ref={containerRef}
      // По этой метке видимая часть холста ищется под боковыми панелями (lib/visibleArea).
      data-canvas-root
      id="canvas-viewport"
      {...placementDropProps}
      className="relative w-full h-full overflow-hidden bg-card context-menu-container"
    >
      <div style={{ width: '100%', height: '100%' }} onContextMenu={(e) => e.preventDefault()}>
        <Stage
          ref={stageRef}
          // Stage — строго под размер видимой области (canvasRect), а НЕ под размер
          // листа: Konva аллоцирует канвасы width×height×DPR на слой (+хит-канвас),
          // и Stage размером с лист A0 (21520×15240) съел бы сотни МБ и превысил
          // лимит canvas в Safari. Лист остаётся виртуальным — его даёт трансформ
          // камеры (x/y/scale) и прямоугольник в слое фона.
          width={canvasRect?.width ?? 800}
          height={canvasRect?.height ?? 600}
          scaleX={camera.zoom}
          scaleY={camera.zoom}
          x={camera.x}
          y={camera.y}
          onWheel={handleWheel}
          onMouseDown={handleStageMouseDown}
          onMouseMove={handleStageMouseMove}
          onMouseUp={handleStageMouseUp}
          onClick={readOnly ? handleMonitorClick : handleStagePlacementClick}
          onTap={readOnly ? handleMonitorClick : undefined}
          onDblClick={readOnly ? handleMonitorDblClick : undefined}
          onDblTap={readOnly ? handleMonitorDblClick : undefined}
          onContextMenu={handleStageContextMenu}
          onDragStart={handleStageDragStart}
          onDragMove={handleStageDragMove}
          onDragEnd={handleStageDragEnd}
          onMouseOver={readOnly ? undefined : handleStageMouseOver}
          onMouseLeave={clearHover}
        >
          <BackgroundLayer
            sheet={sheet}
            zoom={camera.zoom}
            themeColors={themeColors}
            resolvedTheme={resolvedTheme}
          />

          {/* Слой содержимого: сами фигуры.
              readOnly (монитор): слой вне hit-графа Konva — фигуры не кликаются
              и не драгаются, при этом пан/зум Stage работают как обычно. */}
          <Layer listening={!readOnly}>
            {visibleRootKeys.map((key) => (
              <CanvasNode key={key} elementKey={key} ctx={ctx} />
            ))}
          </Layer>

          <OverlayLayer
            readOnly={readOnly}
            themeColors={themeColors}
            zoom={camera.zoom}
            sheet={sheet}
            monitorView={monitorView}
            noDataElementKeys={noDataElementKeys}
            elements={elements}
            elementsMap={elementsMap}
            hoverHighlight={hoverHighlight}
            selectionRect={selectionRect}
            guides={guides}
            transformTarget={transformTarget}
            stageRef={stageRef}
            updateElementVisual={state.updateElementVisual}
          />

          {/* Монитор: отдельный слой кликов по элементам с обработчиками событий
              (основной слой в readOnly не слушает — интерактив только здесь). */}
          {readOnly && !archive && (
            <MonitorInteractionLayer elements={elements} elementsMap={elementsMap} />
          )}
        </Stage>
      </div>

      {/* Монитор: отказ в действии — у точки нажатия. */}
      {readOnly && !archive && <RuntimeNoticeLayer />}

      {state.editingTextKey && (
        <TextEditorOverlay
          elementKey={state.editingTextKey}
          elementsMap={elementsMap}
          onClose={() => state.setEditingTextKey(null)}
        />
      )}

      <ZoomControls
        zoom={camera.zoom}
        onZoomStep={zoom.zoomStep}
        onZoomTo={zoom.zoomTo}
        onFit={zoom.zoomFit}
        onFitSheet={zoom.zoomFitSheet}
        onReset={() => state.setCamera(0, 0, 1)}
        readOnly={readOnly}
        viewLocked={!!monitorView}
        // Замок фиксирует то, что видно СЕЙЧАС; повторное нажатие снимает фиксацию.
        onToggleViewLock={() => {
          if (monitorView) {
            state.setMonitorView(null);
            return;
          }
          if (canvasRect) state.setMonitorView(monitorViewFromCamera(camera, canvasRect));
        }}
      />

      <CanvasContextMenu menu={contextMenu} onClose={closeMenu} />

      <CanvasModals
        moveToGroupState={moveToGroupState}
        closeMoveToGroup={closeMoveToGroup}
        addComponentState={addComponentState}
        closeAddComponent={closeAddComponent}
      />
    </div>
  );
}
