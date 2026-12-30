'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Wallet } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CurrencyInput } from '@/components/ui/field';
import { ApiClientError, apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatMoney } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import type { CashSessionItem } from './finance.types';

const MONEY_PATTERN = /^\d+(\.\d{1,4})?$/;

interface CashSessionBarProps {
  orgId: string;
  branchId: string | undefined;
  canManage: boolean;
}

interface CashSessionQueryResult {
  forbidden: boolean;
  items: CashSessionItem[];
}

export function CashSessionBar({ orgId, branchId, canManage }: CashSessionBarProps) {
  const queryClient = useQueryClient();
  const [openingBalance, setOpeningBalance] = useState('');
  const [openingError, setOpeningError] = useState<string | null>(null);
  const [countedClose, setCountedClose] = useState('');
  const [closeError, setCloseError] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);

  const query = useQuery<CashSessionQueryResult>({
    queryKey: ['finance', orgId, branchId, 'cash-sessions'],
    enabled: Boolean(branchId),
    retry: false,
    queryFn: async () => {
      try {
        const res = await apiRequest<{ items: CashSessionItem[] }>(
          '/cash-sessions?page=1&page_size=5',
          {
            organizationId: orgId,
            branchId,
          },
        );
        return {
          forbidden: false,
          items: extractList<CashSessionItem>(res.data),
        };
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 403) {
          return { forbidden: true, items: [] };
        }
        throw err;
      }
    },
  });

  const isForbidden = Boolean(query.data?.forbidden);
  const openSession = (query.data?.items ?? []).find((s) => s.status === 'OPEN') ?? null;

  const openMutation = useMutation({
    mutationFn: (cleanAmount: string) =>
      apiRequest('/cash-sessions/open', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: { opening_balance: cleanAmount },
      }),
    onSuccess: () => {
      toast.success('Sesi kas berhasil dibuka.');
      setOpeningBalance('');
      setOpeningError(null);
      void queryClient.invalidateQueries({
        queryKey: ['finance', orgId, branchId, 'cash-sessions'],
      });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal membuka sesi kas.')),
  });

  const closeMutation = useMutation({
    mutationFn: (cleanAmount: string) =>
      apiRequest(`/cash-sessions/${openSession!.id}/close`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: { version: openSession!.version, counted_close_amount: cleanAmount },
      }),
    onSuccess: () => {
      toast.success('Sesi kas ditutup & rekonsiliasi selisih tercatat.');
      setClosing(false);
      setCountedClose('');
      setCloseError(null);
      void queryClient.invalidateQueries({
        queryKey: ['finance', orgId, branchId, 'cash-sessions'],
      });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menutup sesi kas.')),
  });

  function handleOpenSession() {
    const trimmed = openingBalance.trim();
    if (!MONEY_PATTERN.test(trimmed)) {
      setOpeningError('Modal awal harus angka valid (maks. 4 desimal, tanpa huruf/spasi).');
      return;
    }
    setOpeningError(null);
    openMutation.mutate(trimmed);
  }

  function handleCloseSession() {
    const trimmed = countedClose.trim();
    if (!MONEY_PATTERN.test(trimmed)) {
      setCloseError('Kas fisik harus angka valid (maks. 4 desimal, tanpa huruf/spasi).');
      return;
    }
    setCloseError(null);
    closeMutation.mutate(trimmed);
  }

  return (
    <div className="space-y-1.5 rounded-xl border border-line bg-white px-4 py-3 print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 text-sm">
          <Wallet className="h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
          {query.isLoading ? (
            <span className="text-xs text-ink-mute">Memeriksa status shift kasir…</span>
          ) : isForbidden ? (
            <>
              <Badge tone="neutral">Shift Kasir (Read-Only)</Badge>
              <span className="text-xs text-ink-mute">
                Pembukaan &amp; penutupan sesi kas tunai dikelola oleh supervisor kasir.
              </span>
            </>
          ) : openSession ? (
            <>
              <Badge tone="forest">Sesi Kas OPEN</Badge>
              <span className="font-mono text-xs font-semibold text-ink">
                {openSession.session_number}
              </span>
              <span className="text-xs text-ink-mute">
                Modal awal: {formatMoney(openSession.opening_balance, openSession.currency_code)}
              </span>
              {!canManage && <Badge tone="neutral">Hanya Baca</Badge>}
            </>
          ) : (
            <>
              <Badge tone="ochre">Sesi Kas Belum Dibuka</Badge>
              <span className="text-xs text-ink-mute">
                {canManage
                  ? 'Wajib dibuka sebelum menerima transaksi pembayaran tunai.'
                  : 'Hubungi supervisor kasir untuk membuka sesi kas tunai.'}
              </span>
            </>
          )}
        </div>

        {canManage && !isForbidden && (
          <div>
            {!openSession ? (
              <div className="flex flex-wrap items-center gap-2">
                <CurrencyInput
                  value={openingBalance}
                  invalid={Boolean(openingError)}
                  onValueChange={(val) => {
                    setOpeningBalance(val);
                    if (openingError) setOpeningError(null);
                  }}
                  placeholder="500000"
                  className="h-9 w-40 text-xs"
                  aria-label="Modal awal kasir"
                />
                <Button
                  size="sm"
                  type="button"
                  onClick={handleOpenSession}
                  loading={openMutation.isPending}
                >
                  Buka sesi kas
                </Button>
              </div>
            ) : closing ? (
              <div className="flex flex-wrap items-center gap-2">
                <CurrencyInput
                  value={countedClose}
                  invalid={Boolean(closeError)}
                  onValueChange={(val) => {
                    setCountedClose(val);
                    if (closeError) setCloseError(null);
                  }}
                  placeholder="Kas fisik terhitung"
                  className="h-9 w-44 text-xs"
                  aria-label="Kas fisik terhitung"
                />
                <Button
                  size="sm"
                  type="button"
                  onClick={handleCloseSession}
                  loading={closeMutation.isPending}
                >
                  Tutup &amp; hitung
                </Button>
                <Button
                  size="sm"
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setClosing(false);
                    setCloseError(null);
                  }}
                >
                  Batal
                </Button>
              </div>
            ) : (
              <Button
                size="sm"
                type="button"
                variant="secondary"
                onClick={() => {
                  setCloseError(null);
                  setClosing(true);
                }}
              >
                Tutup sesi kas
              </Button>
            )}
          </div>
        )}
      </div>

      {openingError && (
        <p role="alert" className="text-xs text-danger-600">
          {openingError}
        </p>
      )}
      {closeError && (
        <p role="alert" className="text-xs text-danger-600">
          {closeError}
        </p>
      )}
    </div>
  );
}
