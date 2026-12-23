import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';

const noopStorage: StateStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};

const safeBrowserStorage = createJSONStorage(() =>
  typeof window !== 'undefined' && window.localStorage ? window.localStorage : noopStorage,
);

export type TableDensity = 'compact' | 'comfortable';

interface UiShellState {
  sidebarCollapsed: boolean;
  tableDensity: TableDensity;
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setTableDensity: (density: TableDensity) => void;
}

/**
 * Store Zustand khusus UI state persisten di localStorage (sidebar & kepadatan tabel).
 * DILARANG menyimpan server state maupun X-Organization-Id/X-Branch-Id lintas tab di sini (AR-36).
 */
export const useUiShellStore = create<UiShellState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      tableDensity: 'comfortable',
      toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
      setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
      setTableDensity: (density) => set({ tableDensity: density }),
    }),
    {
      name: 'pawsnora_ui_shell_v1',
      storage: safeBrowserStorage,
      partialize: (state) => ({
        sidebarCollapsed: state.sidebarCollapsed,
        tableDensity: state.tableDensity,
      }),
    },
  ),
);
