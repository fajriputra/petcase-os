'use client';

import { Suspense } from 'react';
import { WorkspaceShellInner } from './layout/workspace-shell-inner';
import { WorkspaceSkeleton } from './layout/workspace-skeleton';
import { Button } from './ui/button';
import type {
  CurrentUser,
  MyOrganizationSummary,
  WorkspaceShellProps,
} from './workspace-shell.types';

export type { CurrentUser, MyOrganizationSummary, WorkspaceShellProps };

export function WorkspaceShell(props: WorkspaceShellProps) {
  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      <WorkspaceShellInner {...props} />
    </Suspense>
  );
}

export { Button as ShellButton };
