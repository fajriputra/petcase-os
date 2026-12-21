'use client';

import { WorkspaceShell } from '@/components/workspace-shell';
import { BranchChatInner } from './branch-chat-inner';

export function BranchChatView({ orgSlug }: { orgSlug: string }) {
  return (
    <WorkspaceShell
      orgSlug={orgSlug}
      title="Chat Cabang & Tele-Triage"
      description="Layani percakapan dua arah dan konsultasi awal dokter hewan bersama pemilik anabul."
      permission="chat.read"
    >
      {({ org, activeBranchId, can }) => (
        <BranchChatInner
          orgId={org.organization_id}
          branchId={activeBranchId}
          canManage={can('chat.manage')}
        />
      )}
    </WorkspaceShell>
  );
}
