'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Printer, Receipt } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { EncounterAmendmentPanel } from '@/components/clinical/encounter-amendment-panel';
import { EncounterClinicalItemsPanel } from '@/components/clinical/encounter-clinical-items-panel';
import { EncounterSoapEditor } from '@/components/clinical/encounter-soap-editor';
import {
  DIAGNOSIS_CERTAINTY_LABELS,
  ENCOUNTER_STATUS_LABELS,
  ENCOUNTER_STATUS_TONES,
} from '@/components/clinical/clinical.constants';
import type { EncounterDetailPayload } from '@/components/clinical/clinical.types';
import { QuickBillDrawer } from '@/components/finance/quick-bill-drawer';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { apiRequest } from '@/lib/api-client';
import { formatDateTime, formatEnumLabel, formatMoney } from '@/lib/format';
import { printEncounterSummaryA4 } from '@/lib/print-document';
import { formatObservationNumericValue } from './clinical.utils';

function getEncounterInvoiceBadgeTone(
  status: string | null | undefined,
): 'forest' | 'ochre' | 'neutral' {
  if (status === 'PAID') return 'forest';
  if (status === 'ISSUED' || status === 'PARTIALLY_PAID') return 'ochre';
  return 'neutral';
}

export function EncounterDetailPageContent({
  orgId,
  orgSlug,
  branchId,
  encounterId,
  can,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  encounterId: string;
  can: (p: string) => boolean;
}) {
  const queryClient = useQueryClient();
  const [quickBillOpen, setQuickBillOpen] = useState(false);

  const canIssueInvoice = can('finance.invoice.manage');
  const canReadInvoice = can('finance.invoice.read');
  const canViewInvoice = canIssueInvoice || canReadInvoice;
  const canRecordPayment = can('finance.payment.record');

  const query = useQuery({
    queryKey: ['encounters', orgId, encounterId],
    queryFn: async () =>
      (
        await apiRequest<EncounterDetailPayload>(`/encounters/${encounterId}`, {
          organizationId: orgId,
          branchId,
        })
      ).data,
  });

  if (query.isLoading) {
    return <p className="text-sm text-ink-soft">Memuat rekam medis...</p>;
  }
  const encounter = query.data;
  if (!encounter) {
    return <p className="text-sm text-ink-soft">Rekam medis tidak ditemukan.</p>;
  }

  const hasInvoice = Boolean(encounter.invoice_id && encounter.invoice_number);
  const canCreateBill =
    canIssueInvoice && !hasInvoice && Boolean(branchId) && encounter.status !== 'VOIDED';
  const canViewExistingInvoice = hasInvoice && canViewInvoice && Boolean(branchId);
  const depositPaidNum = Number(encounter.deposit_paid_amount ?? 0);

  const handlePrintA4 = () => {
    printEncounterSummaryA4({
      encounter_id: encounter.id,
      branch_name: encounter.branch_name,
      pet_name: encounter.pet_name,
      species_name: encounter.species_name,
      owner_name: encounter.owner_name,
      author_name: encounter.author_name,
      status_label: ENCOUNTER_STATUS_LABELS[encounter.status] ?? formatEnumLabel(encounter.status),
      occurred_at: encounter.occurred_at,
      finalized_at: encounter.finalized_at,
      finalization_note: encounter.finalization_note,
      chief_complaint: encounter.chief_complaint,
      subjective: encounter.subjective,
      objective: encounter.objective,
      assessment: encounter.assessment,
      plan: encounter.plan,
      observations: encounter.observations.map((o) => ({
        code: o.code,
        display_name: o.display_name,
        value: o.value ? formatObservationNumericValue(o.value) : null,
        value_text: o.value_text,
        unit: o.unit,
        observed_at: o.observed_at,
      })),
      diagnoses: encounter.diagnoses.map((d) => ({
        code: d.code,
        display_name: d.display_name,
        certainty_label: DIAGNOSIS_CERTAINTY_LABELS[d.certainty] ?? formatEnumLabel(d.certainty),
        is_primary: d.is_primary,
        notes: d.notes,
      })),
      procedures: encounter.procedures.map((p) => ({
        code: p.code,
        name: p.name,
        notes: p.notes,
        performed_at: p.performed_at,
      })),
      treatment_plans: encounter.treatment_plans,
      amendments: encounter.amendments,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href={`/org/${orgSlug}/clinical/encounters`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-soft hover:text-forest-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Kembali ke daftar kunjungan
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {(canCreateBill || canViewExistingInvoice) && (
            <Button
              type="button"
              size="sm"
              variant={hasInvoice ? 'secondary' : 'primary'}
              onClick={() => setQuickBillOpen(true)}
            >
              <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
              {hasInvoice ? 'Lihat Faktur' : 'Buat Tagihan / Faktur'}
            </Button>
          )}
          <Button size="sm" variant="secondary" onClick={handlePrintA4}>
            <Printer className="h-3.5 w-3.5" />
            Cetak ringkasan
          </Button>
        </div>
      </div>

      <div className="rounded-xl border border-line bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/org/${orgSlug}/patients/${encounter.pet_id}`}
                className="font-display text-2xl font-semibold text-ink hover:text-forest-700 hover:underline"
              >
                {encounter.pet_name}
              </Link>
              <Badge tone="neutral">{encounter.species_name}</Badge>
              <Badge tone={ENCOUNTER_STATUS_TONES[encounter.status] ?? 'neutral'}>
                {ENCOUNTER_STATUS_LABELS[encounter.status] ?? encounter.status}
              </Badge>
              {hasInvoice &&
                (canViewExistingInvoice ? (
                  <button
                    type="button"
                    onClick={() => setQuickBillOpen(true)}
                    className="inline-flex cursor-pointer rounded-full transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600/40"
                    title="Lihat ringkasan faktur & cetak A4"
                  >
                    <Badge
                      tone={getEncounterInvoiceBadgeTone(encounter.invoice_status)}
                      className="gap-1 font-mono text-xs"
                    >
                      <Receipt className="h-3 w-3" aria-hidden="true" />
                      Faktur #{encounter.invoice_number}
                    </Badge>
                  </button>
                ) : (
                  <Badge
                    tone={getEncounterInvoiceBadgeTone(encounter.invoice_status)}
                    className="gap-1 font-mono text-xs"
                  >
                    <Receipt className="h-3 w-3" aria-hidden="true" />
                    Faktur #{encounter.invoice_number}
                  </Badge>
                ))}
              {Number.isFinite(depositPaidNum) && depositPaidNum > 0 && (
                <Badge tone="forest" className="font-mono text-xs">
                  DP Janji Temu: {formatMoney(String(depositPaidNum))}
                </Badge>
              )}
            </div>
            <p className="mt-1 text-xs text-ink-soft">
              Pemilik: {encounter.owner_name ?? '—'} · Cabang: {encounter.branch_name ?? '—'} ·
              Waktu: {formatDateTime(encounter.occurred_at)}
            </p>
          </div>
          {encounter.finalized_at && (
            <div className="text-right text-xs text-ink-mute">
              <div>Difinalisasi: {formatDateTime(encounter.finalized_at)}</div>
              {encounter.finalization_note && <div>Catatan: {encounter.finalization_note}</div>}
            </div>
          )}
        </div>
      </div>

      <EncounterSoapEditor
        orgId={orgId}
        branchId={branchId}
        encounter={encounter}
        canDraft={can('clinical.encounter.draft')}
        canFinalize={can('clinical.encounter.finalize')}
      />

      <EncounterClinicalItemsPanel
        orgId={orgId}
        branchId={branchId}
        encounter={encounter}
        canDraft={can('clinical.encounter.draft')}
      />

      <EncounterAmendmentPanel
        orgId={orgId}
        branchId={branchId}
        encounter={encounter}
        canAmend={can('clinical.encounter.amend')}
      />

      <QuickBillDrawer
        open={quickBillOpen}
        orgId={orgId}
        branchId={branchId}
        sourceType="ENCOUNTER"
        sourceId={encounter.id}
        title={
          hasInvoice
            ? `Faktur Kunjungan — ${encounter.pet_name}`
            : `Buat Tagihan Kunjungan — ${encounter.pet_name}`
        }
        canIssueInvoice={canIssueInvoice}
        canRecordPayment={canRecordPayment}
        onClose={() => setQuickBillOpen(false)}
        onSuccess={async () => {
          await queryClient.invalidateQueries({ queryKey: ['encounters', orgId] });
        }}
      />
    </div>
  );
}
