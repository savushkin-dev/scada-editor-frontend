import { handles, vertexDelta, vertexPreview } from '../../../lib/rustHandles';
import { dragChange, type HandleBox } from '../../../lib/rustCanvasLayout';
import { turn, type Box } from '../../../lib/rustGeometry';
import { RustDrawingHighlight } from './RustDrawingHighlight';
import { RustContour } from './RustContour';
import type { Drag } from './useRustPointer';
function preview(box: HandleBox, drag: Drag | null): Box {
  if (!drag?.hit) return box;
  const { hit, start, point, precise } = drag;
  const change = dragChange(hit.box, hit.mode, start, point, precise);
  if (change.x !== undefined && change.y !== undefined) {
    const d = turn(change.x - hit.box.localX, change.y - hit.box.localY, box.parentAngle);
    return { ...box, ...change, x: box.x + d.x, y: box.y + d.y };
  }
  if (change.rotation !== undefined) return { ...box, rotation: change.rotation + box.parentAngle };
  return { ...box, ...change };
}

export function RustSelection({
  selected,
  drag,
  nested,
  x,
  y,
  zoom,
}: {
  selected: HandleBox[];
  drag: Drag | null;
  nested: boolean;
  x: number;
  y: number;
  zoom: number;
}) {
  return (
    <>
      {selected.map((original) => {
        const item =
          drag && drag.hit?.box === original && typeof drag.hit.mode === 'number'
            ? vertexPreview(
                original,
                drag.hit.mode,
                vertexDelta(original, drag.start, drag.point, drag.precise),
              )
            : original;
        const box = preview(item, drag);
        const w = box.w * zoom;
        return (
          <g
            className={nested ? 'text-success' : undefined}
            key={item.key}
            transform={`translate(${x + box.x * zoom} ${y + box.y * zoom}) rotate(${box.rotation})`}
          >
            <RustContour item={item} box={box} zoom={zoom} />
            {item.view.rustDrawing && selected.length === 1 && (
              <RustDrawingHighlight item={item} zoom={zoom} />
            )}
            {selected.length === 1 && (
              <>
                <circle cx={w / 2} cy={-26} r={5} className="fill-card" />
                {handles(item, box).map((h) => (
                  <rect
                    data-handle={h.mode}
                    key={h.mode}
                    x={h.x * zoom - 5}
                    y={h.y * zoom - 5}
                    width={10}
                    height={10}
                    className="fill-card"
                  />
                ))}
              </>
            )}
          </g>
        );
      })}
    </>
  );
}
