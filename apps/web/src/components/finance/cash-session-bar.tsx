'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Wallet } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatMoney } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import type { CashSessionItem } from './finance.types';

interface CashSessionBarProps {
  orgId: string;
  branchId: string | undefined;
  canManage: boolean;
}

export function CashSessionBar({ orgId, branchId, canManage }: CashSessionBarProps) {
  const queryClient = useQueryClient();
  const [openingBalance, setOpeningBalance] = useState('500000');
  const [countedClose, setCountedClose] = useState('');
  const [closing, setClosing] = useState(false);

  const query = useQuery({
    queryKey: ['finance', orgId, branchId, 'cash-sessions'],
    enabled: Boolean(branchId) && canManage,
    queryFn: async () =>
      (
        await apiRequest<{ items: CashSessionItem[] }>('/cash-sessions', {
          organizationId: orgId,
          branchId,
        })
      ).data.items,
  });

  const openSession = (query.data ?? []).find((s) => s.status === 'OPEN') ?? null;

  const openMutation = useMutation({
    mutationFn: () =>
      apiRequest('/cash-sessions/open', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: { opening_balance: openingBalance || '0' },
      }),
    onSuccess: () => {
      toast.success('Sesi kas berhasil dibuka.');
      void queryClient.invalidateQueries({
        queryKey: ['finance', orgId, branchId, 'cash-sessions'],
      });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal membuka sesi kas.')),
  });

  const closeMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/cash-sessions/${openSession!.id}/close`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: { version: openSession!.version, counted_close_amount: countedClose || '0' },
      }),
    onSuccess: () => {
      toast.success('Sesi kas ditutup & rekonsiliasi selisih tercatat.');
      setClosing(false);
      setCountedClose('');
      void queryClient.invalidateQueries({
        queryKey: ['finance', orgId, branchId, 'cash-sessions'],
      });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menutup sesi kas.')),
  });

  if (!canManage) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white px-4 py-3 print:hidden">
      <div className="flex items-center gap-2.5 text-sm">
        <Wallet className="h-4 w-4 text-forest-700" />
        {openSession ? (
          <>
            <Badge tone="forest">Sesi Kas OPEN</Badge>
            <span className="font-mono text-xs font-semibold">{openSession.session_number}</span>
            <span className="text-xs text-ink-mute">
              Modal awal: {formatMoney(openSession.opening_balance, openSession.currency_code)}
            </span>
          </>
        ) : (
          <>
            <Badge tone="ochre">Sesi Kas Belum Dibuka</Badge>
            <span className="text-xs text-ink-mute">Wajib dibuka untuk transaksi tunai.</span>
          </>
        )}
      </div>

      {!openSession ? (
        <div className="flex items-center gap-2">
          <Input
            value={openingBalance}
            onChange={(e) => setOpeningBalance(e.target.value)}
            placeholder="Modal awal"
            className="h-9 w-36 text-xs"
            aria-label="Modal awal kasir"
          />
          <Button size="sm" onClick={() => openMutation.mutate()} loading={openMutation.isPending}>
            Buka sesi kas
          </Button>
        </div>
      ) : closing ? (
        <div className="flex items-center gap-2">
          <Input
            value={countedClose}
            onChange={(e) => setCountedClose(e.target.value)}
            placeholder="Kas fisik terhitung"
            className="h-9 w-40 text-xs"
          />
          <Button
            size="sm"
            onClick={() => closeMutation.mutate()}
            loading={closeMutation.isPending}
          >
            Tutup & hitung
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setClosing(false)}>
            Batal
          </Button>
        </div>
      ) : (
        <Button size="sm" variant="secondary" onClick={() => setClosing(true)}>
          Tutup sesi kas
        </Button>
      )}
    </div>
  );
}
