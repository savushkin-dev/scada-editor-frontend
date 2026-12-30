import { usePlacementPreview } from '../../model/rustPlacementPreview';
import { TextInput } from '@/shared/ui/field/TextInput';
import { historyEditing } from '../../model/historyGroup';
import { useEffect, useState } from 'react';
import { templateParams, type DiagramElement } from '@/core/scene';
import { LEVEL_MIN, LEVEL_MAX, VALUE_MAX_CHARS } from '@/shared/contracts/rust/constants';
import type { Value } from '@/shared/contracts/rust/Value';
import { Field } from '@/shared/ui/field/Field';
import { Input } from '@/shared/ui/field/Input';
import { PickerSelect } from '@/shared/ui/field/PickerSelect';
import { Select } from '@/shared/ui/field/Select';
import { Button } from '@/shared/ui/Button';
import { editRustNode } from '../../model/rustNodes';
import { useEditorStore } from '../../model/editorStore';

type Props = { node: DiagramElement };
function Address({ node }: Props) {
  const data = (node.rustInstance ?? node.rustDrawing)!;
  const label = node.rustInstance?.label ?? node.rustDrawing?.name ?? '';
  const device = data.device;
  const [kind, setKind] = useState(
    !device ? 'inherit' : 'absolute' in device ? 'absolute' : 'relative',
  );
  const [path, setPath] = useState(
    !device ? '' : 'absolute' in device ? device.absolute : device.relative,
  );
  return (
    <>
      <label className="block space-y-1 text-xs font-medium">
        {node.rustInstance ? 'Подпись' : 'Имя компонента'}
        <TextInput
          className="w-full"
          value={label}
          {...historyEditing}
          onCommit={(value) => {
            if (value.trim() !== label && (node.rustInstance || value.trim()))
              editRustNode(node.key, { label: value });
          }}
        />
      </label>
      <Field size="sm" label="Устройство">
        <Select
          className="w-full"
          size="sm"
          value={kind}
          onValueChange={setKind}
          options={[
            { value: 'inherit', label: 'Наследовать' },
            { value: 'relative', label: 'От родителя' },
            { value: 'absolute', label: 'Полный путь' },
          ]}
        />
      </Field>
      {kind !== 'inherit' && (
        <Field size="sm" label="Путь устройства">
          <Input size="sm" value={path} onChange={(e) => setPath(e.target.value)} />
        </Field>
      )}
      <Button
        size="sm"
        disabled={(kind !== 'inherit' && !path.trim()) || (!!node.rustDrawing && !label.trim())}
        onClick={() =>
          editRustNode(node.key, {
            device:
              kind === 'inherit'
                ? null
                : kind === 'relative'
                  ? { relative: path.trim() }
                  : { absolute: path.trim() },
          })
        }
      >
        Применить устройство
      </Button>
    </>
  );
}
function Parameter({
  node,
  field,
}: {
  node: DiagramElement;
  field: ReturnType<typeof templateParams>[number];
}) {
  const instance = node.rustInstance!;
  const { name, label, type } = field;
  const current = instance.args.find((a) => a.param === name);
  const [raw, setRaw] = useState(String(current?.value ?? field.value ?? ''));
  const numeric = Number(raw);
  const invalid =
    type === 'string'
      ? raw.length > VALUE_MAX_CHARS
      : type === 'bool'
        ? false
        : !raw.trim() ||
          !Number.isFinite(numeric) ||
          (type !== 'float' && !Number.isSafeInteger(numeric)) ||
          (type === 'level' && (numeric < LEVEL_MIN || numeric > LEVEL_MAX));
  function change(value?: Value) {
    const args = instance.args.filter((a) => a.param !== name);
    if (value !== undefined) args.push({ param: name, value });
    editRustNode(node.key, { args });
  }
  return (
    <div className="space-y-2">
      <Field size="sm" label={label}>
        {type === 'bool' ? (
          <Select
            className="w-full"
            value={raw}
            onValueChange={setRaw}
            options={[
              { value: 'true', label: 'Да' },
              { value: 'false', label: 'Нет' },
            ]}
          />
        ) : (
          <Input
            size="sm"
            type={type === 'string' ? 'text' : 'number'}
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
          />
        )}
      </Field>
      <p className="text-xs text-muted-foreground">
        {current ? 'Задано у экземпляра' : 'Из шаблона'} ·{' '}
        {type === 'level' ? 'Уровень 1–10' : type}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          disabled={invalid}
          onClick={() =>
            change(type === 'string' ? raw : type === 'bool' ? raw === 'true' : numeric)
          }
        >
          Применить
        </Button>
        <Button size="sm" disabled={!current} onClick={() => change()}>
          Из шаблона
        </Button>
      </div>
    </div>
  );
}

function ParentPicker({
  node,
  parent,
  parents,
}: Props & { parent: string; parents: { value: string; label: string }[] }) {
  const [target, set] = useState(parent);
  const moving = target !== parent && parents.some((p) => p.value === target);
  useEffect(() => {
    if (!moving) return;
    usePlacementPreview.setState({ source: node.key, target });
    return () => usePlacementPreview.setState(null);
  }, [target, moving, node.key]);
  return (
    <>
      <Field label="Родитель (координаты от него)" size="sm">
        <PickerSelect
          aria-label="Родитель компонента"
          placeholder="Компонент"
          className="w-full"
          items={parents}
          value={moving ? target : parent}
          onValueChange={set}
        />
      </Field>
      {moving && (
        <div className="space-y-2">
          <p className="text-xs break-words">
            Перенести «{node.label}» в «{parents.find((p) => p.value === target)?.label}»? Новый
            родитель отмечен пунктиром.
          </p>
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant="primary"
              onClick={() => editRustNode(node.key, { parent: target })}
            >
              Добавить внутрь
            </Button>
            <Button size="sm" onClick={() => set(parent)}>
              Отмена
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
export function RustNodeProperties({
  node,
  section,
}: Props & { section?: 'placement' | 'address' }) {
  const elements = useEditorStore((s) => s.elements);
  const instance = node.rustInstance;
  const doc = node.rustTemplate?.document;
  const parents = elements.flatMap((e) =>
    e.rustDrawing && e.key !== node.key && !e.key.startsWith(node.key + '/components/')
      ? [{ value: e.rustDrawing.key, label: e.rustDrawing.name }]
      : [],
  );
  const parent = elements.find((e) => e.key === node.parentKey)?.rustDrawing;
  const data = (instance ?? node.rustDrawing)!;
  return (
    <>
      {doc && instance && (
        <p className="text-sm break-words font-medium">
          {doc.name} · версия {instance.template.version}
        </p>
      )}
      {section !== 'address' && parent && parents.length > 1 && (
        <ParentPicker key={node.key} node={node} parent={parent.key} parents={parents} />
      )}
      {section !== 'address' && node.rustDrawing && (
        <Button
          size="sm"
          variant="primary"
          onClick={() =>
            useEditorStore.setState({
              rustParent: node.key,
              pendingPlacement: null,
              selectedIds: [],
            })
          }
        >
          Рисовать внутри компонента
        </Button>
      )}
      {section !== 'placement' && (
        <Address key={JSON.stringify([node.key, data.device])} node={node} />
      )}
      {instance && doc && (
        <div className="space-y-3 border-t border-border pt-3">
          <p className="text-xs text-muted-foreground">
            Рисунок закреплён в шаблоне. Параметры меняются только у этого экземпляра.
          </p>
          {templateParams(doc).map((field) =>
            field.type && field.value !== undefined ? (
              <Parameter
                key={JSON.stringify([
                  field.name,
                  instance.args.find((a) => a.param === field.name),
                ])}
                node={node}
                field={field}
              />
            ) : (
              <p key={field.name} className="text-sm">
                Недоступен параметр «{field.label}»
              </p>
            ),
          )}
        </div>
      )}
    </>
  );
}
