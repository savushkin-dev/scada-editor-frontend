import { useLayoutEffect, useRef } from 'react';
import { cameraToReveal } from '@/core/scene';
import { useEditorStore } from '../../../model/editorStore';
import { visibleCanvasArea } from '../lib/visibleArea';
import { bounds } from '../../../lib/rustGeometry';
import { useDrawingFocus } from '../../../model/rustDrawingFocus';
import { localPoint, type HandleBox } from '../../../lib/rustCanvasLayout';
import { RustContour } from './RustContour';

function findShape(parent: HandleBox, key: string): HandleBox | undefined {
  for (const part of parent.parts ?? []) {
    if (part.key === key) return part;
    if (part.node) continue;
    const nested = findShape(part, key);
    if (nested) return nested;
  }
}

// Контур живёт внутри выделения компонента и двигается вместе с ним.
// Координаты частей уже учитывают повороты всех вложенных групп.
export function RustDrawingHighlight({ item, zoom }: { item: HandleBox; zoom: number }) {
  const focus = useDrawingFocus();
  const part = focus && findShape(item, focus.key);
  const revealed = useRef<typeof focus>(null);
  useLayoutEffect(() => {
    // Только при выборе из списка. Последующий зум и панорамирование свободны.
    if (!part || !focus || revealed.current === focus) return;
    revealed.current = focus;
    const { camera, canvasRect, setCamera } = useEditorStore.getState();
    if (!canvasRect) return;
    const area = visibleCanvasArea(canvasRect);
    const { x, y, w, h } = bounds([part]);
    const next = cameraToReveal(
      { absX: part.x, absY: part.y, minX: x, minY: y, maxX: x + w, maxY: y + h },
      { ...camera, x: camera.x - area.x, y: camera.y - area.y },
      area,
      0,
    );
    if (next) setCamera(next.x + area.x, next.y + area.y, next.zoom);
  }, [focus, part]);
  if (!part) return null;
  const p = localPoint(item, part);
  return (
    <g
      className="text-warning"
      stroke="currentColor"
      transform={`translate(${p.x * zoom} ${p.y * zoom}) rotate(${part.rotation - item.rotation})`}
    >
      <RustContour item={part} box={part} zoom={zoom} drawing />
    </g>
  );
}
