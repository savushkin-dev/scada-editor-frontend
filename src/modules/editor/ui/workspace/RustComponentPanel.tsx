import { RustVisualSection } from './RustVisualSection';
import { useDrawingFocus } from '../../model/rustDrawingFocus';
import { useEffect, useState, type ReactNode } from 'react';
import { getElementIndex, getRenderedElement, type DiagramElement } from '@/core/scene';
import type { Component } from '@/shared/contracts/rust/Component';
import { Field } from '@/shared/ui/field/Field';
import { NumberInput } from '@/shared/ui/field/NumberInput';
import { PickerSelect } from '@/shared/ui/field/PickerSelect';
import { PropertiesPanel } from '../properties-panel';
import { useEditorStore } from '../../model/editorStore';
import { editRustNode } from '../../model/rustNodes';
import { previewElements } from '../../model/rustFramePreview';
import { RustAppearance } from './RustAppearance';
import { RustComponentTags } from './RustComponentTags';
import { ScriptTools } from './RustComponentTools';
import { RustEvents } from './RustEvents';
import { RustFrames } from './RustFrames';
import { RustMenuSettings } from './RustMenuSettings';
import { RustNodeProperties } from './RustNodeProperties';

function hiddenInFrame(elements: DiagramElement[], element: DiagramElement) {
  const { byKey } = getElementIndex(elements);
  let current: DiagramElement | undefined = element;
  while (current) {
    if (getRenderedElement(current).visible === false) return true;
    current = current.parentKey ? byKey[current.parentKey] : undefined;
  }
  return false;
}

function DrawingFields({
  component,
  id,
  geometry,
}: {
  component: Component;
  id: string;
  geometry: ReactNode;
}) {
  const [choice, select] = useState<{ key: string }>();
  const chosen = choice?.key;
  const elements = useEditorStore(previewElements);
  const visual = elements.find((e) => e.key === id)?.rustDrawing ?? component;
  const shapes = visual.drawing.filter((s) => s.kind !== 'group');
  const shape = shapes.find((s) => s.key === chosen);
  const element =
    shape &&
    elements.find(
      (e) => e.rustShape?.component === component.key && e.rustShape.shape === shape.key,
    );
  const focused = chosen && chosen === shape?.key ? element?.key : undefined;
  useEffect(() => {
    if (!focused) return;
    useDrawingFocus.setState({ key: focused });
    return () => useDrawingFocus.setState(null);
  }, [focused, choice]);
  if (!shapes.length)
    return (
      <>
        <p className="text-xs text-muted-foreground">В рисунке компонента пока нет фигур.</p>
        {geometry}
      </>
    );
  const frame = visual.frames.find((f) => f.key === visual.initialFrame);
  const picker = (
    <>
      <Field label="Фигура рисунка" size="sm">
        <PickerSelect
          aria-label="Фигура рисунка"
          className="w-full"
          placeholder="Выберите фигуру"
          items={shapes.map((s, i) => ({
            value: s.key,
            label: i + 1 + ' · ' + (s.name || s.kind),
          }))}
          value={shape?.key ?? null}
          onValueChange={(key) => select({ key })}
        />
      </Field>
      <p className="text-xs text-muted-foreground">
        {frame ? 'Просмотр кадра «' + frame.name + '»' : 'Базовый рисунок'}
      </p>
      {focused && element && hiddenInFrame(elements, element) && (
        <p role="status" className="text-xs text-warning">
          Фигура скрыта в текущем кадре.
        </p>
      )}
    </>
  );
  if (!element || !shape)
    return (
      <>
        <RustVisualSection section="appearance" title="Внешний вид">
          {picker}
        </RustVisualSection>
        {geometry}
      </>
    );
  return (
    <RustAppearance
      picker={picker}
      geometry={geometry}
      key={element.key}
      component={visual}
      shape={shape}
      id={element.key}
      ownerId={id}
    />
  );
}

function Names({ title, items }: { title: string; items: { key: string; name: string }[] }) {
  return (
    <section className="space-y-1">
      <h3 className="font-medium">
        {title} · {items.length}
      </h3>
      {!!items.length && (
        <ul className="space-y-1 text-xs text-muted-foreground">
          {items.map((item) => (
            <li className="break-words" key={item.key}>
              {item.name}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// Общая навигация PropertiesPanel, запись через команды Rust с проверкой черновика.
export function RustComponentPanel({
  node,
  disabled,
  children,
}: {
  node: DiagramElement;
  disabled: boolean;
  children: ReactNode;
}) {
  const component = node.rustDrawing;
  if (!component)
    return (
      <fieldset key={node.key} disabled={disabled} className="min-w-0 space-y-3">
        {children}
        <RustNodeProperties node={node} />
      </fieldset>
    );
  const tools = { component, id: node.key, disabled, root: false };
  const initial = component.frames.find((f) => f.key === component.initialFrame);
  return (
    <PropertiesPanel
      element={node}
      renderTab={(tab) => (
        <fieldset
          key={tab}
          disabled={disabled}
          className={tab === 'visual' ? 'min-w-0' : 'min-w-0 space-y-3'}
        >
          {tab === 'visual' && (
            <>
              <DrawingFields
                key={node.key}
                component={component}
                id={node.key}
                geometry={children}
              />
              <RustVisualSection section="placement" title="Расположение и иерархия">
                <label className="block space-y-1 text-xs font-medium">
                  Порядок слоя
                  <NumberInput
                    className="w-full"
                    value={component.zIndex ?? 0}
                    min={-2147483648}
                    max={2147483647}
                    step={1}
                    onCommit={(zIndex) => editRustNode(node.key, { zIndex })}
                  />
                </label>
                <RustNodeProperties node={node} section="placement" />
              </RustVisualSection>
              <RustVisualSection section="menu" title="Меню монитора">
                <RustMenuSettings {...tools} />
              </RustVisualSection>
            </>
          )}
          {tab === 'states' && (
            <>
              <RustFrames {...tools} />
              <p className="text-xs text-muted-foreground">
                При открытии — {initial?.name ?? 'базовый рисунок'}
              </p>
              <Names title="Состояния" items={component.frames} />
            </>
          )}
          {tab === 'properties' && (
            <>
              <RustNodeProperties node={node} section="address" />
              <RustComponentTags {...tools} />
              <Names title="Свойства" items={component.properties} />
              <Names title="Внутренние теги" items={component.internalTags} />
            </>
          )}
          {tab === 'scripts' && (
            <>
              <ScriptTools {...tools} scope={tab} />
              <Names title="Действия" items={component.actions} />
              <Names title="Реакции" items={component.reactions} />
            </>
          )}
          {tab === 'bindings' && (
            <>
              <ScriptTools {...tools} scope={tab} />
              <Names title="Привязки" items={component.bindings} />
            </>
          )}
          {tab === 'events' && <RustEvents component={component} id={node.key} />}
        </fieldset>
      )}
    />
  );
}
