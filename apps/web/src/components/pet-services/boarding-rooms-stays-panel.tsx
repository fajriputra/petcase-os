'use client';

import { BoardingRoomsPanel } from './boarding-rooms-panel';
import { BoardingStaysPanel } from './boarding-stays-panel';

export function BoardingRoomsStaysPanel({
  orgId,
  orgSlug,
  branchId,
  canManage,
  canIssueInvoice = false,
  canRecordPayment = false,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  canManage: boolean;
  canIssueInvoice?: boolean;
  canRecordPayment?: boolean;
}) {
  return (
    <div className="space-y-6">
      <BoardingRoomsPanel orgId={orgId} branchId={branchId} canManage={canManage} />
      <BoardingStaysPanel
        orgId={orgId}
        orgSlug={orgSlug}
        branchId={branchId}
        canManage={canManage}
        canIssueInvoice={canIssueInvoice}
        canRecordPayment={canRecordPayment}
      />
    </div>
  );
}
