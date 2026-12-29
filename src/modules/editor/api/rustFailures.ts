import type { ScriptFailureList } from '@/shared/contracts/rust/ScriptFailureList';
import { SCRIPT_FAILURES_MAX } from '@/shared/contracts/rust/constants';

export async function loadFailures(projectId: number, signal: AbortSignal) {
  const response = await fetch('/api/runtime/rust/projects/' + projectId + '/script-failures', {
    signal,
    cache: 'no-store',
  });
  if (response.status === 403) return 'forbidden';
  if (response.status === 404) return 'offline';
  if (!response.ok) throw Error();
  const { failures }: ScriptFailureList = await response.json();
  if (
    !Array.isArray(failures) ||
    failures.some(
      (f) =>
        !f ||
        !['kind', 'name', 'id', 'reason', 'firstAt', 'lastAt', 'message'].every(
          (k) => typeof f[k as keyof typeof f] === 'string',
        ) ||
        !Number.isSafeInteger(f.count) ||
        [f.component, f.componentId].some((s) => s != null && typeof s !== 'string'),
    )
  )
    throw Error();
  return failures.slice(0, SCRIPT_FAILURES_MAX);
}
