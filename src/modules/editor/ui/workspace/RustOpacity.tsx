import { useState } from 'react';
import { Input } from '@/shared/ui/field/Input';
import { NumberInput } from '@/shared/ui/field/NumberInput';
import { historyEditing } from '../../model/historyGroup';

export function RustOpacity({ value, change }: { value: number; change: (n: number) => void }) {
  const [draft, setDraft] = useState<number>();
  return (
    <div className="grid grid-cols-[1fr_5rem] items-center gap-x-2">
      <label htmlFor="rust-opacity" className="text-xs font-medium">
        Непрозрачность, %
      </label>
      <NumberInput
        {...historyEditing}
        id="rust-opacity"
        className="w-full"
        min={0}
        max={100}
        value={draft ?? value}
        onCommit={change}
      />
      <Input
        type="range"
        min={0}
        max={100}
        value={draft ?? value}
        size="sm"
        className="col-span-2 h-4 cursor-pointer border-0 bg-transparent p-0 accent-primary shadow-none"
        aria-label="Регулятор непрозрачности"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setDraft(value);
        }}
        onChange={(e) =>
          draft === undefined ? change(e.target.valueAsNumber) : setDraft(e.target.valueAsNumber)
        }
        onPointerUp={(e) => {
          setDraft(undefined);
          if (e.currentTarget.valueAsNumber !== value) change(e.currentTarget.valueAsNumber);
        }}
        onPointerCancel={() => setDraft(undefined)}
        onBlur={() => setDraft(undefined)}
      />
    </div>
  );
}
