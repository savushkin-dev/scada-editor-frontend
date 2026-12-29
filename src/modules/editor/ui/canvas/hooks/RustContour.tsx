import { useId } from 'react';
import { measureText, rustMirror, circleRadius, type LeafElement } from '@/core/scene';
import { arcPath, linePath, linePoints, arrowPoints } from '../../../lib/rustHit';
import { rustPolygonPoints } from '../../../lib/rustAppearance';
import type { HandleBox } from '../../../lib/rustCanvasLayout';
import type { Box } from '../../../lib/rustGeometry';

function outline(el: LeafElement) {
  const vectorEffect = 'non-scaling-stroke';
  const w = el.w || 80,
    h = el.h || 40;
  if (el.type === 'text') {
    const size = measureText(el);
    return <rect vectorEffect={vectorEffect} width={size.w} height={size.h} />;
  }
  if (el.type === 'circle') {
    const r = circleRadius(el.radius, el.w);
    return <circle vectorEffect={vectorEffect} cx={r} cy={r} r={r} />;
  }
  if (el.type === 'polygon') {
    const points = rustPolygonPoints(el);
    return <polygon vectorEffect={vectorEffect} points={points.join(' ')} />;
  }
  if (el.type === 'arc')
    return (
      <path
        vectorEffect={vectorEffect}
        d={arcPath(el)}
        fill={el.innerRadius || el.arcClosed ? undefined : 'none'}
      />
    );
  if (el.type === 'line' || el.type === 'curve') {
    const p = linePoints(el);
    return (
      <>
        <path fill="none" vectorEffect={vectorEffect} d={linePath(el, p)} />
        {el.arrowStart && (
          <polygon vectorEffect={vectorEffect} points={arrowPoints(el, p, true).join(' ')} />
        )}
        {el.arrowEnd && (
          <polygon vectorEffect={vectorEffect} points={arrowPoints(el, p).join(' ')} />
        )}
      </>
    );
  }
  if (el.type === 'path' && el.d) return <path vectorEffect={vectorEffect} d={el.d} />;
  return (
    <rect
      vectorEffect={vectorEffect}
      width={w}
      height={h}
      ry={el.ry}
      rx={el.rx ?? (el.type === 'gauge' ? 6 : 0)}
      transform={'rotate(' + (el.rotate ?? 0) + ')'}
    />
  );
}

// Единый силуэт для всех видимых частей. Маска убирает линии внутри
// пересекающихся фигур, два штриха дают контраст на светлом и тёмном фоне.
export function RustContour({
  drawing = false,
  hover = false,
  parent = false,
  item,
  box,
  zoom,
}: {
  drawing?: boolean;
  hover?: boolean;
  parent?: boolean;
  item: HandleBox;
  box: Box;
  zoom: number;
}) {
  const id = useId();
  const root = item.view;
  function draw(part: HandleBox, top = false): React.ReactNode {
    const el = part.view;
    if (el.type === 'text' && !item.textOnly) return null;
    const group = el.type === 'group' && 'groupTransform' in el ? el.groupTransform : undefined;
    const children = part.parts ?? [];
    const mirror = rustMirror(el);
    const transform = top
      ? ''
      : `translate(${el.x} ${el.y}) rotate(${group?.rotation ?? el.rustRotation ?? 0})`;
    return (
      <g
        key={el.key}
        transform={
          mirror
            ? `${transform} translate(${mirror.x} ${mirror.y}) scale(${mirror.sx} ${mirror.sy})`
            : transform
        }
      >
        {children.length ? (
          <g transform={`scale(${group?.scaleX ?? 1} ${group?.scaleY ?? 1})`}>
            {children.map((k) => draw(k))}
          </g>
        ) : (
          outline(el as LeafElement)
        )}
      </g>
    );
  }
  const sx = !item.w || (item.node && !root.rustInstance) ? 1 : box.w / item.w;
  const sy = !item.h || (item.node && !root.rustInstance) ? 1 : box.h / item.h;
  return (
    <g
      data-rust-contour={root.type}
      data-highlight={drawing ? 'drawing' : parent ? 'parent' : hover ? 'hover' : 'selected'}
      opacity={hover ? 0.48 : 1}
      strokeLinejoin="round"
      strokeLinecap={parent ? 'butt' : 'round'}
    >
      <defs>
        <g
          id={id}
          transform={`scale(${zoom * sx} ${zoom * sy}) translate(${item.offset?.x ?? 0} ${item.offset?.y ?? 0})`}
        >
          {draw(item, true)}
        </g>
        <mask
          id={id + '-edge'}
          maskUnits="userSpaceOnUse"
          x="-100%"
          y="-100%"
          width="300%"
          height="300%"
        >
          <rect x="-100%" y="-100%" width="300%" height="300%" fill="white" stroke="none" />
          <use href={'#' + id} fill="black" stroke="none" />
        </mask>
      </defs>
      {drawing && <use href={'#' + id} fill="currentColor" fillOpacity={0.2} stroke="none" />}
      <g mask={'url(#' + id + '-edge)'} strokeDasharray={parent ? '8 5' : undefined}>
        <use
          href={'#' + id}
          strokeWidth={parent ? 10 : hover ? 3 : 7}
          className="stroke-background"
        />
        <use href={'#' + id} strokeWidth={parent ? 8 : hover ? 1.6 : 4} />
      </g>
    </g>
  );
}
