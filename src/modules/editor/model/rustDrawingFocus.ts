import { create } from 'zustand';

// Подсказка панели, отдельно от выделения холста, истории и документа.
export const useDrawingFocus = create<{ key: string } | null>(() => null);
