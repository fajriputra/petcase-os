import type { WorkspaceNavGroup } from '../workspace-shell.types';

export interface WorkspaceMobileBottomNavProps {
  orgSlug: string;
  branchSuffix: string;
  activeNavPath: string | undefined;
  visibleGroups: readonly WorkspaceNavGroup[];
  menuOpen: boolean;
  onOpenMenu: () => void;
}
