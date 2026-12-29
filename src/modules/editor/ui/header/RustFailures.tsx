import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bug, ChevronDown, ChevronRight, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import type { ScriptFailure } from '@/shared/contracts/rust/ScriptFailure';
import { IconButton } from '@/shared/ui/IconButton';
import { Button } from '@/shared/ui/Button';
import Modal from '@/shared/ui/dialog/Modal';
import { loadFailures } from '../../api/rustFailures';
import { failureTargets, findFailure, failureReason } from '../../lib/rustFailures';
import { useEditorStore } from '../../model/editorStore';
import { canEditRustDraft } from '../../model/rustEditAccess';

const ScriptDialog = dynamic(() => import('../workspace/RustScriptDialog'), { ssr: false });
const title = 'Сбои скриптов';
type Match = NonNullable<ReturnType<typeof findFailure>>;
const date = (s: string) => new Date(s).toLocaleString('ru-RU');
const grid = 'grid grid-cols-[1.2fr_2fr_1.2fr_1.7fr_3rem] items-center gap-3 text-left';

function Row({
  failure: f,
  match,
  open,
}: {
  failure: ScriptFailure;
  match?: Match;
  open: (m: Match) => void;
}) {
  const [expanded, toggle] = useState(false);
  const kind = f.kind === 'action' ? 'Действие' : f.kind === 'reaction' ? 'Реакция' : 'Формула';
  const name =
    f.kind === 'reaction' ? (!f.componentId ? f.id : match?.data.name || f.name) : f.name;
  return (
    <li className="border-t">
      <div className="flex items-center gap-1 py-1">
        <IconButton
          label={(expanded ? 'Скрыть подробности' : 'Подробности') + ' · ' + name}
          icon={expanded ? ChevronDown : ChevronRight}
          aria-expanded={expanded}
          onClick={() => toggle(!expanded)}
        />
        <button
          type="button"
          className={
            grid +
            ' min-w-0 flex-1 rounded-md py-2 pr-2 text-sm [overflow-wrap:anywhere] hover:bg-muted'
          }
          onClick={() => (match ? open(match) : toggle(!expanded))}
          aria-expanded={!match ? expanded : undefined}
          title={match ? 'Открыть скрипт в текущей схеме' : 'Показать подробности'}
        >
          <span className="text-xs tabular-nums">{date(f.lastAt)}</span>
          <span>
            <span className="block text-xs text-muted-foreground">{kind}</span>
            <span className={match ? 'text-primary underline underline-offset-2' : 'font-medium'}>
              {name}
            </span>
          </span>
          <span>{f.component || f.componentId || '—'}</span>
          <span>{failureReason(f.reason)}</span>
          <span className="text-right font-medium tabular-nums">{f.count}</span>
        </button>
      </div>
      {expanded && (
        <div className="mb-2 space-y-1 rounded-md bg-muted px-4 py-3 text-sm [overflow-wrap:anywhere]">
          <p className="whitespace-pre-wrap">{f.message}</p>
          <p className="text-xs text-muted-foreground">Первый сбой · {date(f.firstAt)}</p>
          {f.kind === 'reaction' && f.componentId && <p>Тег · {f.name}</p>}
          <p className="text-xs">{f.id}</p>
          {f.componentId && !match && <p>Скрипт не найден в открытой схеме.</p>}
        </div>
      )}
    </li>
  );
}

export function RustFailures({ projectId }: { projectId: number }) {
  const [open, setOpen] = useState(false);
  const [hidden, hide] = useState(false);
  const forbidden = useCallback(() => {
    hide(true);
    toast.error('Нет прав на просмотр сбоев скриптов');
  }, []);
  if (hidden) return null;
  return (
    <>
      <Button size="sm" aria-label={title} title={title} onClick={() => setOpen(true)}>
        <Bug size={16} aria-hidden />
        <span className="hidden min-[1550px]:inline">{title}</span>
      </Button>
      {open && (
        <Failures projectId={projectId} close={() => setOpen(false)} forbidden={forbidden} />
      )}
    </>
  );
}

function Failures({
  projectId,
  close,
  forbidden,
}: {
  projectId: number;
  close: () => void;
  forbidden: () => void;
}) {
  const [rows, setRows] = useState<ScriptFailure[]>();
  const [message, setMessage] = useState('');
  const [revision, refresh] = useState(0);
  const [script, show] = useState<Match>();
  const scene = useEditorStore((s) => s.scene);
  const elements = useEditorStore((s) => s.elements);
  const busy = useEditorStore((s) => s.isSaving || !!s.versionPreview || s.sceneSource !== 'draft');
  const targets = useMemo(
    () =>
      scene?.project_id === projectId && scene.backend === 'rust'
        ? failureTargets(scene.id, elements)
        : new Map(),
    [scene, projectId, elements],
  );
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void loadFailures(projectId, signal)
      .then((data) => {
        if (signal.aborted) return;
        if (data === 'forbidden') return forbidden();
        if (data === 'offline') setMessage('Проект не в эксплуатации');
        else setRows(data);
      })
      .catch(() => {
        if (!signal.aborted) setMessage('Не удалось загрузить сбои скриптов. Повторите запрос.');
      });
    return () => controller.abort();
  }, [projectId, revision, forbidden]);
  if (script)
    return (
      <ScriptDialog
        id={script.id}
        component={script.component}
        initial={script.data}
        disabled={script.readonly || busy || !canEditRustDraft()}
        title={title}
        close={() => show(undefined)}
      />
    );
  const loading = !rows && !message;
  return (
    <Modal
      open
      onClose={close}
      title={title}
      description="После успешного запуска запись остаётся. Смотрите время последнего сбоя."
      size="xl"
      footer={
        <>
          <Button
            size="sm"
            disabled={loading}
            onClick={() => {
              setRows(undefined);
              setMessage('');
              refresh(revision + 1);
            }}
          >
            <RefreshCw size={14} aria-hidden />
            Обновить
          </Button>
          <Button size="sm" onClick={close}>
            Закрыть
          </Button>
        </>
      }
    >
      {!rows?.length ? (
        <p role="status" className="py-8 text-center text-sm text-muted-foreground">
          {loading
            ? 'Загрузка…'
            : message || 'С последнего выпуска или перезапуска сервера сбоев не было.'}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <div className="min-w-[670px]">
            <div className={grid + ' pb-2 pl-9 pr-2 text-xs font-medium text-muted-foreground'}>
              <span>Последний сбой</span>
              <span>Скрипт</span>
              <span>Компонент</span>
              <span>Причина</span>
              <span className="text-right">Раз</span>
            </div>
            <ul>
              {rows.map((f) => (
                <Row
                  key={JSON.stringify([f.kind, f.id, f.reason])}
                  failure={f}
                  match={findFailure(f, targets)}
                  open={show}
                />
              ))}
            </ul>
          </div>
        </div>
      )}
    </Modal>
  );
}
