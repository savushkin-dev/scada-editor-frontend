import { create } from 'zustand';
export const usePlacementPreview = create<{ source: string; target: string } | null>(() => null);
