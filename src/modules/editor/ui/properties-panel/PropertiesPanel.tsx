'use client';

import React, { useState } from 'react';
import { DiagramElement } from '@/core/scene';
import { getRenderedElement } from '@/core/scene';
import { BindingsTab } from './bindings/BindingsTab';
import { EventsTab } from './events/EventsTab';
import { useEditorStore } from '../../model/editorStore';
import { PanelHeader } from './PanelHeader';
import { tabPanelProps } from '@/shared/ui/Tabs';
import { PANEL_TABS_ID, PanelTabs, type TabType } from './PanelTabs';
import { baseAddButtonClasses } from './panelClasses';
import { PropertiesTab } from './tabs/PropertiesTab';
import { ScriptsTab } from './tabs/ScriptsTab';
import { StatesTab } from './tabs/StatesTab';
import { VisualTab } from './tabs/VisualTab';

interface PropertiesPanelProps {
  element: DiagramElement | null;
  renderTab?: (tab: TabType) => React.ReactNode;
}

/**
 * Панель свойств одного выбранного элемента: заголовок, вкладки и их содержимое.
 *
 * Вкладка живёт здесь и переживает выбор другого элемента, а содержимое пересоздаётся по
 * ключу элемента — локальное состояние вкладок (порядок свойств при перетаскивании,
 * выбор тега для ячейки) к новому элементу не переезжает.
 */
export const PropertiesPanel: React.FC<PropertiesPanelProps> = ({ element, renderTab }) => {
  const [activeTab, setActiveTab] = useState<TabType>('visual');
  if (!element) return null;
  return (
    <div
      key={element.key}
      className={
        renderTab
          ? 'contents'
          : 'h-full flex flex-col bg-card/70 backdrop-blur-sm border-l border-border overflow-hidden'
      }
    >
      {!renderTab && <PanelHeader element={element} />}
      {renderTab ? (
        <div className="sticky top-0 z-10 bg-card [&>div]:px-0 [&>div]:py-1 [&_[role=tablist]]:gap-1">
          <PanelTabs activeTab={activeTab} onChange={setActiveTab} />
        </div>
      ) : (
        <PanelTabs activeTab={activeTab} onChange={setActiveTab} />
      )}
      <div
        {...tabPanelProps(PANEL_TABS_ID, activeTab)}
        className={
          renderTab
            ? 'space-y-3 text-sm'
            : 'flex-1 overflow-y-auto custom-scrollbar px-4 py-5 space-y-5 text-sm'
        }
      >
        {renderTab ? renderTab(activeTab) : <ElementTab element={element} activeTab={activeTab} />}
      </div>
    </div>
  );
};
function ElementTab({ element, activeTab }: { element: DiagramElement; activeTab: TabType }) {
  // Подписка нужна для обновления при смене состояния. Сам вид кэшируется в getRenderedElement.
  useEditorStore((s) => s.currentComponentStateByElementKey[element.key]);
  const renderedElementValues = getRenderedElement(element) as unknown as Record<string, unknown>;
  return (
    <>
      {/* Визуальные параметры */}
      {activeTab === 'visual' && <VisualTab element={element} values={renderedElementValues} />}
      {/* Состояния */}
      {activeTab === 'states' && <StatesTab element={element} />}
      {/* Свойства */}
      {activeTab === 'properties' && <PropertiesTab element={element} />}
      {/* Скрипты */}
      {activeTab === 'scripts' && <ScriptsTab element={element} />}
      {/* Привязки (JS-скрипты режима монитора) */}
      {activeTab === 'bindings' && (
        <BindingsTab element={element} addButtonClasses={baseAddButtonClasses} />
      )}
      {/* События (onClick/onDoubleClick — JS режима монитора) */}
      {activeTab === 'events' && <EventsTab element={element} />}
    </>
  );
}
