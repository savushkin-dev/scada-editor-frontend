import { useId, type ReactNode } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { create } from 'zustand';

const defaults = {
  appearance: true,
  text: true,
  geometry: true,
  extra: false,
  placement: false,
  menu: false,
};
type Section = keyof typeof defaults;

// Настройки панели общие для разных фигур, вне истории документа.
const useSections = create<typeof defaults>(() => defaults);

export function RustVisualSection({
  section,
  title,
  children,
}: {
  section: Section;
  title: string;
  children: ReactNode;
}) {
  const open = useSections((s) => s[section]);
  const id = useId();
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <section className="min-w-0 border-t border-border">
      <h3>
        <button
          type="button"
          className="flex w-full items-center gap-1.5 rounded-md py-2 text-left text-xs font-semibold hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => useSections.setState({ [section]: !open })}
        >
          <Chevron aria-hidden size={15} className="shrink-0 text-muted-foreground" />
          {title}
        </button>
      </h3>
      <div id={id} hidden={!open} className="min-w-0 space-y-2 pb-2">
        {children}
      </div>
    </section>
  );
}
