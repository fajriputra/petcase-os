'use client';

import { CalendarPlus } from 'lucide-react';
import Link from 'next/link';
import { TabAccessDenied } from '@/components/layout/tab-access-denied';
import { BoardingReservationsPanel } from '@/components/pet-services/boarding-reservations-panel';
import { BoardingRoomsPanel } from '@/components/pet-services/boarding-rooms-panel';
import { BoardingStaysPanel } from '@/components/pet-services/boarding-stays-panel';
import { GroomingBoardPanel } from '@/components/pet-services/grooming-board-panel';

export type PetServicesSectionId =
  | 'grooming'
  | 'reservations'
  | 'boarding-rooms'
  | 'boarding-stays'
  | 'boarding';

export function PetServicesPageContent({
  orgId,
  orgSlug,
  branchId,
  can,
  hasEntitlement,
  section,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  can: (p: string) => boolean;
  hasEntitlement?: (featureCode: string | undefined) => boolean;
  section?: PetServicesSectionId;
}) {
  const canGrooming =
    can('grooming.manage') && (hasEntitlement ? hasEntitlement('module.grooming') : true);
  const canBoarding =
    can('boarding.manage') && (hasEntitlement ? hasEntitlement('module.boarding') : true);

  const normalizedSection: PetServicesSectionId | undefined =
    section === 'boarding' ? 'boarding-rooms' : section;

  const activeSection: PetServicesSectionId | null = normalizedSection
    ? normalizedSection === 'grooming'
      ? canGrooming
        ? 'grooming'
        : null
      : canBoarding
        ? normalizedSection
        : null
    : canGrooming
      ? 'grooming'
      : canBoarding
        ? 'reservations'
        : null;

  if (!activeSection) return <TabAccessDenied />;

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Link
          href="/me/security#sinkron-kalender"
          className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line-strong bg-white px-3 text-xs font-medium text-ink transition-colors hover:bg-paper-deep"
        >
          <CalendarPlus className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
          <span>Sinkron Kalender</span>
        </Link>
      </div>

      {activeSection === 'grooming' && (
        <GroomingBoardPanel
          orgId={orgId}
          orgSlug={orgSlug}
          branchId={branchId}
          canManage={can('grooming.manage')}
          canIssueInvoice={can('finance.invoice.manage')}
          canRecordPayment={can('finance.payment.record')}
          canReadInvoice={can('finance.invoice.read')}
        />
      )}
      {activeSection === 'reservations' && (
        <BoardingReservationsPanel
          orgId={orgId}
          orgSlug={orgSlug}
          branchId={branchId}
          canManage={can('boarding.manage')}
        />
      )}
      {activeSection === 'boarding-rooms' && (
        <BoardingRoomsPanel
          orgId={orgId}
          branchId={branchId}
          canManage={can('boarding.manage')}
        />
      )}
      {activeSection === 'boarding-stays' && (
        <BoardingStaysPanel
          orgId={orgId}
          orgSlug={orgSlug}
          branchId={branchId}
          canManage={can('boarding.manage')}
          canIssueInvoice={can('finance.invoice.manage')}
          canRecordPayment={can('finance.payment.record')}
        />
      )}
    </div>
  );
}
