import type { ScriptFailure } from '@/shared/contracts/rust/ScriptFailure';
import type { ScriptFailureReason } from '@/shared/contracts/rust/ScriptFailureReason';
import type { DiagramElement } from '@/core/scene';
import type { Component } from '@/shared/contracts/rust/Component';
import { scriptFields } from './rustComponentScripts';

const reasons: Record<ScriptFailureReason, string> = {
  timeout: 'Не уложился в срок',
  memory: 'Не хватило памяти',
  exception: 'Ошибка в скрипте',
  result: 'Неверный результат',
  queue: 'Очередь полна, запуск пропущен',
  writeRejected: 'Команда в ПЛК не выполнена',
  chain: 'Реакции вызывают друг друга по кругу',
  other: 'Прочее',
};
export const failureReason = (reason: ScriptFailureReason) =>
  Object.hasOwn(reasons, reason) ? reasons[reason] : reasons.other;

type Target = { id: string; component: Component; readonly: boolean };
// У корня суффикс /root. Пути дочерних компонентов начинаются сразу с ключа первого потомка.
export function failureTargets(sceneId: number, elements: DiagramElement[]) {
  const targets = new Map<string, Target>();
  function template(component: Component, path: string, id: string) {
    targets.set(path, { component, id, readonly: true });
    for (const child of component.children)
      if ('component' in child) template(child.component, path + '/' + child.component.key, id);
  }
  for (const element of elements) {
    if (!element.key.startsWith('rust:' + sceneId + '/root/')) continue;
    const segments = element.key.split('/components/').slice(1);
    const path = sceneId + '/' + (segments.join('/') || 'root');
    if (element.rustDrawing)
      targets.set(path, { id: element.key, component: element.rustDrawing, readonly: false });
    else if (element.rustTemplate) template(element.rustTemplate.document.root, path, element.key);
  }
  return targets;
}
export function findFailure(f: ScriptFailure, targets: Map<string, Target>) {
  if (!f.componentId || !f.id.startsWith(f.componentId + '#')) return;
  const path = f.componentId.replace(/\?[^/]*(?=\/)/, '');
  const target = targets.get(path);
  if (!target) return;
  const key = f.id.slice(f.componentId.length + 1);
  if (f.kind !== 'action' && f.kind !== 'reaction') return;
  const items = f.kind === 'action' ? target.component.actions : target.component.reactions;
  const item = items.find((i) => i.key === key);
  if (item) return { ...target, data: scriptFields(f.kind, item) };
}
