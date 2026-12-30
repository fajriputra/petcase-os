'use client';

import { AiAssistPanel } from './ai-assist-panel';
import { DemandForecastPanel } from './demand-forecast-panel';
import type { IntelligenceTabId } from './intelligence.constants';
import { SupplierEdiPanel } from './supplier-edi-panel';

export function IntelligenceWorkspaceInner({
  orgId,
  orgSlug,
  branchId,
  canManage,
  section = 'ai',
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  canManage: boolean;
  section?: IntelligenceTabId;
}) {
  return (
    <div className="space-y-6">
      {section === 'ai' && (
        <AiAssistPanel orgId={orgId} branchId={branchId} canManage={canManage} />
      )}
      {section === 'forecast' && (
        <DemandForecastPanel
          orgId={orgId}
          orgSlug={orgSlug}
          branchId={branchId}
          canManage={canManage}
        />
      )}
      {section === 'edi' && (
        <SupplierEdiPanel orgId={orgId} branchId={branchId} canManage={canManage} />
      )}
    </div>
  );
}
