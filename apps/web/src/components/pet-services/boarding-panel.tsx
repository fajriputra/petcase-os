'use client';

import { BoardingReservationsPanel } from './boarding-reservations-panel';
import { BoardingRoomsPanel } from './boarding-rooms-panel';
import { BoardingStaysPanel } from './boarding-stays-panel';

export function BoardingPanel({
  orgId,
  orgSlug,
  branchId,
  canManage,
  canIssueInvoice = false,
  canRecordPayment = false,
  mode = 'all',
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  canManage: boolean;
  canIssueInvoice?: boolean;
  canRecordPayment?: boolean;
  mode?: 'reservations' | 'rooms' | 'stays' | 'boarding' | 'all';
}) {
  if (mode === 'reservations') {
    return (
      <BoardingReservationsPanel
        orgId={orgId}
        orgSlug={orgSlug}
        branchId={branchId}
        canManage={canManage}
      />
    );
  }
  if (mode === 'rooms') {
    return <BoardingRoomsPanel orgId={orgId} branchId={branchId} canManage={canManage} />;
  }
  if (mode === 'stays') {
    return (
      <BoardingStaysPanel
        orgId={orgId}
        orgSlug={orgSlug}
        branchId={branchId}
        canManage={canManage}
        canIssueInvoice={canIssueInvoice}
        canRecordPayment={canRecordPayment}
      />
    );
  }
  if (mode === 'boarding') {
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
      <BoardingReservationsPanel
        orgId={orgId}
        orgSlug={orgSlug}
        branchId={branchId}
        canManage={canManage}
      />
    </div>
  );
}
