import { useRustMenu } from './useRustMenu';
import { RustDrawingHighlight } from './RustDrawingHighlight';
import { RustContour } from './RustContour';
import { enterRustGroup, leaveRustGroup } from '../../../model/rustGroup';
import { useEffect, useMemo, useState, type MouseEvent, type PointerEvent } from 'react';
import { useCurrentProjectGrant } from '@/core/access';
import {
  canvasScope,
  containsPoint,
  dragChange,
  hitBox,
  selectionBox,
  type HandleBox,
} from '../../../lib/rustCanvasLayout';
import { turn, bounds, type Box } from '../../../lib/rustGeometry';
import { previewElements } from '../../../model/rustFramePreview';
import { useEditorStore } from '../../../model/editorStore';
import { canEditRustDraft } from '../../../model/rustEditAccess';
import { runRustAction } from '../../../model/rustCanvas';
import { useRustKeys } from './useRustKeys';

type Point = { x: number; y: number };
type Drag = {
  id: number;
  start: Point;
  point: Point;
  boxes: HandleBox[];
  hit: ReturnType<typeof hitBox>;
  precise: boolean;
  source: ReturnType<typeof useEditorStore.getState>['elements'];
};
function rect(a: Point, b: Point) {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(a.x - b.x),
    h: Math.abs(a.y - b.y),
  };
}
function proposal(drag: Drag): Partial<Box> {
  const { hit, start, point, boxes, precise } = drag;
  if (!hit) return {};
  const change = dragChange(hit.box, hit.mode, start, point, precise);
  if (boxes.length > 1 && change.x !== undefined && change.y !== undefined) {
    const origin = selectionBox(boxes);
    return { x: origin.x + change.x - hit.box.localX, y: origin.y + change.y - hit.box.localY };
  }
  return change;
}
function preview(box: HandleBox, drag: Drag | null): Box {
  if (!drag?.hit) return box;
  const { hit, start, point, precise } = drag;
  const change = dragChange(hit.box, hit.mode, start, point, precise);
  if (change.x !== undefined && change.y !== undefined) {
    const d = turn(change.x - hit.box.localX, change.y - hit.box.localY, box.parentAngle);
    return { ...box, x: box.x + d.x, y: box.y + d.y };
  }
  if (change.rotation !== undefined) return { ...box, rotation: change.rotation + box.parentAngle };
  return { ...box, ...change };
}

function pointerSelection(
  e: PointerEvent<HTMLDivElement>,
  box: HandleBox | undefined,
  selected: HandleBox[],
) {
  if (!box) return e.shiftKey ? selected : [];
  const same = selected.filter((b) => b.parent === box.parent && !b.node && !box.node);
  const included = same.includes(box);
  if (e.shiftKey || e.ctrlKey || e.metaKey)
    return included ? same.filter((b) => b !== box) : [...same, box];
  return included ? same : [box];
}

function useCancelDrag(drag: Drag | null, setDrag: (value: null) => void) {
  useEffect(() => {
    if (!drag) return;
    const cancel = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrag(null);
    };
    window.addEventListener('keydown', cancel);
    return () => window.removeEventListener('keydown', cancel);
  }, [drag, setDrag]);
}

export function useRustPointer(enabled: boolean) {
  const edit = useCurrentProjectGrant().edit;
  const elements = useEditorStore((s) => (enabled ? previewElements(s) : null));
  const camera = useEditorStore((s) => (enabled ? s.camera : null));
  const ids = useEditorStore((s) => (enabled ? s.selectedIds : null));
  const busy = useEditorStore(
    (s) => !!s.pendingPlacement || s.isSaving || s.sceneSource !== 'draft',
  );
  const active = useEditorStore((s) => (enabled ? s.activeGroupKey : null));
  const { boxes, container } = useMemo(
    () => canvasScope(elements ?? [], active),
    [elements, active],
  );
  const [drag, setDrag] = useState<Drag | null>(null);
  const [hover, setHover] = useState<HandleBox>();
  const context = useRustMenu(enabled && edit);
  const { editorStage, outline } = useRustKeys(enabled && edit && !context.menu, !!drag, boxes);
  useCancelDrag(drag, setDrag);
  if (!enabled || !edit || busy || !elements || !camera || !ids)
    return { editorStage, handlers: {}, overlay: null };
  const { zoom, x, y } = camera;
  function position(e: MouseEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: (e.clientX - r.left - x) / zoom, y: (e.clientY - r.top - y) / zoom };
  }
  const selected = boxes.filter((b) => ids.includes(b.key));
  const handlers = {
    onContextMenuCapture(e: MouseEvent<HTMLDivElement>) {
      if (!drag) context.open(e, hitBox(boxes, ids, position(e), zoom)?.box.key);
    },
    onDoubleClickCapture(e: MouseEvent<HTMLDivElement>) {
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;
      // После setPointerCapture браузер может адресовать dblclick самой обёртке.
      if (
        e.target !== e.currentTarget &&
        (!(e.target instanceof HTMLElement) || !e.target.closest('.konvajs-content'))
      )
        return;
      const hit = hitBox(boxes, ids, position(e), zoom);
      if (hit?.mode === 'move') enterRustGroup(hit.box.key);
    },
    onPointerDownCapture(e: PointerEvent<HTMLDivElement>) {
      if (
        e.button !== 0 ||
        !e.isPrimary ||
        !(e.target instanceof HTMLElement) ||
        !e.target.closest('.konvajs-content') ||
        !canEditRustDraft()
      )
        return;
      e.preventDefault();
      setHover(undefined);
      const point = position(e);
      const hit = hitBox(boxes, ids, point, zoom);
      const group = pointerSelection(e, hit?.box, selected);
      useEditorStore.getState().selectMultiple(group.map((b) => b.key));
      if (hit && !group.includes(hit.box)) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      setDrag({
        id: e.pointerId,
        start: point,
        point,
        boxes: group,
        hit,
        precise: e.altKey,
        source: elements,
      });
    },
    onPointerLeave() {
      setHover(undefined);
    },
    onPointerMove(e: PointerEvent<HTMLDivElement>) {
      if (!drag) {
        const overCanvas = e.target instanceof HTMLElement && e.target.closest('.konvajs-content');
        const hit =
          overCanvas && !e.buttons && e.pointerType !== 'touch'
            ? hitBox(boxes, ids, position(e), zoom)
            : undefined;
        setHover(hit?.mode === 'move' ? hit.box : undefined);
        return;
      }
      if (drag?.id === e.pointerId) setDrag({ ...drag, point: position(e), precise: e.altKey });
    },
    onPointerCancel() {
      setDrag(null);
    },
    onLostPointerCapture(e: PointerEvent<HTMLDivElement>) {
      if (drag?.id === e.pointerId) setDrag(null);
    },
    onPointerUp(e: PointerEvent<HTMLDivElement>) {
      if (!drag || drag.id !== e.pointerId) return;
      setDrag(null);
      const end = position(e);
      if (elements !== drag.source) return;
      if (Math.hypot(end.x - drag.start.x, end.y - drag.start.y) * zoom < 3) {
        if (
          container &&
          !drag.hit &&
          !e.shiftKey &&
          !e.ctrlKey &&
          !e.metaKey &&
          !containsPoint(container, end)
        )
          leaveRustGroup();
        return;
      }
      if (drag.hit) {
        runRustAction(
          proposal({ ...drag, point: end, precise: e.altKey }),
          drag.boxes.map((b) => b.key),
        );
      } else {
        const r = rect(drag.start, end);
        const inside = boxes.filter((box) => {
          if (box.node) return false;
          const b = bounds([box]);
          return b.x >= r.x && b.y >= r.y && b.x + b.w <= r.x + r.w && b.y + b.h <= r.y + r.h;
        });
        const parent = drag.boxes[0]?.parent ?? inside[0]?.parent;
        useEditorStore
          .getState()
          .selectMultiple([
            ...new Set(
              [...drag.boxes, ...inside.filter((b) => b.parent === parent)].map((b) => b.key),
            ),
          ]);
      }
    },
  };
  const overlay = (
    <svg
      aria-hidden
      className="absolute inset-0 h-full w-full pointer-events-none text-primary"
      stroke="currentColor"
      fill="none"
      strokeWidth={1.6}
    >
      {container && (
        <g
          transform={`translate(${x + container.x * zoom} ${y + container.y * zoom}) rotate(${container.rotation})`}
        >
          <RustContour item={container} box={container} zoom={zoom} parent />
        </g>
      )}
      {hover && !drag && !context.menu && boxes.includes(hover) && !ids.includes(hover.key) && (
        <g
          transform={`translate(${x + hover.x * zoom} ${y + hover.y * zoom}) rotate(${hover.rotation})`}
        >
          <RustContour item={hover} box={hover} zoom={zoom} hover />
        </g>
      )}
      <g ref={outline}>
        {selected.map((item) => {
          const box = preview(item, drag?.source === elements ? drag : null);
          const w = box.w * zoom,
            h = box.h * zoom;
          return (
            <g
              className={container ? 'text-success' : undefined}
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
                  <rect x={w - 5} y={h - 5} width={10} height={10} className="fill-card" />
                </>
              )}
            </g>
          );
        })}
      </g>
      {drag && !drag.hit && (
        <g transform={`translate(${x} ${y}) scale(${zoom})`}>
          <rect
            x={rect(drag.start, drag.point).x}
            y={rect(drag.start, drag.point).y}
            width={rect(drag.start, drag.point).w}
            height={rect(drag.start, drag.point).h}
            strokeWidth={1 / zoom}
            className="fill-primary/10"
          />
        </g>
      )}
    </svg>
  );
  return {
    editorStage,
    handlers,
    overlay: (
      <>
        {overlay}
        {context.menu}
      </>
    ),
  };
}
