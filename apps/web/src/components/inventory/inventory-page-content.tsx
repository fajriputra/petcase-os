'use client';

import { INVENTORY_SECTIONS } from '@/components/inventory/inventory.constants';
import type { InventorySectionId } from '@/components/inventory/inventory.types';
import { InventoryProductsPanel } from '@/components/inventory/inventory-products-panel';
import { InventoryStockPanel } from '@/components/inventory/inventory-stock-panel';
import { PurchaseOrdersPanel } from '@/components/inventory/purchase-orders-panel';
import { StockCountTab } from '@/components/inventory/stock-count-tab';
import { StockMovementsSection } from '@/components/inventory/stock-movements-section';
import { StockReservationsTab } from '@/components/inventory/stock-reservations-tab';
import { StockTransfersTab } from '@/components/inventory/stock-transfers-tab';
import { SupplierReturnsPanel } from '@/components/inventory/supplier-returns-panel';
import { SuppliersPanel } from '@/components/inventory/suppliers-panel';
import { WarehouseLocationsTab } from '@/components/inventory/warehouse-locations-tab';
import { WarehousesTab } from '@/components/inventory/warehouses-tab';
import { TabAccessDenied } from '@/components/layout/tab-access-denied';
import { matchesPermissionRule } from '@/components/ui/tab-bar.utils';

export function InventorySectionContent({
  section,
  orgId,
  orgSlug,
  branchId,
  can,
}: {
  section: InventorySectionId;
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  can: (p: string) => boolean;
}) {
  switch (section) {
    case 'warehouses':
      return (
        <WarehousesTab
          orgId={orgId}
          branchId={branchId}
          canManage={can('inventory.warehouse.manage')}
        />
      );
    case 'locations':
      return (
        <WarehouseLocationsTab orgId={orgId} canManage={can('inventory.warehouse.manage')} />
      );
    case 'products':
      return (
        <InventoryProductsPanel
          orgId={orgId}
          orgSlug={orgSlug}
          canManage={can('inventory.catalog.manage')}
        />
      );
    case 'suppliers':
      return (
        <SuppliersPanel orgId={orgId} canManageSuppliers={can('procurement.supplier.manage')} />
      );
    case 'purchase-orders':
      return (
        <PurchaseOrdersPanel
          orgId={orgId}
          branchId={branchId}
          canManagePo={can('procurement.po.manage')}
          canApprovePo={can('procurement.po.approve')}
          canReceive={can('procurement.receive')}
          canReadSuppliers={
            can('procurement.supplier.manage') ||
            can('procurement.po.manage') ||
            can('procurement.po.approve') ||
            can('procurement.receive')
          }
        />
      );
    case 'supplier-returns':
      return (
        <SupplierReturnsPanel
          orgId={orgId}
          branchId={branchId}
          canReceive={can('procurement.receive')}
          canReadSuppliers={
            can('procurement.supplier.manage') ||
            can('procurement.po.manage') ||
            can('procurement.po.approve') ||
            can('procurement.receive')
          }
        />
      );
    case 'stock':
      return (
        <InventoryStockPanel
          orgId={orgId}
          orgSlug={orgSlug}
          branchId={branchId}
          canAdjust={can('inventory.movement.adjust')}
        />
      );
    case 'movements':
      return (
        <StockMovementsSection
          orgId={orgId}
          orgSlug={orgSlug}
          branchId={branchId}
          canAdjust={can('inventory.movement.adjust')}
        />
      );
    case 'reservations':
      return (
        <StockReservationsTab
          orgId={orgId}
          branchId={branchId}
          canAdjust={can('inventory.movement.adjust')}
        />
      );
    case 'transfers':
      return <StockTransfersTab orgId={orgId} canManage={can('inventory.transfer.manage')} />;
    case 'stock-count':
      return (
        <StockCountTab
          orgId={orgId}
          branchId={branchId}
          canExecute={can('inventory.count.execute')}
          canApprove={can('inventory.count.approve')}
        />
      );
  }
}

export function InventoryPageContent({
  orgId,
  orgSlug,
  branchId,
  can,
  hasEntitlement,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  can: (p: string) => boolean;
  hasEntitlement?: (featureCode: string | undefined) => boolean;
}) {
  const firstAuthorized = INVENTORY_SECTIONS.find((sec) => {
    if (!matchesPermissionRule(sec.permission, can)) return false;
    if (sec.entitlement && hasEntitlement && !hasEntitlement(sec.entitlement)) return false;
    return true;
  });

  if (!firstAuthorized) return <TabAccessDenied />;

  return (
    <InventorySectionContent
      section={firstAuthorized.id}
      orgId={orgId}
      orgSlug={orgSlug}
      branchId={branchId}
      can={can}
    />
  );
}
