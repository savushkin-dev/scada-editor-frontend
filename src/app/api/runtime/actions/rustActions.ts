import { type NextRequest, NextResponse } from 'next/server';
import { proxyRustRead } from '@/server/proxy/rustReadProxy';
import { ACTION_LOG_PAGE_MAX } from '@/shared/contracts/rust/constants';
import type { ActionLogKind } from '@/shared/contracts/rust/ActionLogKind';

const kinds: ReadonlySet<string> = new Set<ActionLogKind>([
  'ACTION',
  'TAG_WRITE',
  'INTERNAL_WRITE',
]);
const invalid = (message: string) => NextResponse.json({ message }, { status: 400 });

export async function rustActions(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const id = sp.get('projectId');
  const common = sp.get('scope') === 'common';
  if (
    sp.getAll('projectId').length > 1 ||
    (id === null ? !common : !/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id)))
  )
    return invalid('Выберите проект');
  const from = sp.get('from') ?? '',
    to = sp.get('to') ?? '';
  if (!(Date.parse(from) < Date.parse(to))) return invalid('Некорректный период журнала');
  const q = new URLSearchParams({ from, to });
  const username = sp.get('username')?.trim();
  if (username) q.set('username', username);
  const kind = sp.get('kind');
  if (kind !== null) {
    if (!kinds.has(kind)) return invalid('Неизвестный вид действия');
    q.set('kind', kind);
  }
  const limit = sp.get('limit');
  if (limit !== null) {
    if (!/^[1-9]\d*$/.test(limit) || Number(limit) > ACTION_LOG_PAGE_MAX)
      return invalid('Недопустимый размер страницы');
    q.set('limit', limit);
  }
  const after = sp.get('after');
  if (after !== null) q.set('after', after);
  // Авторизацию общего журнала выполняет Rust по токену текущей сессии.
  if (common) {
    if (id !== null) q.set('projectId', id);
    return proxyRustRead(req, `/runtime/actions?${q}`);
  }
  return proxyRustRead(req, `/runtime/projects/${id}/actions?${q}`);
}
