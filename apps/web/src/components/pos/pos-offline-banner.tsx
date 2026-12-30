'use client';

import { useQueryClient } from '@tanstack/react-query';
import { RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { usePosOfflineStore } from '@/stores/pos-offline.store';
import { toast } from '@/stores/toast.store';

export function PosOfflineBanner({
  orgId,
  branchId,
}: {
  orgId: string;
  branchId: string | undefined;
}) {
  const queryClient = useQueryClient();
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const queue = usePosOfflineStore((s) => s.queue);
  const remove = usePosOfflineStore((s) => s.remove);

  const scopedQueue = useMemo(
    () =>
      branchId
        ? queue.filter((item) => item.organization_id === orgId && item.branch_id === branchId)
        : [],
    [queue, orgId, branchId],
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setOnline(window.navigator.onLine);
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  async function syncOfflineQueue() {
    if (!online || !branchId || scopedQueue.length === 0) return;
    setSyncing(true);
    let synced = 0;
    for (const item of scopedQueue) {
      try {
        await apiRequest('/sales/complete', {
          method: 'POST',
          organizationId: item.organization_id,
          branchId: item.branch_id,
          idempotencyKey: item.id,
          body: item.payload,
        });
        remove(item.id);
        synced += 1;
      } catch {
        // Biarkan tetap di antrean bila masih gagal
      }
    }
    setSyncing(false);
    if (synced > 0) {
      toast.success(`${synced} transaksi offline berhasil disinkronkan ke server.`);
      void queryClient.invalidateQueries({ queryKey: ['inventory', orgId] });
      void queryClient.invalidateQueries({ queryKey: ['finance', orgId] });
      void queryClient.invalidateQueries({ queryKey: ['products', orgId, 'pos'] });
    } else {
      toast.info('Belum ada transaksi offline yang dapat disinkronkan saat ini.');
    }
  }

  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs',
        online
          ? 'border-forest-700/20 bg-forest-50/45 text-ink'
          : 'border-danger-500/40 bg-danger-50 text-danger-600',
      )}
    >
      <div className="flex items-center gap-2.5">
        {online ? (
          <Wifi className="h-4 w-4 text-forest-700" aria-hidden="true" />
        ) : (
          <WifiOff className="h-4 w-4 text-danger-600" aria-hidden="true" />
        )}
        <span>
          {online
            ? 'Mode POS Siaga Offline aktif — koneksi internet terhubung.'
            : 'Koneksi internet terputus! Transaksi sementara akan ditampung di antrean lokal peramban.'}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <Badge tone={scopedQueue.length > 0 ? 'warn' : 'ok'}>
          Antrean Offline: {scopedQueue.length}
        </Badge>
        {scopedQueue.length > 0 && online && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            loading={syncing}
            iconLeft={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={() => void syncOfflineQueue()}
          >
            Sinkronkan Sekarang
          </Button>
        )}
      </div>
    </div>
  );
}
