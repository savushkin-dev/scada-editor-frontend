import { usePlacementPreview } from '../../../model/rustPlacementPreview';
import type { HandleBox } from '../../../lib/rustCanvasLayout';
import { RustContour } from './RustContour';

function findTarget(item: HandleBox, key: string): HandleBox | undefined {
  if (item.view.rustDrawing?.key === key) return item;
  for (const part of item.parts ?? []) {
    if (!part.view.rustDrawing) continue;
    const found = findTarget(part, key);
    if (found) return found;
  }
}
export function RustPlacementTarget({
  scene,
  ids,
  camera,
}: {
  scene?: HandleBox;
  ids: string[];
  camera: { x: number; y: number; zoom: number };
}) {
  const preview = usePlacementPreview();
  if (!scene || !preview || ids.length !== 1 || ids[0] !== preview.source) return null;
  const target = findTarget(scene, preview.target);
  if (!target) return null;
  const { x, y, zoom } = camera;
  return (
    <g
      className="text-warning"
      stroke="currentColor"
      data-placement-target=""
      transform={`translate(${x + target.x * zoom} ${y + target.y * zoom}) rotate(${target.rotation})`}
    >
      <RustContour item={target} box={target} zoom={zoom} parent />
      <rect
        width={target.w * zoom}
        height={target.h * zoom}
        strokeWidth={2}
        strokeDasharray="6 4"
        fill="currentColor"
        fillOpacity={0.08}
      />
    </g>
  );
}
