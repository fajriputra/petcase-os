'use client';

import { useMutation } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, ClipboardList, Info, Receipt } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { CheckboxField } from '@/components/ui/checkbox-field';
import { Drawer } from '@/components/ui/drawer';
import { Alert } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatEnumLabel, formatMoney } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { computeBoardingCheckoutSummary, formatBoardingDateTime } from './boarding.utils';
import { BOARDING_PAYMENT_METHOD_OPTIONS } from './pet-services.constants';
import type {
  BoardingCheckOutResult,
  BoardingPaymentMethod,
  BoardingStayItem,
} from './pet-services.types';

export function BoardingCheckoutDrawer({
  stay,
  orgId,
  branchId,
  canIssueInvoice = false,
  canRecordPayment = false,
  onClose,
  onOpenDailyLog,
  onCheckedOut,
}: {
  stay: BoardingStayItem | null;
  orgId: string;
  branchId: string | undefined;
  canIssueInvoice?: boolean;
  canRecordPayment?: boolean;
  onClose: () => void;
  onOpenDailyLog: (stayId: string) => void;
  onCheckedOut: () => Promise<void>;
}) {
  const [checkOutNotes, setCheckOutNotes] = useState('');
  const [createInvoice, setCreateInvoice] = useState(canIssueInvoice);
  const [payRemainingNow, setPayRemainingNow] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<BoardingPaymentMethod>('CASH');
  const [paymentReference, setPaymentReference] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (stay) {
      setCheckOutNotes('');
      setCreateInvoice(canIssueInvoice);
      setPayRemainingNow(false);
      setPaymentMethod('CASH');
      setPaymentReference('');
      setErrorMsg(null);
    }
  }, [stay, canIssueInvoice]);

  const summary = useMemo(() => (stay ? computeBoardingCheckoutSummary(stay) : null), [stay]);

  const dailyLogsCount = stay
    ? (stay.daily_logs_count ?? stay.daily_logs?.length ?? 0)
    : 0;

  const canOfferImmediateSettlement = Boolean(
    canIssueInvoice && createInvoice && summary && summary.netPayable > 0 && canRecordPayment,
  );

  const checkOutMut = useMutation({
    mutationFn: async () => {
      if (!stay) return null;
      const shouldCreateInvoice = canIssueInvoice && createInvoice && (summary?.subtotal ?? 0) > 0;
      const shouldPayRemainingNow =
        shouldCreateInvoice && canRecordPayment && payRemainingNow && (summary?.netPayable ?? 0) > 0;

      const res = await apiRequest<BoardingCheckOutResult>(
        `/boarding-stays/${stay.id}/check-out`,
        {
          method: 'POST',
          organizationId: orgId,
          branchId,
          body: {
            check_out_notes: checkOutNotes.trim() || undefined,
            create_invoice: shouldCreateInvoice,
            ...(shouldPayRemainingNow
              ? {
                  pay_remaining_now: true,
                  payment_method: paymentMethod,
                  payment_reference: paymentReference.trim() || undefined,
                }
              : {}),
          },
        },
      );
      return res.data;
    },
    onSuccess: async (data) => {
      setErrorMsg(null);
      if (data?.invoice_number) {
        const paidNow = Number(data.paid_now_amount ?? 0);
        if (data.invoice_status === 'PAID' && paidNow > 0) {
          toast.success(
            `Check-out selesai! Faktur ${data.invoice_number} diterbitkan dengan status LUNAS (pelunasan ${formatMoney(String(paidNow), data.currency_code ?? 'IDR')} tercatat).`,
          );
        } else if (data.invoice_status === 'PAID') {
          toast.success(
            `Check-out selesai! Faktur ${data.invoice_number} otomatis diterbitkan dengan status LUNAS.`,
          );
        } else if (data.invoice_status === 'PARTIALLY_PAID') {
          toast.success(
            `Check-out selesai! Faktur ${data.invoice_number} otomatis diterbitkan dengan status Dibayar Sebagian.`,
          );
        } else {
          toast.success(
            `Check-out selesai! Faktur ${data.invoice_number} otomatis diterbitkan dengan status Terbit.`,
          );
        }
      } else {
        toast.success('Check-out penitipan hewan berhasil diselesaikan.');
      }
      onClose();
      await onCheckedOut();
    },
    onError: (err) => {
      setErrorMsg(describeApiError(err, 'Gagal menyelesaikan proses check-out penitipan.'));
    },
  });

  const handleClose = () => {
    if (checkOutMut.isPending) return;
    setErrorMsg(null);
    onClose();
  };

  return (
    <Drawer
      open={Boolean(stay)}
      onClose={handleClose}
      size="lg"
      title={stay ? `Ringkasan Check-Out — ${stay.pet_name ?? 'Anabul'}` : 'Ringkasan Check-Out'}
      description="Tinjau durasi menginap, estimasi biaya & potongan DP, catatan kondisi pulang, serta penerbitan faktur otomatis."
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            disabled={checkOutMut.isPending}
            onClick={handleClose}
          >
            Batal
          </Button>
          <Button
            type="button"
            loading={checkOutMut.isPending}
            loadingText="Memproses Check-Out…"
            onClick={() => {
              setErrorMsg(null);
              checkOutMut.mutate();
            }}
          >
            {canOfferImmediateSettlement && payRemainingNow
              ? 'Check-Out & Lunasi Tagihan'
              : 'Selesaikan Check-Out'}
          </Button>
        </>
      }
    >
      {stay && summary && (
        <div className="space-y-5">
          {errorMsg && <Alert tone="danger">{errorMsg}</Alert>}

          {/* Informasi Tamu & Kamar */}
          <div className="rounded-xl border border-line bg-paper/45 p-4 text-sm">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-ink-mute">
                  Hewan &amp; Pemilik
                </p>
                <p className="mt-0.5 font-semibold text-ink">{stay.pet_name ?? '—'}</p>
                {stay.customer_name && (
                  <p className="text-xs text-ink-soft">{stay.customer_name}</p>
                )}
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-ink-mute">
                  Zona &amp; Unit Kamar
                </p>
                <p className="mt-0.5 font-semibold text-ink">
                  {stay.zone_name ? `${stay.zone_name} · ` : ''}
                  {stay.room_name ?? stay.room_code ?? '—'}
                </p>
                <p className="text-xs text-ink-soft">
                  {stay.room_code ? `${stay.room_code} · ` : ''}
                  {stay.room_tier ? formatEnumLabel(stay.room_tier) : 'Penitipan'}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-ink-mute">
                  Waktu Check-In
                </p>
                <p className="mt-0.5 text-xs font-medium text-ink">
                  {formatBoardingDateTime(stay.checked_in_at)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-ink-mute">
                  Durasi Dihitung
                </p>
                <p className="mt-0.5 text-xs font-semibold text-forest-800">
                  {summary.nights} malam (minimal 1 malam)
                </p>
              </div>
            </div>
          </div>

          {/* Indikator Laporan Harian (Soft Warning jika 0, tidak memblokir check-out) */}
          {dailyLogsCount === 0 ? (
            <div className="rounded-xl border border-ochre-300 bg-ochre-50/75 p-4">
              <div className="flex items-start gap-3">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-ochre-700"
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink">
                    Belum ada laporan harian yang dicatat untuk sesi ini
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-ink-soft">
                    Anda tetap dapat menyelesaikan check-out sekarang, atau mencatat satu laporan
                    kondisi terakhir agar pemilik dapat melihat riwayatnya di Portal Anabul.
                  </p>
                  <div className="mt-3">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      iconLeft={<ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />}
                      onClick={() => onOpenDailyLog(stay.id)}
                    >
                      Catat Laporan Terakhir
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2.5 rounded-xl border border-forest-200 bg-forest-50/60 px-4 py-3 text-xs text-forest-900">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
              <span>
                Tercatat <strong>{dailyLogsCount} laporan harian</strong> untuk sesi menginap ini.
              </span>
            </div>
          )}

          {/* Ringkasan Estimasi Biaya */}
          <div className="space-y-2.5 rounded-xl border border-line bg-white p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-ink-mute">
              <Receipt className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
              <span>Rincian Estimasi Biaya</span>
            </div>
            <div className="space-y-2 text-sm">
              <div className="flex items-center justify-between gap-2 text-ink-soft">
                <span>
                  Biaya Penitipan ({summary.nights} malam ×{' '}
                  {formatMoney(String(summary.dailyRate), summary.currencyCode)})
                </span>
                <span className="font-mono font-medium text-ink">
                  {formatMoney(String(summary.subtotal), summary.currencyCode)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-ink-soft">
                <span>Potongan DP Terbayar</span>
                <span className="font-mono font-medium text-forest-700">
                  {summary.depositApplied > 0
                    ? `- ${formatMoney(String(summary.depositApplied), summary.currencyCode)}`
                    : formatMoney('0', summary.currencyCode)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-line pt-2.5">
                <span className="font-semibold text-ink">Estimasi Sisa Tagihan</span>
                <span className="font-mono text-base font-bold text-ink">
                  {formatMoney(String(summary.netPayable), summary.currencyCode)}
                </span>
              </div>
            </div>
          </div>

          {/* Catatan Kondisi Pulang */}
          <Field
            label="Catatan Kondisi Pulang (Opsional)"
            hint="Maksimal 1.000 karakter. Disimpan sebagai ringkasan kondisi anabul saat dijemput."
          >
            <Textarea
              rows={3}
              maxLength={1000}
              value={checkOutNotes}
              onChange={(e) => setCheckOutNotes(e.target.value)}
              placeholder="Contoh: Hewan sehat & aktif, nafsu makan baik, obat habis sesuai jadwal, perlengkapan lengkap dikembalikan."
            />
          </Field>

          {/* Opsi Terbitkan Faktur Otomatis */}
          <div
            className={
              canIssueInvoice
                ? 'rounded-xl border border-forest-200/80 bg-forest-50/40 p-4'
                : 'rounded-xl border border-line bg-paper/45 p-4'
            }
          >
            <CheckboxField
              name="create_boarding_invoice"
              label="Terbitkan Faktur Tagihan Otomatis ke Menu Faktur"
              description={
                !canIssueInvoice
                  ? 'Akun Anda tidak memiliki izin menerbitkan faktur (finance.invoice.manage). Check-out tetap dapat diselesaikan tanpa penerbitan faktur otomatis; hubungi kasir atau admin untuk penagihan.'
                  : summary.subtotal > 0
                    ? summary.depositApplied >= summary.subtotal
                      ? 'Faktur akan otomatis diterbitkan dengan status LUNAS karena DP telah menutupi seluruh tagihan.'
                      : summary.depositApplied > 0
                        ? 'Faktur akan otomatis diterbitkan dengan status DIBAYAR SEBAGIAN sesuai DP yang telah diterima.'
                        : 'Faktur akan otomatis diterbitkan dengan status TERBIT dan dapat langsung ditagihkan di menu Keuangan → Faktur.'
                    : 'Tarif kamar Rp 0; faktur hanya diterbitkan apabila total tagihan lebih dari Rp 0.'
              }
              checked={canIssueInvoice && createInvoice}
              disabled={!canIssueInvoice || summary.subtotal <= 0}
              onChange={(e) => {
                const nextChecked = e.target.checked;
                setCreateInvoice(nextChecked);
                if (!nextChecked) {
                  setPayRemainingNow(false);
                }
              }}
            />
          </div>

          {/* Opsi Pelunasan Langsung Sisa Tagihan */}
          {canOfferImmediateSettlement && (
            <div className="space-y-3 rounded-xl border border-line bg-white p-4">
              <CheckboxField
                name="pay_boarding_remaining_now"
                label={`Terima Pelunasan Sisa ${formatMoney(String(summary.netPayable), summary.currencyCode)} Sekarang`}
                description={
                  payRemainingNow
                    ? 'Faktur akan langsung berstatus LUNAS dan pembayaran dicatat otomatis ke menu Pembayaran.'
                    : `Sisa ${formatMoney(String(summary.netPayable), summary.currencyCode)} akan tercatat pada Faktur (status ${summary.depositApplied > 0 ? 'Dibayar Sebagian' : 'Terbit'}) dan dapat dilunasi di menu Keuangan → Faktur & Tagihan.`
                }
                checked={payRemainingNow}
                onChange={(e) => setPayRemainingNow(e.target.checked)}
              />

              {payRemainingNow && (
                <div className="space-y-3 border-t border-line pt-3">
                  <Field label="Metode Pembayaran" required>
                    <Select
                      value={paymentMethod}
                      options={BOARDING_PAYMENT_METHOD_OPTIONS.map((opt) => ({
                        value: opt.value,
                        label: opt.label,
                      }))}
                      onChange={(e) =>
                        setPaymentMethod(e.target.value as BoardingPaymentMethod)
                      }
                    />
                  </Field>

                  {paymentMethod === 'CASH' && (
                    <div className="flex items-start gap-2 rounded-lg border border-ochre-200 bg-ochre-50/70 px-3 py-2 text-xs text-ink-soft">
                      <Info
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ochre-700"
                        aria-hidden="true"
                      />
                      <span>
                        Pembayaran tunai memerlukan <strong>sesi kas aktif (OPEN)</strong> di menu{' '}
                        <strong>Kasir (POS)</strong> pada cabang ini. Pilih metode non-tunai jika
                        sesi kas belum dibuka.
                      </span>
                    </div>
                  )}

                  <Field
                    label="No. Referensi / Catatan (Opsional)"
                    hint="Maksimal 160 karakter. Mis. nomor referensi transfer, bukti QRIS, atau catatan kasir."
                  >
                    <Input
                      maxLength={160}
                      value={paymentReference}
                      onChange={(e) => setPaymentReference(e.target.value)}
                      placeholder="Mis. No. Ref Transfer / Bukti QRIS"
                    />
                  </Field>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </Drawer>
  );
}
