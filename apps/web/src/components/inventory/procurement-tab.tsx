'use client';

import type { ProcurementTabProps } from './inventory.types';
import { PurchaseOrdersPanel } from './purchase-orders-panel';
import { SupplierReturnsPanel } from './supplier-returns-panel';
import { SuppliersPanel } from './suppliers-panel';

/**
 * Komponen komposit pengadaan satu-kolom penuh.
 * Pada navigasi sidebar terbaru, tiap sub-menu berdiri sendiri di
 * `/inventory/suppliers`, `/inventory/purchase-orders`, dan `/inventory/supplier-returns`.
 */
export function ProcurementTab({
  orgId,
  branchId,
  canManageSuppliers,
  canManagePo = true,
  canApprovePo,
  canReceive = true,
}: ProcurementTabProps) {
  const canReadSuppliers =
    canManageSuppliers || canManagePo || canApprovePo || canReceive;

  return (
    <div className="space-y-6">
      <SuppliersPanel orgId={orgId} canManageSuppliers={canManageSuppliers} />
      <PurchaseOrdersPanel
        orgId={orgId}
        branchId={branchId}
        canManagePo={canManagePo}
        canApprovePo={canApprovePo}
        canReceive={canReceive}
        canReadSuppliers={canReadSuppliers}
      />
      {canReceive && (
        <SupplierReturnsPanel
          orgId={orgId}
          branchId={branchId}
          canReceive={canReceive}
          canReadSuppliers={canReadSuppliers}
        />
      )}
    </div>
  );
}
