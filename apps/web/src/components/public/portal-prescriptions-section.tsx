'use client';

import { Pill } from 'lucide-react';
import { Badge, Panel } from '@/components/ui/panel';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import type { PortalPrescriptionItem } from './portal.types';

export function PortalPrescriptionsSection({
  prescriptions,
}: {
  prescriptions: PortalPrescriptionItem[];
}) {
  return (
    <Panel
      title="Resep Digital Dokter Hewan"
      description="Daftar obat dan aturan pakai yang diresepkan dokter hewan untuk anabul Anda."
    >
      {prescriptions.length === 0 ? (
        <p className="text-sm text-ink-soft">Belum ada resep obat digital untuk anabul ini.</p>
      ) : (
        <div className="space-y-3">
          {prescriptions.map((rx) => (
            <div key={rx.id} className="rounded-xl border border-line bg-paper/35 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-forest-50 text-forest-700">
                    <Pill className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="font-semibold text-ink">
                      {rx.prescribed_by_name ? `drh. ${rx.prescribed_by_name}` : 'Dokter Hewan'}
                      {rx.branch_name ? ` · ${rx.branch_name}` : ''}
                    </p>
                    <p className="text-[11px] text-ink-mute">
                      Diterbitkan: {formatDateTime(rx.authorized_at ?? rx.created_at)}
                    </p>
                  </div>
                </div>
                <Badge tone={rx.status === 'DISPENSED' ? 'ok' : 'forest'}>
                  {formatEnumLabel(rx.status)}
                </Badge>
              </div>
              {rx.items.length > 0 && (
                <ul className="mt-3 divide-y divide-line rounded-lg border border-line bg-white px-3">
                  {rx.items.map((item) => (
                    <li key={item.id} className="py-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-ink">{item.product_name}</span>
                        <span className="font-mono text-[11px] text-forest-800">
                          Jumlah: {Number(item.quantity_prescribed)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-ink-soft">Aturan pakai: {item.instructions}</p>
                      {item.dosage_notes && (
                        <p className="text-[11px] text-ink-mute">Catatan: {item.dosage_notes}</p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {rx.notes && <p className="mt-2 text-ink-soft">Catatan dokter: {rx.notes}</p>}
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}
