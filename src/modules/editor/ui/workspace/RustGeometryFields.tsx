import { useState } from 'react';
import { FlipHorizontal2, FlipVertical2, CircleHelp } from 'lucide-react';
import { IconButton } from '@/shared/ui/IconButton';
import { Field, useFieldContext } from '@/shared/ui/field/Field';
import { NumberInput } from '@/shared/ui/field/NumberInput';
import { RUST_MAX_COORDINATE } from '@/core/scene';
import { runRustAction } from '../../model/rustCanvas';
import type { Box } from '../../lib/rustGeometry';
import { RustVisualSection } from './RustVisualSection';
const fields = { w: 'Ширина', h: 'Высота', x: 'X', y: 'Y', rotation: 'Поворот, °' } as const;

function CoordinateInput({
  shapeKey,
  axis,
  value,
}: {
  shapeKey: string;
  axis: keyof Box;
  value: number;
}) {
  const field = useFieldContext();
  const size = axis === 'w' || axis === 'h';
  return (
    <NumberInput
      id={field?.id}
      className="min-w-0 w-full"
      value={value}
      min={size ? Math.min(value, 1) : -RUST_MAX_COORDINATE}
      max={size && value === 0 ? 0 : RUST_MAX_COORDINATE}
      displayPrecision={3}
      onCommit={(next) => runRustAction({ [axis]: next }, [shapeKey])}
    />
  );
}
export function RustGeometryFields({
  id,
  box,
  component = false,
}: {
  id: string;
  box: Partial<Box>;
  component?: boolean;
}) {
  const [help, setHelp] = useState(false);
  return (
    <RustVisualSection section="geometry" title={component ? 'Геометрия компонента' : 'Геометрия'}>
      <div className="grid grid-cols-2 items-end gap-x-2 gap-y-1">
        {(Object.keys(fields) as (keyof Box)[]).map((axis) => (
          <Field key={axis} label={fields[axis]} size="sm" className="min-w-0">
            <CoordinateInput shapeKey={id} axis={axis} value={box[axis] ?? 0} />
          </Field>
        ))}
        <div className="flex items-center justify-end gap-1">
          {!component && (
            <>
              <IconButton
                icon={FlipHorizontal2}
                variant="secondary"
                label="Отразить фигуру по горизонтали"
                onClick={() => runRustAction('flipX', [id])}
              />
              <IconButton
                icon={FlipVertical2}
                variant="secondary"
                label="Отразить фигуру по вертикали"
                onClick={() => runRustAction('flipY', [id])}
              />
            </>
          )}
          <div className="relative group">
            <IconButton
              size="xs"
              onClick={() => setHelp(!help)}
              onBlur={() => setHelp(false)}
              aria-expanded={help}
              icon={CircleHelp}
              label="Управление на холсте"
            />
            <div
              role="tooltip"
              className={`absolute z-20 bottom-full right-0 mb-1 w-48 rounded-md bg-card text-foreground p-2 text-xs shadow-lg border border-border group-hover:block ${help ? 'block' : 'hidden'}`}
            >
              {component
                ? 'Потяните угол рамки для изменения размера или круг для поворота.'
                : 'Shift + клик добавляет к выделению. Потяните угол рамки для изменения размера или круг для поворота.'}
            </div>
          </div>
        </div>
      </div>
    </RustVisualSection>
  );
}
