'use client';

import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Pill } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/feedback';
import { Panel } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import type { ControlledLogItem, DrugBatchFefoItem } from './pharmacy.types';

interface PharmacyExpiryControlledPanelProps {
  orgId: string;
  branchId: string | undefined;
  canReadControlled: boolean;
}

export function PharmacyExpiryControlledPanel({
  orgId,
  branchId,
  canReadControlled,
}: PharmacyExpiryControlledPanelProps) {
  const fefoQuery = useQuery({
    queryKey: ['pharmacy', orgId, branchId, 'fefo'],
    enabled: Boolean(branchId),
    queryFn: async () =>
      (
        await apiRequest<{ items: DrugBatchFefoItem[] }>('/pharmacy/expiry-report', {
          organizationId: orgId,
          branchId,
        })
      ).data.items,
  });

  const ctrlQuery = useQuery({
    queryKey: ['pharmacy', orgId, branchId, 'controlled'],
    enabled: Boolean(branchId) && canReadControlled,
    queryFn: async () =>
      (
        await apiRequest<{ items: ControlledLogItem[] }>('/pharmacy/controlled-logs', {
          organizationId: orgId,
          branchId,
        })
      ).data.items,
  });

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Panel
        title="Antrean batch mendekati kedaluwarsa"
        description="Diurutkan otomatis berdasarkan tanggal kedaluwarsa terdekat. Batch recall/kedaluwarsa diblokir saat dispensing."
      >
        {fefoQuery.isLoading ? (
          <p className="text-sm text-ink-soft">Memuat daftar kedaluwarsa obat…</p>
        ) : !fefoQuery.data || fefoQuery.data.length === 0 ? (
          <EmptyState
            compact
            icon={<Pill className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada stok batch obat aktif"
          />
        ) : (
          <ul className="divide-y divide-line text-sm">
            {fefoQuery.data.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-2 py-2.5">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-ink">{b.variant_name}</span>
                    {b.is_recalled && (
                      <Badge tone="clay">
                        <AlertTriangle className="mr-1 h-3 w-3" />
                        RECALLED
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-ink-mute">
                    Batch {b.batch_number} · {b.warehouse_name} · Exp: {b.expires_at ?? '—'}
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-forest-800">
                  {Number(b.quantity_on_hand)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel
        title="Catatan mutasi obat terkontrol"
        description="Setiap pengeluaran obat narkotika/psikotropika/OOT tercatat otomatis beserta saldo akhir."
      >
        {!canReadControlled ? (
          <p className="text-sm text-ink-mute">Memerlukan izin `pharmacy.controlled.read`.</p>
        ) : ctrlQuery.isLoading ? (
          <p className="text-sm text-ink-soft">Memuat log obat terkontrol...</p>
        ) : !ctrlQuery.data || ctrlQuery.data.length === 0 ? (
          <EmptyState
            compact
            icon={<Pill className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada mutasi obat terkontrol"
          />
        ) : (
          <ul className="divide-y divide-line text-sm">
            {ctrlQuery.data.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2 py-2.5">
                <div>
                  <span className="font-medium text-ink">{c.variant_name}</span>
                  <p className="text-xs text-ink-mute">
                    {c.action_type} · Batch {c.batch_number ?? '—'} ·{' '}
                    {formatDateTime(c.occurred_at)}
                  </p>
                </div>
                <div className="text-right font-mono text-xs">
                  <div className="text-danger-600">{c.quantity_delta}</div>
                  <div className="text-ink-mute">Saldo: {Number(c.balance_after)}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
