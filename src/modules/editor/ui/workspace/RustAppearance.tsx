import { type ReactNode } from 'react';
import { RustVisualSection } from './RustVisualSection';
import { RustOpacity } from './RustOpacity';
import type { Component } from '@/shared/contracts/rust/Component';
import type { Shape } from '@/shared/contracts/rust/Shape';
import { editRustProperty } from '../../model/editRustProperty';
import { RustExtraAppearance } from './RustExtraAppearance';
import { ColorField } from '@/shared/ui/field/ColorField';
import { NumberInput } from '@/shared/ui/field/NumberInput';
import { TextInput } from '@/shared/ui/field/TextInput';
import { Checkbox } from '@/shared/ui/field/Checkbox';
import { Select } from '@/shared/ui/field/Select';
import { historyEditing } from '../../model/historyGroup';
import { hasCaption, initialProps, type PropertyEdit } from '../../lib/rustProperties';

export function RustAppearance({
  component,
  shape,
  id,
  ownerId,
  geometry,
  picker,
}: {
  component: Component;
  shape: Shape;
  id: string;
  ownerId?: string;
  geometry: ReactNode;
  picker?: ReactNode;
}) {
  const { kind } = shape;
  if (kind === 'group') return geometry;
  const props = { ...shape.props, ...initialProps(component, shape) };
  const change = (style: Extract<PropertyEdit, { style: unknown }>['style']) =>
    editRustProperty(id, { style }, ownerId);
  const { color, number } = appearanceFields(props, change);
  const caption = hasCaption(shape);
  const textColor =
    kind === 'text'
      ? color('color', 'Цвет текста')
      : [
          'rectangle',
          'circle',
          'button',
          'checkbox',
          'toggle',
          'progressBar',
          'gauge',
          'chart',
          'table',
          'trend',
          'input',
          'dropdown',
        ].includes(kind) && color('textColor', 'Цвет текста');

  return (
    <>
      <RustVisualSection section="appearance" title="Внешний вид">
        {picker}
        {[
          'rectangle',
          'circle',
          'polygon',
          'path',
          'arc',
          'button',
          'checkbox',
          'progressBar',
          'toggle',
          'slider',
          'gauge',
        ].includes(kind) &&
          color(
            'color',
            ['rectangle', 'circle', 'polygon', 'path', 'arc'].includes(kind)
              ? 'Заливка'
              : 'Основной цвет',
          )}

        {[
          'checkbox',
          'progressBar',
          'toggle',
          'slider',
          'dropdown',
          'input',
          'gauge',
          'chart',
          'table',
          'trend',
        ].includes(kind) && color('backgroundColor', 'Фон')}
        {kind === 'chart' && (
          <>
            {color('barColor', 'Цвет данных')}
            {color('gridColor', 'Сетка')}
          </>
        )}
        {kind === 'trend' && color('gridColor', 'Сетка')}
        {kind === 'table' && color('headerColor', 'Заголовок')}

        {[
          'rectangle',
          'circle',
          'polygon',
          'line',
          'curve',
          'path',
          'trend',
          'progressBar',
          'arc',
          'checkbox',
          'input',
          'dropdown',
          'gauge',
          'chart',
          'table',
        ].includes(kind) && color('strokeColor', 'Контур')}

        {['rectangle', 'circle', 'polygon', 'line', 'curve', 'arc', 'path'].includes(kind) &&
          number('strokeWidth', 'Толщина контура, px', props.strokeWidth ?? 1)}

        <RustOpacity
          value={(props.opacity ?? 1) * 100}
          change={(n) => change({ opacity: n / 100 })}
        />
        <Checkbox
          label="Показывать фигуру"
          checked={props.visible !== false}
          onChange={(e) => change({ visible: e.target.checked })}
        />
      </RustVisualSection>
      {(caption || textColor) && (
        <RustVisualSection section="text" title="Текст">
          {textColor}
          {caption && (
            <>
              <label className="block space-y-1 text-xs font-medium">
                Надпись
                <TextInput
                  {...historyEditing}
                  className="w-full"
                  value={props.text ?? ''}
                  onCommit={(text) => change({ text })}
                />
              </label>
              <div className="flex items-end gap-3">
                {kind !== 'toggle' && number('fontSize', 'Шрифт, px', props.fontSize ?? 14)}
                {['rectangle', 'circle', 'text'].includes(kind) && (
                  <Checkbox
                    label="Жирный"
                    checked={!!props.bold}
                    onChange={(e) => change({ bold: e.target.checked })}
                  />
                )}
              </div>
              {kind === 'text' && (
                <Select
                  aria-label="Выравнивание"
                  value={props.align ?? 'left'}
                  options={[
                    { value: 'left', label: 'По левому краю' },
                    { value: 'center', label: 'По центру' },
                    { value: 'right', label: 'По правому краю' },
                  ]}
                  onValueChange={(v) =>
                    change({ align: v as typeof props.align, autoWidth: false })
                  }
                />
              )}
            </>
          )}
        </RustVisualSection>
      )}
      {geometry}
      {kind !== 'text' && !(['dropdown', 'checkbox', 'toggle'].includes(kind) && props.source) && (
        <RustVisualSection section="extra" title="Дополнительные настройки">
          {(kind === 'button' || kind === 'rectangle') && (
            <div className="grid grid-cols-2 gap-2">
              {kind === 'button' && number('rx', 'Радиус, px', props.rx ?? 0, 0)}
              {kind === 'rectangle' && (
                <>
                  {number('rx', 'Радиус X, px', props.rx ?? 0, 0)}
                  {number('ry', 'Радиус Y, px', props.ry ?? props.rx ?? 0, 0)}
                </>
              )}
            </div>
          )}
          {kind === 'arc' && (
            <Checkbox
              label="Замкнуть дугу"
              checked={!!props.arcClosed}
              onChange={(e) => change({ arcClosed: e.target.checked })}
            />
          )}

          <RustExtraAppearance kind={kind} component={component} props={props} change={change} />
        </RustVisualSection>
      )}
    </>
  );
}
function appearanceFields(
  props: Shape['props'],
  change: (style: Extract<PropertyEdit, { style: unknown }>['style']) => void,
) {
  function color(
    field:
      | 'color'
      | 'strokeColor'
      | 'textColor'
      | 'backgroundColor'
      | 'barColor'
      | 'gridColor'
      | 'headerColor',
    label: string,
  ) {
    const fallback = field === 'color' || field === 'backgroundColor' ? props.bg : undefined;
    return (
      <ColorField
        compact
        {...historyEditing}
        id={'rust-' + field}
        label={label}
        value={props[field] ?? fallback ?? ''}
        onChange={(v) => change({ [field]: v })}
      />
    );
  }
  function number(
    field: 'rx' | 'ry' | 'strokeWidth' | 'fontSize',
    label: string,
    value: number,
    min = 1,
    max = 1000,
  ) {
    return (
      <div
        className={
          field === 'strokeWidth' ? 'flex items-center justify-between gap-2' : 'min-w-0 space-y-1'
        }
      >
        <label htmlFor={'rust-' + field} className="text-xs font-medium">
          {label}
        </label>
        <NumberInput
          {...historyEditing}
          id={'rust-' + field}
          className={field === 'strokeWidth' ? 'w-20' : 'w-full'}
          min={min}
          max={max}
          value={value}
          onCommit={(n) => change({ [field]: n })}
        />
      </div>
    );
  }

  return { color, number };
}
