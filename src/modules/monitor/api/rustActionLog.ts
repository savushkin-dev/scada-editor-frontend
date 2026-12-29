import type { ActionLogPage } from '@/shared/contracts/rust/ActionLogPage';
import type { CommonActionLogQuery } from '@/shared/contracts/rust/CommonActionLogQuery';
import type { ActionLogFilter, ActionLogRecord } from './actionLog';

export async function fetchRustActionLog(
  filter: ActionLogFilter,
  after: string | undefined,
  limit: number,
  signal?: AbortSignal,
): Promise<{ rows: ActionLogRecord[]; next?: string; common: boolean }> {
  const { projectId, kind } = filter;
  const common = filter.rustJournal === 'common';
  if (!common && projectId == null) throw new Error('Выберите проект');
  if (kind === 'PROPERTY_WRITE' || kind === 'PROCEDURE')
    throw new Error('Неизвестный вид действия');
  const query: CommonActionLogQuery = {
    from: new Date(filter.from).toISOString(),
    to: new Date(filter.to).toISOString(),
    username: filter.username?.trim() || undefined,
    kind: kind || undefined,
    limit,
    after,
  };
  const q = new URLSearchParams();
  if (common) q.set('scope', 'common');
  if (projectId != null) q.set('projectId', String(projectId));
  for (const [key, value] of Object.entries(query))
    if (value !== undefined) q.set(key, String(value));
  const res = await fetch(`/api/runtime/actions?${q}`, { signal, cache: 'no-store' });
  if (!res.ok) {
    if (
      filter.rustJournal === 'projectWithFallback' &&
      (res.status === 409 || res.status === 404) &&
      !signal?.aborted
    ) {
      return fetchRustActionLog({ ...filter, rustJournal: 'common' }, after, limit, signal);
    }
    if (common && res.status === 403)
      throw new Error('Общий журнал доступен только администратору');
    if (common && res.status === 503)
      throw new Error(
        'Общий журнал недоступен. Проверьте подключение администратора и доступность базы данных.',
      );
    if (common && res.status === 404) throw new Error('Общий журнал недоступен на этом сервере');
    if (res.status === 403) throw new Error('Нет доступа к журналу этого проекта');
    if (!common && res.status === 409)
      throw new Error(
        'Проект не назначен ни одному экземпляру runtime. Обратитесь к администратору.',
      );
    if (res.status === 404) throw new Error('Проект не найден');
    if (res.status === 400) throw new Error('Проверьте фильтры и запросите журнал заново');
    if (res.status === 401) throw new Error('Сеанс истёк. Войдите снова');
    throw new Error(`Журнал недоступен (${res.status})`);
  }
  const page: ActionLogPage = await res.json().catch(() => null);
  if (
    !Array.isArray(page?.entries) ||
    (common &&
      page.entries.some(
        (e) =>
          !Number.isSafeInteger(e?.projectId) ||
          (e.projectId ?? 0) < 1 ||
          (projectId != null && e.projectId !== projectId),
      )) ||
    (page.next !== undefined &&
      (!page.next || typeof page.next !== 'string' || page.next === after))
  )
    throw new Error('Некорректный ответ журнала');
  const rows = page.entries.map(
    (entry): ActionLogRecord => ({
      ...entry,
      rust: true,
      projectId: projectId ?? entry.projectId ?? null,
      componentId: entry.componentId ?? null,
      component: entry.component ?? entry.componentId ?? null,
      target: entry.target ?? null,
      error: entry.error ?? null,
      tags: entry.tags.map(({ name, value }) =>
        entry.kind === 'ACTION' ? { arg: name, value } : { tag: name, value },
      ),
    }),
  );
  return { rows, next: page.next, common };
}
