'use client';

import { AlertCircle, CheckCircle2, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { formatDateTime } from '@/lib/format';
import type { ReengagementCandidateItem } from './integrations.types';

export function ReengagementAudiencePreview({
  items,
  isLoading,
  isError,
  error,
  onRetry,
}: {
  items: ReengagementCandidateItem[];
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  onRetry: () => void;
}) {
  const validCount = items.filter((c) => c.has_valid_phone).length;
  const invalidCount = items.length - validCount;

  if (isError) {
    return <ErrorState error={error} onRetry={onRetry} />;
  }

  if (isLoading && items.length === 0) {
    return <Skeleton className="h-40 w-full" />;
  }

  return (
    <div className="space-y-3 rounded-xl border border-line bg-paper/40 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
          <Users className="h-4 w-4 text-forest-700" aria-hidden="true" />
          <span>Pratinjau Audiens Sasaran</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone="forest">Total: {items.length}</Badge>
          <Badge tone="ok">
            <CheckCircle2 className="mr-1 h-3 w-3" aria-hidden="true" />
            WA Valid: {validCount}
          </Badge>
          {invalidCount > 0 && (
            <Badge tone="warn">
              <AlertCircle className="mr-1 h-3 w-3" aria-hidden="true" />
              Nomor Tidak Valid/Kosong: {invalidCount}
            </Badge>
          )}
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyState
          compact
          icon={<Users className="h-5 w-5" aria-hidden="true" />}
          title="Tidak ada kandidat pada segmen ini"
          description="Coba ubah segmen sasaran atau turunkan ambang hari tidak aktif (minimal 7 hari)."
        />
      ) : (
        <div className="max-h-64 overflow-auto rounded-lg border border-line bg-white">
          <table className="w-full min-w-[540px] text-left text-xs">
            <thead className="sticky top-0 border-b border-line bg-paper text-[11px] font-semibold uppercase tracking-wide text-ink-mute">
              <tr>
                <th className="px-3 py-2">Pelanggan</th>
                <th className="px-3 py-2">Nomor WA</th>
                <th className="px-3 py-2">Alasan Masuk Segmen</th>
                <th className="px-3 py-2">Aktivitas / Vaksin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {items.slice(0, 50).map((cand) => (
                <tr key={cand.customer_id} className="hover:bg-paper/45">
                  <td className="px-3 py-2">
                    <p className="font-medium text-ink">{cand.full_name}</p>
                    <p className="font-mono text-[10px] text-ink-mute">{cand.customer_code}</p>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[11px] text-ink">
                        {cand.phone?.trim() || '—'}
                      </span>
                      <Badge tone={cand.has_valid_phone ? 'ok' : 'danger'}>
                        {cand.has_valid_phone ? 'Valid' : 'Tidak Valid'}
                      </Badge>
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      {cand.is_inactive && <Badge tone="warn">Tidak Aktif</Badge>}
                      {cand.has_vaccine_due && <Badge tone="forest">Vaksin Jatuh Tempo</Badge>}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-ink-soft">
                    {cand.upcoming_vaccine_pet_name && cand.upcoming_vaccine_name ? (
                      <span>
                        {cand.upcoming_vaccine_pet_name} · {cand.upcoming_vaccine_name} (
                        {cand.upcoming_vaccine_due_date ?? 'segera'})
                      </span>
                    ) : cand.last_activity_at ? (
                      <span>Terakhir: {formatDateTime(cand.last_activity_at)}</span>
                    ) : (
                      <span className="text-ink-mute">Belum pernah transaksi</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {items.length > 50 && (
            <p className="border-t border-line bg-paper/50 px-3 py-1.5 text-center text-[11px] text-ink-mute">
              Menampilkan 50 dari {items.length} kandidat. Seluruh {validCount} pelanggan dengan WA
              valid akan menerima pesan saat dikirim.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
