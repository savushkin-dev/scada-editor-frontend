import { readPinsFromSettings } from '@/core/project';
import type { SceneEntry } from '@/shared/contracts/rust/SceneEntry';
import { Button } from '@/shared/ui/Button';

export function pinnedInstances(image: Record<string, unknown>, scenes: SceneEntry[]) {
  const { pins } = readPinsFromSettings(image, () => undefined);
  return pins.flatMap((pin) => scenes.filter((scene) => scene.scene === pin.id));
}

export function RustPinnedScenes({
  image,
  scenes,
  active,
  navigate,
}: {
  image?: Record<string, unknown>;
  scenes?: SceneEntry[];
  active: string;
  navigate: (id: string) => void;
}) {
  const items = pinnedInstances(image ?? {}, scenes ?? []);
  if (!items.length) return null;
  return (
    <nav
      aria-label="Закреплённые схемы"
      className="flex shrink-0 gap-2 overflow-x-auto border-b bg-card px-4 py-1"
    >
      {items.map((item) => (
        <Button
          key={item.id}
          size="sm"
          className="shrink-0"
          variant={active === item.id ? 'secondary' : 'ghost'}
          aria-current={active === item.id ? 'page' : undefined}
          onClick={() => navigate(item.id)}
        >
          {[item.name, ...Object.entries(item.args).map(([k, v]) => k + '=' + v)].join(' · ')}
        </Button>
      ))}
    </nav>
  );
}
