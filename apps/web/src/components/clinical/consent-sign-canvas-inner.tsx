'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, Eraser, Lock, PenTool } from 'lucide-react';
import Link from 'next/link';
import { type PointerEvent, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { Field, Input, Select } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';

const SIGNER_ROLE_OPTIONS = [
  { value: 'OWNER', label: 'Pemilik Hewan' },
  { value: 'CAREGIVER', label: 'Wali / Pendamping' },
  { value: 'WITNESS', label: 'Saksi' },
  { value: 'CLINICIAN', label: 'Dokter Hewan' },
];

export function ConsentSignCanvasInner({
  orgSlug,
  orgId,
  branchId,
  consentId,
}: {
  orgSlug: string;
  orgId: string;
  branchId: string | undefined;
  consentId: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [hasStroke, setHasStroke] = useState(false);
  const [signerName, setSignerName] = useState('');
  const [signerRole, setSignerRole] = useState('OWNER');

  const query = useQuery({
    queryKey: ['consents', orgId, consentId],
    queryFn: async () =>
      (
        await apiRequest<{
          id: string;
          title?: string;
          body_snapshot?: string;
          status: string;
          signatures?: Array<{
            id: string;
            signer_name: string;
            signer_role: string;
            signed_at: string;
          }>;
        }>(`/consents/${consentId}`, { organizationId: orgId, branchId })
      ).data,
  });

  function getPos(e: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width > 0 ? canvas.width / rect.width : 1;
    const scaleY = rect.height > 0 ? canvas.height / rect.height : 1;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  function onPointerDown(e: PointerEvent<HTMLCanvasElement>) {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#17211D';
    setDrawing(true);
    setHasStroke(true);
  }

  function onPointerMove(e: PointerEvent<HTMLCanvasElement>) {
    if (!drawing) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  function onPointerUp() {
    setDrawing(false);
  }

  function clearCanvas() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  }

  const signMutation = useMutation({
    mutationFn: async () => {
      const dataUrl = canvasRef.current?.toDataURL('image/png') ?? 'signed-canvas';
      return apiRequest(`/consents/${consentId}/sign`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          signer_name: signerName.trim(),
          signer_role: signerRole,
          signature_method: 'DIGITAL_DRAW',
          signature_payload: dataUrl,
        },
      });
    },
    onSuccess: () => {
      toast.success('Persetujuan medis berhasil ditandatangani secara digital.');
      void query.refetch();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (query.isLoading) return <Skeleton className="h-64 w-full" />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;

  const status = query.data?.status;
  const isLocked = Boolean(status && status !== 'PENDING');
  const signatures = query.data?.signatures ?? [];
  const latestSignature = signatures[signatures.length - 1];
  const encountersHref = `/org/${orgSlug}/clinical/encounters`;

  return (
    <div className="space-y-6">
      <Link
        href={encountersHref}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-forest-700 hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Kembali ke Kunjungan Klinis</span>
      </Link>

      <Panel
        title={query.data?.title ?? 'Lembar Persetujuan Tindakan Medis'}
        actions={
          <Badge tone={status === 'SIGNED' ? 'ok' : status === 'PENDING' ? 'warn' : 'neutral'}>
            {formatEnumLabel(status)}
          </Badge>
        }
      >
        <div className="whitespace-pre-wrap rounded-xl border border-line bg-paper/40 p-4 text-sm leading-relaxed text-ink">
          {query.data?.body_snapshot ?? 'Dokumen persetujuan tindakan medis veteriner.'}
        </div>

        {isLocked ? (
          <div className="mt-5 rounded-xl border border-forest-200 bg-forest-50/50 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-forest-100 text-forest-700">
                  {status === 'SIGNED' ? (
                    <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Lock className="h-5 w-5" aria-hidden="true" />
                  )}
                </span>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-ink">
                    {status === 'SIGNED'
                      ? 'Persetujuan Medis Telah Ditandatangani & Terkunci'
                      : 'Dokumen Persetujuan Terkunci'}
                  </p>
                  <p className="text-xs leading-relaxed text-ink-soft">
                    {status === 'SIGNED' ? (
                      latestSignature ? (
                        <>
                          Dokumen ini telah ditandatangani secara digital oleh{' '}
                          <strong className="text-ink">{latestSignature.signer_name}</strong> (
                          {formatEnumLabel(latestSignature.signer_role)})
                          {latestSignature.signed_at
                            ? ` pada ${formatDateTime(latestSignature.signed_at)}`
                            : ''}{' '}
                          dan kini bersifat permanen.
                        </>
                      ) : (
                        'Dokumen persetujuan ini sudah terverifikasi dan dikunci secara permanen sehingga tidak dapat ditandatangani ulang.'
                      )
                    ) : (
                      `Status dokumen saat ini adalah ${formatEnumLabel(status)} sehingga formulir tanda tangan digital tidak lagi tersedia.`
                    )}
                  </p>
                </div>
              </div>
              <Link
                href={encountersHref}
                className="touch-press inline-flex h-9 items-center gap-1.5 rounded-lg border border-line-strong bg-white px-3.5 text-xs font-medium text-ink hover:bg-paper-deep"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Kembali ke Kunjungan</span>
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Field label="Nama Penandatangan" htmlFor="signer-name" required>
                <Input
                  id="signer-name"
                  value={signerName}
                  onChange={(e) => setSignerName(e.target.value)}
                  placeholder="Masukkan nama lengkap penandatangan…"
                />
              </Field>
              <Field label="Peran Penandatangan" htmlFor="signer-role">
                <Select
                  id="signer-role"
                  value={signerRole}
                  options={SIGNER_ROLE_OPTIONS}
                  placeholder="Pilih peran…"
                  onChange={(e) => setSignerRole(e.target.value)}
                />
              </Field>
            </div>

            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
                  Kanvas Tanda Tangan Digital
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  iconLeft={<Eraser className="h-3.5 w-3.5" />}
                  onClick={clearCanvas}
                >
                  Bersihkan
                </Button>
              </div>
              <canvas
                ref={canvasRef}
                width={640}
                height={180}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerLeave={onPointerUp}
                className="w-full touch-none rounded-xl border border-dashed border-line-strong bg-white"
              />
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <Button
                type="button"
                loading={signMutation.isPending}
                disabled={!signerName.trim() || !hasStroke}
                iconLeft={<PenTool className="h-4 w-4" />}
                onClick={() => signMutation.mutate()}
              >
                Simpan Tanda Tangan Digital
              </Button>
            </div>
          </>
        )}

        {signatures.length > 0 && (
          <div className="mt-5 border-t border-line pt-4">
            <p className="text-xs font-semibold uppercase text-ink-mute">Riwayat Tanda Tangan</p>
            <div className="mt-2 space-y-2">
              {signatures.map((sig) => (
                <div
                  key={sig.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-paper/35 px-3 py-2 text-xs text-ink"
                >
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-forest-700" aria-hidden="true" />
                    <span className="font-semibold">{sig.signer_name}</span>
                    <span className="text-ink-mute">({formatEnumLabel(sig.signer_role)})</span>
                  </div>
                  {sig.signed_at && (
                    <span className="font-mono text-[11px] text-ink-mute">
                      {formatDateTime(sig.signed_at)}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </Panel>
    </div>
  );
}
