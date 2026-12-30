import type { DiagramElement, PropertySchema } from '@/core/scene';
import type { ShapeProps } from '@/shared/contracts/rust/ShapeProps';
import { useEditorStore } from '../../model/editorStore';
import { previewElements } from '../../model/rustFramePreview';
import { changeCommon } from '../../model/rustSelectionEdit';
import { elementPropertyMap, Z_INDEX_FIELD } from '../../lib/propertiesPanel';
import { initialProps } from '../../lib/rustProperties';
import { geometry } from '../../lib/rustGeometry';
import { historyEditing } from '../../model/historyGroup';
import { Checkbox } from '@/shared/ui/field/Checkbox';
import { NumberInput } from '@/shared/ui/field/NumberInput';
import { TextInput } from '@/shared/ui/field/TextInput';
import { ColorField } from '@/shared/ui/field/ColorField';
import { Select } from '@/shared/ui/field/Select';

const layer = { ...Z_INDEX_FIELD, min: -2147483648, max: 2147483647 };
function schema(el: DiagramElement): PropertySchema[] {
  const basic = ['rectangle', 'circle', 'polygon', 'arc', 'path'].includes(el.type);
  const fields = (el.type === 'faceplate' ? [] : elementPropertyMap[el.type])
    .filter((f) => !['label', 'alternateRow', 'alternateColor'].includes(f.key))
    .map((f) => {
      if (basic && ['bg', 'color'].includes(f.key)) return { ...f, key: 'color', label: 'Заливка' };
      return f;
    });
  return [
    layer,
    { key: 'visible', label: 'Показывать фигуру', type: 'boolean', defaultValue: true },
    {
      key: 'opacity',
      label: 'Непрозрачность, %',
      type: 'number',
      min: 0,
      max: 100,
      defaultValue: 100,
    },
    { key: 'w', label: 'Ширина', type: 'number', min: 1 },
    { key: 'h', label: 'Высота', type: 'number', min: 1 },
    ...fields,
  ];
}
export function RustCommonFields({ disabled }: { disabled: boolean }) {
  const ids = useEditorStore((s) => s.selectedIds);
  const elements = useEditorStore(previewElements);
  const wanted = new Set(ids);
  const selected = elements.filter((e) => wanted.has(e.key));
  const owner = selected[0]?.rustShape?.component;
  const c = elements.find((e) => e.rustDrawing?.key === owner)?.rustDrawing;
  if (
    !c ||
    selected.length !== ids.length ||
    selected.some((e) => e.rustShape?.component !== owner || e.parentKey !== selected[0].parentKey)
  )
    return null;
  const keys = new Set(selected.map((e) => e.rustShape!.shape));
  const values = c.drawing
    .filter((s) => keys.has(s.key))
    .map((s) => {
      const override = initialProps(c, s);
      const p = { ...s.props, ...override };
      const { w, h } = geometry(s, override);
      return { ...p, color: p.color ?? p.bg, opacity: (p.opacity ?? 1) * 100, w, h };
    });
  const schemas = selected.map(schema);
  const fields =
    ids.length === 1
      ? [layer]
      : schemas[0].filter(
          (f, i, all) =>
            all.findIndex((field) => field.key === f.key) === i &&
            schemas.every((list) => list.some((v) => v.key === f.key && v.type === f.type)) &&
            !(['value', 'checked'].includes(f.key) && values.some((v) => v.source)) &&
            !((f.key === 'w' || f.key === 'h') && values.some((v) => v[f.key as 'w' | 'h'] === 0)),
        );
  return (
    <fieldset
      key={JSON.stringify(ids)}
      disabled={disabled}
      className="min-w-0 space-y-2 border-t border-border py-2"
    >
      {ids.length > 1 && <legend className="text-xs font-semibold">Общие свойства</legend>}
      {fields.map((field) => {
        const key = field.key as keyof ShapeProps;
        const current = values.map(
          (v) => v[key] ?? (field.type === 'color' ? '' : field.defaultValue),
        );
        const shared = current.every((v) => v === current[0]) ? current[0] : undefined;
        const apply = (value: string | number | boolean) =>
          changeCommon(ids, key, key === 'opacity' ? Number(value) / 100 : value);
        const id = 'rust-shared-' + key;
        const placeholder = shared === undefined ? 'Разные значения' : '';
        if (field.type === 'color')
          return (
            <ColorField
              {...historyEditing}
              compact
              key={key}
              id={id}
              label={field.label}
              value={typeof shared === 'string' ? shared : undefined}
              onChange={apply}
            />
          );
        if (field.type === 'boolean')
          return (
            <Checkbox
              key={key}
              label={field.label}
              checked={shared === true}
              ref={(el) => {
                if (el) el.indeterminate = shared === undefined;
              }}
              onChange={(e) => apply(e.target.checked)}
            />
          );
        return (
          <div key={key} className="min-w-0 space-y-1">
            <label htmlFor={id} className="text-xs font-medium">
              {field.label}
            </label>
            {field.type === 'number' ? (
              <NumberInput
                {...historyEditing}
                id={id}
                className="w-full"
                min={field.min}
                max={field.max}
                step={field.step}
                value={typeof shared === 'number' ? shared : undefined}
                placeholder={placeholder}
                onCommit={apply}
              />
            ) : field.type === 'select' ? (
              <Select
                id={id}
                aria-label={field.label}
                value={typeof shared === 'string' ? shared : 'mixed'}
                options={[
                  ...(shared === undefined
                    ? [{ label: placeholder, value: 'mixed', disabled: true }]
                    : []),
                  ...(field.options ?? []),
                ]}
                onValueChange={apply}
              />
            ) : (
              <TextInput
                id={id}
                {...historyEditing}
                className="w-full"
                placeholder={placeholder}
                value={typeof shared === 'string' ? shared : ''}
                onCommit={apply}
              />
            )}
          </div>
        );
      })}
    </fieldset>
  );
}
