'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  Copy,
  KeyRound,
  RefreshCw,
  Server,
  ShieldAlert,
  Terminal,
  Trash2,
} from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState } from '@/components/ui/feedback';
import { Field, Input } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime, formatRelativeTime } from '@/lib/format';
import {
  checkLocalDeviceBridgeHealth,
  DEFAULT_LOCAL_BRIDGE_URL,
  type LocalBridgeHealthResult,
} from '@/lib/hardware-bridge.client';
import { toast } from '@/stores/toast.store';
import type { BranchBridgeToken, CreatedBridgeTokenResponse } from './hardware.types';

interface HardwareBridgeModalProps {
  open: boolean;
  orgId: string;
  branchId: string;
  bridgeTokens: BranchBridgeToken[];
  canManage: boolean;
  onClose: () => void;
}

export function HardwareBridgeModal({
  open,
  orgId,
  branchId,
  bridgeTokens,
  canManage,
  onClose,
}: HardwareBridgeModalProps) {
  const queryClient = useQueryClient();
  const [health, setHealth] = useState<LocalBridgeHealthResult | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);

  const [label, setLabel] = useState('');
  const [createdToken, setCreatedToken] = useState<CreatedBridgeTokenResponse | null>(null);
  const [copiedEnv, setCopiedEnv] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<BranchBridgeToken | null>(null);

  const runHealthCheck = useCallback(async () => {
    setCheckingHealth(true);
    try {
      const result = await checkLocalDeviceBridgeHealth(DEFAULT_LOCAL_BRIDGE_URL);
      setHealth(result);
    } finally {
      setCheckingHealth(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setCreatedToken(null);
    setLabel('');
    void runHealthCheck();
  }, [open, runHealthCheck]);

  const createTokenMutation = useMutation({
    mutationFn: async (tokenLabel: string) => {
      const res = await apiRequest<CreatedBridgeTokenResponse>('/hardware/devices/bridge-tokens', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: { label: tokenLabel.trim() || undefined },
      });
      return res.data;
    },
    onSuccess: (data) => {
      setCreatedToken(data);
      setLabel('');
      toast.success('Token Bridge LAN berhasil dibuat. Segera salin konfigurasi .env Anda.');
      void queryClient.invalidateQueries({ queryKey: ['hardware-devices', orgId, branchId] });
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal membuat token Bridge LAN.'));
    },
  });

  const revokeTokenMutation = useMutation({
    mutationFn: async (tokenId: string) => {
      await apiRequest(`/hardware/devices/bridge-tokens/${tokenId}`, {
        method: 'DELETE',
        organizationId: orgId,
        branchId,
      });
    },
    onSuccess: () => {
      toast.success('Token Bridge LAN berhasil dicabut.');
      setRevokeTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['hardware-devices', orgId, branchId] });
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal mencabut token Bridge LAN.'));
    },
  });

  async function copyText(text: string, kind: 'env' | 'token') {
    try {
      await navigator.clipboard.writeText(text);
      if (kind === 'env') {
        setCopiedEnv(true);
        window.setTimeout(() => setCopiedEnv(false), 2200);
      } else {
        setCopiedToken(true);
        window.setTimeout(() => setCopiedToken(false), 2200);
      }
      toast.success(
        kind === 'env'
          ? 'Cuplikan konfigurasi .env berhasil disalin.'
          : 'Token Bridge berhasil disalin.',
      );
    } catch {
      toast.error('Gagal menyalin ke clipboard. Salin teks secara manual dari kotak di layar.');
    }
  }

  function handleCreateSubmit(e: FormEvent) {
    e.preventDefault();
    createTokenMutation.mutate(label);
  }

  return (
    <>
      <Drawer
        open={open}
        size="lg"
        title="Setup Pawsnora Local Device Bridge (LAN)"
        description="Penghubung lokal di PC kasir atau server LAN cabang untuk cetak ESC/POS silent, printer label ZPL/TSPL, lab analyzer HL7, dan radiologi DICOM."
        onClose={onClose}
        footer={
          <Button variant="secondary" onClick={onClose}>
            Tutup
          </Button>
        }
      >
        <div className="space-y-6">
          {/* Status Live Bridge di PC Ini */}
          <div className="rounded-xl border border-line bg-paper/45 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div
                  className={
                    health?.reachable
                      ? 'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ok-50 text-ok-600 ring-1 ring-ok-600/20'
                      : 'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-paper-deep text-ink-mute ring-1 ring-line'
                  }
                >
                  <Server className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-ink">
                      Deteksi Bridge di Perangkat Ini
                    </h3>
                    {checkingHealth ? (
                      <Badge tone="neutral">Memeriksa…</Badge>
                    ) : health?.reachable ? (
                      <Badge tone="ok">Aktif di PC Ini</Badge>
                    ) : (
                      <Badge tone="neutral">Belum Terdeteksi</Badge>
                    )}
                  </div>
                  <p className="mt-1 font-mono text-xs text-ink-mute">
                    {DEFAULT_LOCAL_BRIDGE_URL}/health
                  </p>
                </div>
              </div>

              <Button
                variant="secondary"
                size="sm"
                loading={checkingHealth}
                loadingText="Mengecek…"
                iconLeft={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() => void runHealthCheck()}
              >
                Cek Ulang Status
              </Button>
            </div>

            {health?.reachable ? (
              <div className="mt-3 grid gap-2 rounded-lg border border-ok-600/20 bg-white p-3 text-xs sm:grid-cols-3">
                <div>
                  <span className="text-ink-mute">Host PC:</span>{' '}
                  <strong className="font-mono text-ink">{health.host || 'localhost'}</strong>
                </div>
                <div>
                  <span className="text-ink-mute">Versi Bridge:</span>{' '}
                  <strong className="font-mono text-ink">v{health.version || '1.0.0'}</strong>
                </div>
                <div>
                  <span className="text-ink-mute">Port HL7 MLLP:</span>{' '}
                  <strong className="font-mono text-ink">{health.hl7Port ?? 2575}</strong>
                </div>
                <div className="sm:col-span-3">
                  <span className="text-ink-mute">Koneksi Cloud Cabang:</span>{' '}
                  <strong className={health.cloudConfigured ? 'text-ok-600' : 'text-warn-600'}>
                    {health.cloudConfigured
                      ? 'Terhubung dengan token cabang'
                      : 'Belum diberi PAWSNORA_BRIDGE_TOKEN'}
                  </strong>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-xs leading-relaxed text-ink-soft">
                Bridge lokal tidak terdeteksi di komputer yang sedang Anda gunakan. Hal ini normal
                jika Anda mengakses dashboard dari laptop/HP di luar meja kasir atau Bridge belum
                dijalankan di PC klinik.
              </p>
            )}
          </div>

          {/* Buat Token Baru */}
          {canManage && (
            <div className="space-y-4 rounded-xl border border-line bg-white p-4">
              <div>
                <h3 className="text-sm font-semibold text-ink">Buat Token Bridge Cabang Baru</h3>
                <p className="mt-0.5 text-xs text-ink-mute">
                  Setiap PC kasir atau server lokal cabang sebaiknya memakai token tersendiri agar
                  mudah dipantau dan dicabut bila perangkat diganti.
                </p>
              </div>

              <form
                onSubmit={handleCreateSubmit}
                className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end"
              >
                <Field label="Nama / Label PC Bridge" htmlFor="bridge-token-label">
                  <Input
                    id="bridge-token-label"
                    placeholder="Contoh: PC Kasir Utama / Server Lab LAN"
                    maxLength={80}
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                  />
                </Field>
                <Button
                  type="submit"
                  loading={createTokenMutation.isPending}
                  loadingText="Membuat…"
                  iconLeft={<KeyRound className="h-4 w-4" />}
                >
                  Buat Token Bridge
                </Button>
              </form>

              {createdToken && (
                <div className="space-y-3 rounded-xl border border-warn-600/30 bg-warn-50/45 p-4">
                  <Alert tone="warn">
                    <strong>Simpan sekarang!</strong> Token rahasia Bridge hanya ditampilkan satu
                    kali. Setelah panel ini ditutup, Anda tidak dapat melihat token mentahnya lagi.
                  </Alert>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs text-ink-soft">
                      Label: <strong className="text-ink">{createdToken.label}</strong> · Prefix:{' '}
                      <code className="rounded bg-white px-1.5 py-0.5 font-mono text-ink">
                        {createdToken.token_prefix}…
                      </code>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        iconLeft={
                          copiedToken ? (
                            <Check className="h-3.5 w-3.5 text-ok-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )
                        }
                        onClick={() => void copyText(createdToken.plain_token, 'token')}
                      >
                        {copiedToken ? 'Token Disalin' : 'Salin Token'}
                      </Button>
                      <Button
                        size="sm"
                        iconLeft={
                          copiedEnv ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )
                        }
                        onClick={() => void copyText(createdToken.env_snippet, 'env')}
                      >
                        {copiedEnv ? 'Konfigurasi Disalin' : 'Salin Konfigurasi (.env)'}
                      </Button>
                    </div>
                  </div>

                  <pre className="overflow-x-auto rounded-lg border border-line bg-ink px-3.5 py-3 font-mono text-xs leading-relaxed text-paper">
                    {createdToken.env_snippet}
                  </pre>
                </div>
              )}
            </div>
          )}

          {/* Panduan 3 Langkah */}
          <div className="rounded-xl border border-line bg-paper/35 p-4">
            <div className="mb-3 flex items-center gap-2">
              <Terminal className="h-4 w-4 text-forest-700" />
              <h3 className="text-sm font-semibold text-ink">
                Panduan 3 Langkah Menjalankan Bridge di PC Klinik
              </h3>
            </div>
            <ol className="space-y-2.5 text-xs leading-relaxed text-ink-soft">
              <li className="flex gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-forest-700 font-mono text-[11px] font-semibold text-white">
                  1
                </span>
                <span>
                  Klik <strong>Buat Token Bridge</strong> di atas lalu salin seluruh isi konfigurasi{' '}
                  <code className="rounded bg-white px-1 py-0.5 font-mono text-ink">.env</code>.
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-forest-700 font-mono text-[11px] font-semibold text-white">
                  2
                </span>
                <span>
                  Pada PC kasir / server LAN (Node.js ≥ 20), buka direktori{' '}
                  <code className="rounded bg-white px-1 py-0.5 font-mono text-ink">
                    apps/device-bridge
                  </code>{' '}
                  dan jalankan{' '}
                  <code className="rounded bg-white px-1 py-0.5 font-mono text-ink">
                    node src/index.mjs
                  </code>{' '}
                  dengan variabel lingkungan tersebut.
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-forest-700 font-mono text-[11px] font-semibold text-white">
                  3
                </span>
                <span>
                  Klik <strong>Cek Ulang Status</strong> di atas. Bridge otomatis mengirim detak
                  jantung tiap 45 detik dan membuka port cetak lokal{' '}
                  <code className="rounded bg-white px-1 py-0.5 font-mono text-ink">18920</code>{' '}
                  serta HL7 TCP{' '}
                  <code className="rounded bg-white px-1 py-0.5 font-mono text-ink">2575</code>.
                </span>
              </li>
            </ol>
          </div>

          {/* Daftar Token Cabang */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink">
                Daftar Token Bridge Cabang ({bridgeTokens.length})
              </h3>
            </div>

            {bridgeTokens.length === 0 ? (
              <EmptyState
                compact
                icon={<KeyRound className="h-5 w-5" />}
                title="Belum ada token Bridge LAN"
                description="Buat token Bridge bila cabang memakai printer thermal/label jaringan LAN, analyzer lab HL7, atau radiologi DICOM."
              />
            ) : (
              <div className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
                {bridgeTokens.map((tok) => (
                  <div
                    key={tok.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-ink">{tok.label}</span>
                        <code className="rounded bg-paper-deep px-1.5 py-0.5 font-mono text-xs text-ink-soft">
                          {tok.token_prefix}…
                        </code>
                        {!tok.is_active ? (
                          <Badge tone="danger">Dicabut</Badge>
                        ) : tok.online ? (
                          <Badge tone="ok">Online</Badge>
                        ) : (
                          <Badge tone="neutral">Menunggu Heartbeat</Badge>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-mute">
                        <span>Host: {tok.last_bridge_host || 'Belum terhubung'}</span>
                        {tok.last_bridge_version && <span>Versi: v{tok.last_bridge_version}</span>}
                        <span>
                          Terakhir aktif:{' '}
                          {tok.last_seen_at
                            ? `${formatRelativeTime(tok.last_seen_at)} (${formatDateTime(tok.last_seen_at)})`
                            : 'Belum pernah'}
                        </span>
                      </div>
                    </div>

                    {canManage && tok.is_active && (
                      <Button
                        variant="secondary"
                        size="sm"
                        iconLeft={<Trash2 className="h-3.5 w-3.5 text-danger-600" />}
                        onClick={() => setRevokeTarget(tok)}
                      >
                        Cabut Token
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Drawer>

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        tone="danger"
        title="Cabut Token Bridge LAN?"
        description={
          <div className="space-y-2">
            <p>
              Token <strong>{revokeTarget?.label}</strong> ({revokeTarget?.token_prefix}…) akan
              langsung dinonaktifkan. PC kasir atau server lokal yang memakai token ini tidak lagi
              dapat mengirim detak jantung atau hasil lab/DICOM hingga diberi token baru.
            </p>
            <div className="flex items-center gap-1.5 text-xs text-danger-600">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
              <span>Tindakan ini tidak dapat dibatalkan.</span>
            </div>
          </div>
        }
        confirmLabel="Ya, Cabut Token"
        loading={revokeTokenMutation.isPending}
        onCancel={() => setRevokeTarget(null)}
        onConfirm={() => {
          if (revokeTarget) revokeTokenMutation.mutate(revokeTarget.id);
        }}
      />
    </>
  );
}
