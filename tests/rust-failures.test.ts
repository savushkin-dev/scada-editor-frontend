import { afterEach, expect, it, vi } from 'vitest';
import type { DiagramElement } from '@/core/scene';
import type { ScriptFailure } from '@/shared/contracts/rust/ScriptFailure';
import { failureReason, failureTargets, findFailure } from '@/modules/editor/lib/rustFailures';
import { loadFailures } from '@/modules/editor/api/rustFailures';

afterEach(() => vi.unstubAllGlobals());
it.each([
  [403, 'forbidden'],
  [404, 'offline'],
] as const)('различает отказ и остановленный проект (%i)', async (status, state) => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(null, { status })),
  );
  expect(await loadFailures(7, new AbortController().signal)).toBe(state);
});
it('не выдаёт повреждённый ответ за отсутствие сбоев', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ failures: [{}] })),
  );
  await expect(loadFailures(7, new AbortController().signal)).rejects.toThrow();
});
it('показывает незнакомую причину как прочую', () => {
  expect(failureReason('toString' as ScriptFailure['reason'])).toBe('Прочее');
  expect(failureReason('queue')).toBe('Очередь полна, запуск пропущен');
});
it('сопоставляет реакцию по схеме, полному пути и ключу, включая схему с параметрами', () => {
  const component = { reactions: [{ key: 'r', name: 'Сброс', writes: [], script: 'return;' }] };
  const targets = failureTargets(12, [
    { key: 'rust:12/root/base/components/unit/components/pump', rustDrawing: component },
  ] as unknown as DiagramElement[]);
  const lookup = (componentId: string) =>
    findFailure(
      { componentId, kind: 'reaction', id: componentId + '#r' } as ScriptFailure,
      targets,
    );
  expect(lookup('12?line=1/unit/pump')?.data.name).toBe('Сброс');
  expect(lookup('13/unit/pump')).toBeUndefined();
  expect(lookup('12/pump')).toBeUndefined();
  expect(findFailure({ id: 'P1.ST', kind: 'reaction' } as ScriptFailure, targets)).toBeUndefined();
});
