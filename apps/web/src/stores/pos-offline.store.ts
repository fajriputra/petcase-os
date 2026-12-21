import { create } from 'zustand';

export interface OfflineQueuedSale {
  id: string;
  queued_at: string;
  customer_label: string;
  total_estimate: string;
  payload: Record<string, unknown>;
}

const STORAGE_KEY = 'petcare_pos_offline_queue_v1';

function loadInitialQueue(): OfflineQueuedSale[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as OfflineQueuedSale[]) : [];
  } catch {
    return [];
  }
}

function persistQueue(items: OfflineQueuedSale[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Abaikan jika penyimpanan penuh
  }
}

interface PosOfflineState {
  queue: OfflineQueuedSale[];
  enqueue: (item: Omit<OfflineQueuedSale, 'id' | 'queued_at'>) => void;
  remove: (id: string) => void;
  clear: () => void;
}

export const usePosOfflineStore = create<PosOfflineState>((set) => ({
  queue: loadInitialQueue(),
  enqueue: (item) =>
    set((state) => {
      const next: OfflineQueuedSale[] = [
        ...state.queue,
        {
          ...item,
          id: `off_${Date.now().toString(36)}`,
          queued_at: new Date().toISOString(),
        },
      ];
      persistQueue(next);
      return { queue: next };
    }),
  remove: (id) =>
    set((state) => {
      const next = state.queue.filter((i) => i.id !== id);
      persistQueue(next);
      return { queue: next };
    }),
  clear: () =>
    set(() => {
      persistQueue([]);
      return { queue: [] };
    }),
}));
