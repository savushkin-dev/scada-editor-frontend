import { SaveButton } from './SaveButton';
import { useDocumentNotice } from '@/shared/ui/DocumentNotice';
import { Save } from 'lucide-react';
import { RustSceneFiles } from './RustSceneFiles';
import { useStore } from 'zustand';
import {
  Copy,
  ClipboardPaste,
  Group,
  Ungroup,
  Undo2,
  Redo2,
  Trash2,
  FlipHorizontal2,
  FlipVertical2,
  RotateCw,
  CopyPlus,
} from 'lucide-react';
import { useCurrentProjectGrant } from '@/core/access';
import { useEditorStore } from '../../model/editorStore';
import { runRustAction, rustUngroupTarget } from '../../model/rustCanvas';
import { TooltipBtn, ToolbarDivider } from './TooltipBtn';

export function RustCanvasTools() {
  const canEdit = useCurrentProjectGrant().edit;
  const disabled = useEditorStore(
    (s) => s.isSaving || !!s.versionPreview || s.sceneSource !== 'draft',
  );
  const promote = useEditorStore(
    (state) =>
      !state.isDirty && !state.versionPreview && state.scene?.rustVersionKind === 'autosave',
  );
  const save = useEditorStore((state) => state.exportScene);
  const sceneId = useEditorStore((s) => (s.scene?.backend === 'rust' ? s.scene.id : undefined));
  const gone = useDocumentNotice('scene', sceneId, null)?.type === 'gone';
  const count = useEditorStore((s) => s.selectedIds.length);
  const selected = useEditorStore((s) =>
    s.elements.find(
      (e) => e.key === s.selectedIds[0] && (e.rustShape || e.rustInstance || e.rustDrawing),
    ),
  );
  const canUngroup = useEditorStore((s) => !!rustUngroupTarget(s));
  const undo = useStore(useEditorStore.temporal, (s) => s.pastStates.length > 0);
  const redo = useStore(useEditorStore.temporal, (s) => s.futureStates.length > 0);
  if (!canEdit) return null;
  const tools = [
    [Undo2, 'Отменить (Ctrl+Z)', 'undo', !undo],
    [Redo2, 'Повторить (Ctrl+Y)', 'redo', !redo],
    [Copy, 'Копировать (Ctrl+C)', 'copy', !selected],
    [ClipboardPaste, 'Вставить (Ctrl+V)', 'paste', false],
    [CopyPlus, 'Дублировать (Ctrl+D)', 'duplicate', !selected],
    [
      Group,
      count < 2 ? 'Сгруппировать (Ctrl+G) · Выберите две фигуры с Shift' : 'Сгруппировать (Ctrl+G)',
      'group',
      count < 2,
    ],
    [Ungroup, 'Разгруппировать (Ctrl+Shift+G)', 'ungroup', !canUngroup],
    [
      RotateCw,
      'Повернуть на 90°',
      {
        rotation:
          ((selected?.rustRotation ??
            selected?.rustDrawing?.place.rotation ??
            selected?.rustInstance?.place.rotation ??
            0) +
            90) %
          360,
      },
      !selected || count !== 1,
    ],
    [FlipHorizontal2, 'Отразить по горизонтали (Shift + H)', 'flipX', !selected?.rustShape],
    [FlipVertical2, 'Отразить по вертикали (Shift + V)', 'flipY', !selected?.rustShape],
    [Trash2, 'Удалить (Delete)', 'delete', !selected],
  ] as const;
  return (
    <>
      {promote ? (
        <TooltipBtn
          label="Сохранить ручную версию"
          icon={<Save size={16} />}
          disabled={disabled || gone}
          onClick={() => void save()}
        />
      ) : (
        <SaveButton canSave={!!sceneId && !disabled && !gone} />
      )}
      <RustSceneFiles disabled={disabled} />
      <ToolbarDivider />
      {tools.map(([Icon, label, action, blocked]) => (
        <TooltipBtn
          key={typeof action === 'string' ? action : label}
          label={label}
          icon={<Icon size={16} />}
          disabled={disabled || blocked}
          onClick={() => runRustAction(action)}
        />
      ))}
    </>
  );
}
