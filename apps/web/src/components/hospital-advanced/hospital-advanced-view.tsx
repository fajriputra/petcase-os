'use client';

import { WorkspaceShell } from '@/components/workspace-shell';
import {
  HOSPITAL_ADVANCED_SECTION_META,
  type HospitalAdvancedTabId,
} from './hospital-advanced.constants';
import { HospitalAdvancedInner } from './hospital-advanced-inner';

export function HospitalAdvancedView({
  orgSlug,
  section = 'blood',
}: {
  orgSlug: string;
  section?: HospitalAdvancedTabId;
}) {
  const meta = HOSPITAL_ADVANCED_SECTION_META[section];

  return (
    <WorkspaceShell
      orgSlug={orgSlug}
      title={meta.title}
      description={meta.description}
      permission="hospital.advanced.read"
      entitlement="module.hospital"
    >
      {({ org, activeBranchId, can }) => (
        <HospitalAdvancedInner
          orgId={org.organization_id}
          branchId={activeBranchId}
          canManage={can('hospital.advanced.manage')}
          section={section}
        />
      )}
    </WorkspaceShell>
  );
}
