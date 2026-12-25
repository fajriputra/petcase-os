'use client';

import { WorkspaceShell } from '@/components/workspace-shell';
import { ConsentSignCanvasInner } from './consent-sign-canvas-inner';

export function ConsentSignCanvasView({
  orgSlug,
  consentId,
}: {
  orgSlug: string;
  consentId: string;
}) {
  return (
    <WorkspaceShell
      orgSlug={orgSlug}
      title="Tanda Tangan Persetujuan Medis"
      description="Tangkap tanda tangan digital pemilik hewan atau saksi untuk tindakan klinis."
      permission="clinical.consent.manage"
      entitlement="module.clinical"
    >
      {({ org, activeBranchId }) => (
        <ConsentSignCanvasInner
          orgSlug={orgSlug}
          orgId={org.organization_id}
          branchId={activeBranchId}
          consentId={consentId}
        />
      )}
    </WorkspaceShell>
  );
}
