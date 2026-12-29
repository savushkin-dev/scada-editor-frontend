import { RustMenuSettings } from './RustMenuSettings';
import { useState } from 'react';
import dynamic from 'next/dynamic';
import type { Component } from '@/shared/contracts/rust/Component';
import { RustComponentTags } from './RustComponentTags';
import { Button } from '@/shared/ui/Button';
import { RustFrames } from './RustFrames';
const ScriptDialog = dynamic(() => import('./RustScriptDialog'), { ssr: false });
type Tools = {
  component: Component;
  root: boolean;
  disabled: boolean;
  id: string;
};
export function ComponentTools({ collapsed, ...props }: Tools & { collapsed?: boolean }) {
  const controls = (
    <div className="space-y-2">
      <RustFrames {...props} />
      <RustComponentTags {...props} />
      <ScriptTools {...props} />
      <RustMenuSettings {...props} />
    </div>
  );
  return collapsed ? (
    <details className="space-y-2 border-t border-border pt-3">
      <summary className="cursor-pointer text-sm font-medium">Настройки корня схемы</summary>
      {controls}
    </details>
  ) : (
    controls
  );
}
export function ScriptTools(props: Tools & { scope?: 'scripts' | 'bindings' }) {
  const [open, setOpen] = useState(false);
  const { bindings, actions, reactions } = props.component;
  const title = props.root
    ? 'Скрипты корня схемы'
    : props.scope === 'bindings'
      ? 'Привязки компонента'
      : 'Скрипты компонента';
  const count =
    props.scope === 'bindings'
      ? bindings.length
      : actions.length + reactions.length + (props.scope ? 0 : bindings.length);
  return (
    <div className="space-y-2">
      <Button className="w-full" size="sm" disabled={props.disabled} onClick={() => setOpen(true)}>
        {title} · {count}
      </Button>
      {open && <ScriptDialog {...props} title={title} close={() => setOpen(false)} />}
    </div>
  );
}
