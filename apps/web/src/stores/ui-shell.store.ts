import { create } from 'zustand';

export type TableDensity = 'compact' | 'comfortable';

interface UiShellState {
  sidebarCollapsed: boolean;
  tableDensity: TableDensity;
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setTableDensity: (density: TableDensity) => void;
}

/**
 * Store Zustand khusus ephemeral client/UI state.
 * DILARANG menyimpan server state maupun X-Organization-Id/X-Branch-Id lintas tab di sini (AR-36).
 */
export const useUiShellStore = create<UiShellState>((set) => ({
  sidebarCollapsed: false,
  tableDensity: 'comfortable',
  toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
  setTableDensity: (density) => set({ tableDensity: density }),
}));
