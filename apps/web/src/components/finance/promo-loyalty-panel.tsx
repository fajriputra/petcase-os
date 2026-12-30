'use client';

import { LoyaltyProgramPanel } from './loyalty-program-panel';
import { VouchersPanel } from './vouchers-panel';

interface PromoLoyaltyPanelProps {
  orgId: string;
  canManageVoucher: boolean;
  canManageLoyalty: boolean;
}

export function PromoLoyaltyPanel({
  orgId,
  canManageVoucher,
  canManageLoyalty,
}: PromoLoyaltyPanelProps) {
  return (
    <div className="space-y-6">
      {canManageVoucher && <VouchersPanel orgId={orgId} canManageVoucher={canManageVoucher} />}
      {canManageLoyalty && (
        <LoyaltyProgramPanel orgId={orgId} canManageLoyalty={canManageLoyalty} />
      )}
    </div>
  );
}
