'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  CreditCard,
  Info,
  Landmark,
  Loader2,
  PawPrint,
  Printer,
  QrCode,
  Receipt,
  RefreshCw,
  Trash2,
  UserRound,
  Wallet,
  X,
} from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { Drawer } from '@/components/ui/drawer';
import { CheckboxField, Field, Input } from '@/components/ui/field';
import { useCustomerCombobox } from '@/hooks/use-entity-comboboxes';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/format';
import { printInvoiceDocument } from '@/lib/print-document';
import { toast } from '@/stores/toast.store';
import { INVOICE_STATUS_LABELS } from './finance.constants';
import type { InvoiceListItem } from './finance.types';
import { type PickedBillingLine, QuickBillItemPickers } from './quick-bill-item-pickers';
import type {
  BillingPreviewResponse,
  QuickBillDraftLine,
  QuickBillDrawerProps,
  QuickBillPaymentMethod,
} from './quick-bill.types';

export type { BillingSourceType, QuickBillDrawerProps } from './quick-bill.types';

interface PaymentMethodCardOption {
  method: QuickBillPaymentMethod;
  label: string;
  description: string;
  icon: typeof Banknote;
}

const PAYMENT_METHOD_OPTIONS: readonly PaymentMethodCardOption[] = [
  {
    method: 'CASH',
    label: 'Tunai (Wajib Sesi Kas)',
    description: 'Tercatat otomatis pada sesi kas aktif cabang.',
    icon: Banknote,
  },
  {
    method: 'QRIS',
    label: 'QRIS Statis Cabang',
    description: 'Pelanggan scan QRIS statis dan staf verifikasi.',
    icon: QrCode,
  },
  {
    method: 'CARD',
    label: 'Kartu Debit / Kredit (EDC)',
    description: 'Pembayaran via terminal EDC debit/kredit.',
    icon: CreditCard,
  },
  {
    method: 'BANK_TRANSFER',
    label: 'Transfer Bank',
    description: 'Transfer rekening bank yang telah masuk.',
    icon: Landmark,
  },
  {
    method: 'EWALLET',
    label: 'E-Wallet Manual',
    description: 'GoPay, OVO, DANA, ShopeePay, dll.',
    icon: Wallet,
  },
];

const SOURCE_TAG_LABELS: Record<string, string> = {
  GROOMING: 'Grooming',
  ADMISSION: 'Rawat Inap',
  ADMISSION_BED: 'Kamar / Bed',
  MEDICATION: 'Obat Rawat Inap',
  EMERGENCY: 'IGD',
  PROCEDURE: 'Tindakan',
  VACCINATION: 'Vaksinasi',
  DISPENSING: 'Obat Resep',
  LAB_ORDER: 'Lab',
  ENCOUNTER: 'Klinis',
  SURGERY: 'Bedah',
  SURGERY_MATERIAL: 'Material Bedah',
  SERVICE: 'Layanan',
  PRODUCT: 'Produk',
};

function roundMoney4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function parseNonNegNumber(raw: string): number {
  const cleaned = raw.trim();
  if (!cleaned) return 0;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : Number.NaN;
}

function formatNumericInput(raw: string): string {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return '0';
  return Number.isInteger(num) ? String(num) : String(num);
}

function formatMoneyPayload(num: number): string {
  return roundMoney4(Math.max(0, num)).toFixed(4);
}

function formatQtyPayload(num: number): string {
  const rounded = Math.round(num * 1_000_000) / 1_000_000;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(6).replace(/0+$/, '');
}

let draftRowCounter = 0;
function createDraftLine(partial?: Partial<Omit<QuickBillDraftLine, 'localId'>>): QuickBillDraftLine {
  draftRowCounter += 1;
  return {
    localId: `qb-row-${draftRowCounter}`,
    description: partial?.description ?? '',
    quantity: partial?.quantity ?? '1',
    unit_price: partial?.unit_price ?? '0',
    discount_amount: partial?.discount_amount ?? '0',
    source_tag: partial?.source_tag,
  };
}

interface QuickBillRequestBody {
  source_type?: QuickBillDrawerProps['sourceType'];
  source_id?: string;
  customer_id?: string | null;
  lines: Array<{
    description: string;
    quantity: string;
    unit_price: string;
    discount_amount?: string;
  }>;
  pay_now?: boolean;
  payment_method?: QuickBillPaymentMethod;
  payment_reference?: string;
}

export function QuickBillDrawer({
  open,
  orgId,
  branchId,
  sourceType,
  sourceId,
  title,
  canIssueInvoice = true,
  canRecordPayment = false,
  onClose,
  onSuccess,
}: QuickBillDrawerProps) {
  const queryClient = useQueryClient();
  const submitSeqRef = useRef(0);
  const initializedPreviewKeyRef = useRef<string | null>(null);

  const isSourceMode = Boolean(sourceType && sourceId);
  const previewKey = isSourceMode ? `${sourceType}:${sourceId}` : 'MANUAL';

  const [lines, setLines] = useState<QuickBillDraftLine[]>(() => [createDraftLine()]);
  const [manualCustomerId, setManualCustomerId] = useState<string>('');
  const [payNow, setPayNow] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<QuickBillPaymentMethod>('CASH');
  const [paymentReference, setPaymentReference] = useState('');
  const [touchedSubmit, setTouchedSubmit] = useState(false);
  const [createdInvoice, setCreatedInvoice] = useState<InvoiceListItem | null>(null);
  const [printingExisting, setPrintingExisting] = useState(false);

  const customerCombo = useCustomerCombobox(orgId, {
    enabled: open && !isSourceMode,
    activeOnly: true,
  });

  const previewQuery = useQuery({
    queryKey: ['finance', orgId, branchId, 'billing-preview', sourceType, sourceId],
    enabled: open && isSourceMode && Boolean(branchId),
    staleTime: 0,
    queryFn: async () => {
      const qs = new URLSearchParams({
        source_type: sourceType!,
        source_id: sourceId!,
      });
      const res = await apiRequest<BillingPreviewResponse>(
        `/finance/billing-preview?${qs.toString()}`,
        { organizationId: orgId, branchId },
      );
      return res.data;
    },
  });

  // Reset form ketika drawer dibuka / sumber berubah
  useEffect(() => {
    if (!open) {
      initializedPreviewKeyRef.current = null;
      return;
    }
    setCreatedInvoice(null);
    setPayNow(false);
    setPaymentMethod('CASH');
    setPaymentReference('');
    setTouchedSubmit(false);
    setManualCustomerId('');
    if (!isSourceMode) {
      initializedPreviewKeyRef.current = 'MANUAL';
      setLines([createDraftLine()]);
    }
  }, [open, isSourceMode, sourceType, sourceId]);

  // Pre-populasi baris dari billing-preview untuk mode sumber layanan
  useEffect(() => {
    if (!open || !isSourceMode || !previewQuery.data) return;
    if (initializedPreviewKeyRef.current === previewKey) return;
    initializedPreviewKeyRef.current = previewKey;

    const suggested = previewQuery.data.suggested_lines;
    if (suggested.length > 0) {
      setLines(
        suggested.map((item) =>
          createDraftLine({
            description: item.description,
            quantity: formatNumericInput(item.quantity),
            unit_price: formatNumericInput(item.unit_price),
            discount_amount: '0',
            source_tag: item.source_tag,
          }),
        ),
      );
    } else {
      setLines([createDraftLine()]);
    }
  }, [open, isSourceMode, previewKey, previewQuery.data]);

  const preview = isSourceMode ? (previewQuery.data ?? null) : null;
  const existingInvoice = preview?.existing_invoice ?? null;
  const depositPaid = useMemo(() => {
    if (!preview) return 0;
    const val = Number(preview.deposit_paid_amount);
    return Number.isFinite(val) && val > 0 ? roundMoney4(val) : 0;
  }, [preview]);

  const lineMetrics = useMemo(() => {
    let subtotal = 0;
    let totalDiscount = 0;
    let grandTotal = 0;
    let firstError: string | null = null;

    const rows = lines.map((line, idx) => {
      const rowNum = idx + 1;
      const desc = line.description.trim();
      const qty = parseNonNegNumber(line.quantity);
      const price = parseNonNegNumber(line.unit_price);
      const disc = parseNonNegNumber(line.discount_amount);

      const validQty = Number.isFinite(qty) && qty > 0;
      const validPrice = Number.isFinite(price) && price >= 0;
      const validDisc = Number.isFinite(disc) && disc >= 0;

      const gross = validQty && validPrice ? roundMoney4(qty * price) : 0;
      const safeDisc = validDisc ? roundMoney4(disc) : 0;
      const lineTotal = roundMoney4(Math.max(0, gross - safeDisc));

      let rowError: string | null = null;
      if (desc.length < 2) {
        rowError = `Deskripsi baris #${rowNum} minimal 2 karakter.`;
      } else if (!validQty) {
        rowError = `Qty baris #${rowNum} harus lebih besar dari 0.`;
      } else if (!validPrice) {
        rowError = `Harga satuan baris #${rowNum} tidak valid.`;
      } else if (!validDisc) {
        rowError = `Diskon baris #${rowNum} tidak valid.`;
      } else if (safeDisc > gross) {
        rowError = `Diskon baris #${rowNum} melebihi subtotal baris.`;
      }

      if (rowError && !firstError) {
        firstError = rowError;
      }

      subtotal = roundMoney4(subtotal + gross);
      totalDiscount = roundMoney4(totalDiscount + Math.min(safeDisc, gross));
      grandTotal = roundMoney4(grandTotal + lineTotal);

      return {
        localId: line.localId,
        gross,
        lineTotal,
        rowError,
      };
    });

    if (!firstError && grandTotal <= 0) {
      firstError = 'Total tagihan faktur harus lebih besar dari Rp 0.';
    }

    const depositApplied = roundMoney4(Math.min(depositPaid, grandTotal));
    const remaining = roundMoney4(Math.max(0, grandTotal - depositApplied));

    return {
      rows,
      subtotal,
      totalDiscount,
      grandTotal,
      depositApplied,
      remaining,
      firstError,
    };
  }, [depositPaid, lines]);

  const submitMutation = useMutation({
    mutationFn: async ({
      body,
      submitKey,
    }: {
      body: QuickBillRequestBody;
      submitKey: string;
    }) => {
      const res = await apiRequest<InvoiceListItem>('/invoices/quick-bill', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        idempotencyKey: `quick-bill-${sourceType ?? 'manual'}-${sourceId ?? 'new'}-${submitKey}`,
        body,
      });
      return res.data;
    },
    onSuccess: async (invoice) => {
      await queryClient.invalidateQueries({
        queryKey: ['finance', orgId, branchId, 'invoices'],
      });
      if (isSourceMode) {
        await queryClient.invalidateQueries({
          queryKey: ['finance', orgId, branchId, 'billing-preview', sourceType, sourceId],
        });
      }
      if (payNow && paymentMethod === 'CASH') {
        await queryClient.invalidateQueries({
          queryKey: ['finance', orgId, branchId, 'cash-sessions'],
        });
      }

      toast.success(
        invoice.status === 'PAID'
          ? `Faktur ${invoice.invoice_number} berhasil diterbitkan & dilunasi.`
          : `Faktur ${invoice.invoice_number} berhasil diterbitkan.`,
      );
      setCreatedInvoice(invoice);
      await onSuccess?.(invoice);
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal menerbitkan faktur tagihan.'));
    },
  });

  const handleAddPickedLine = (picked: PickedBillingLine) => {
    setLines((prev) => {
      // Ganti baris placeholder kosong tunggal bila staf langsung memilih dari katalog
      if (
        prev.length === 1 &&
        prev[0]!.description.trim() === '' &&
        (prev[0]!.unit_price.trim() === '' || Number(prev[0]!.unit_price) === 0)
      ) {
        return [
          createDraftLine({
            description: picked.description,
            quantity: picked.quantity,
            unit_price: picked.unit_price,
            discount_amount: '0',
            source_tag: picked.source_tag,
          }),
        ];
      }
      return [
        ...prev,
        createDraftLine({
          description: picked.description,
          quantity: picked.quantity,
          unit_price: picked.unit_price,
          discount_amount: '0',
          source_tag: picked.source_tag,
        }),
      ];
    });
  };

  const handleAddCustomLine = () => {
    setLines((prev) => [...prev, createDraftLine()]);
  };

  const handleUpdateLine = (
    localId: string,
    field: keyof Omit<QuickBillDraftLine, 'localId' | 'source_tag'>,
    value: string,
  ) => {
    setLines((prev) =>
      prev.map((row) => (row.localId === localId ? { ...row, [field]: value } : row)),
    );
  };

  const handleRemoveLine = (localId: string) => {
    setLines((prev) => (prev.length > 1 ? prev.filter((row) => row.localId !== localId) : prev));
  };

  const handlePrintExistingInvoice = async () => {
    if (!existingInvoice || printingExisting) return;
    setPrintingExisting(true);
    try {
      const res = await apiRequest<InvoiceListItem>(`/invoices/${existingInvoice.id}`, {
        organizationId: orgId,
        branchId,
      });
      printInvoiceDocument(res.data);
    } catch (err) {
      toast.error(describeApiError(err, 'Gagal memuat rincian faktur untuk cetak A4.'));
    } finally {
      setPrintingExisting(false);
    }
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canIssueInvoice || submitMutation.isPending) return;
    setTouchedSubmit(true);
    if (lineMetrics.firstError) return;

    const shouldPayNow = Boolean(canRecordPayment && payNow && lineMetrics.remaining > 0);
    const trimmedRef = paymentReference.trim();

    const body: QuickBillRequestBody = {
      ...(isSourceMode ? { source_type: sourceType, source_id: sourceId } : {}),
      ...(!isSourceMode && manualCustomerId ? { customer_id: manualCustomerId } : {}),
      lines: lines.map((row) => {
        const qtyNum = parseNonNegNumber(row.quantity);
        const priceNum = parseNonNegNumber(row.unit_price);
        const discNum = parseNonNegNumber(row.discount_amount);
        return {
          description: row.description.trim(),
          quantity: formatQtyPayload(qtyNum),
          unit_price: formatMoneyPayload(priceNum),
          ...(discNum > 0 ? { discount_amount: formatMoneyPayload(discNum) } : {}),
        };
      }),
      ...(shouldPayNow
        ? {
            pay_now: true,
            payment_method: paymentMethod,
            ...(trimmedRef ? { payment_reference: trimmedRef } : {}),
          }
        : { pay_now: false }),
    };

    submitSeqRef.current += 1;
    submitMutation.mutate({
      body,
      submitKey: `${Date.now()}-${submitSeqRef.current}`,
    });
  };

  const drawerTitle =
    title ?? (isSourceMode ? 'Buat Faktur Layanan' : 'Buat Faktur Manual');
  const drawerDescription = isSourceMode
    ? 'Tinjau rincian item tagihan otomatis, tambahkan layanan atau produk bila perlu, lalu terbitkan faktur resmi.'
    : 'Buat faktur tagihan langsung untuk pelanggan atau walk-in, lengkap dengan opsi pelunasan seketika.';

  const willSettleNow = Boolean(
    canIssueInvoice && canRecordPayment && payNow && lineMetrics.remaining > 0,
  );

  // Tentukan footer tetap sesuai status drawer
  const drawerFooter = (() => {
    if (createdInvoice) {
      return (
        <>
          <Button type="button" variant="secondary" onClick={onClose}>
            Tutup
          </Button>
          <Button
            type="button"
            variant="primary"
            iconLeft={<Printer className="h-4 w-4" />}
            onClick={() => printInvoiceDocument(createdInvoice)}
          >
            Cetak Faktur A4
          </Button>
        </>
      );
    }

    if (isSourceMode && previewQuery.isLoading) {
      return (
        <Button type="button" variant="secondary" onClick={onClose}>
          Tutup
        </Button>
      );
    }

    if (isSourceMode && previewQuery.isError) {
      return (
        <>
          <Button type="button" variant="secondary" onClick={onClose}>
            Tutup
          </Button>
          <Button
            type="button"
            variant="primary"
            iconLeft={<RefreshCw className="h-4 w-4" />}
            onClick={() => void previewQuery.refetch()}
          >
            Muat Ulang
          </Button>
        </>
      );
    }

    if (existingInvoice) {
      return (
        <>
          <Button type="button" variant="secondary" onClick={onClose}>
            Tutup
          </Button>
          <Button
            type="button"
            variant="primary"
            loading={printingExisting}
            loadingText="Menyiapkan…"
            iconLeft={<Printer className="h-4 w-4" />}
            onClick={() => void handlePrintExistingInvoice()}
          >
            Cetak Faktur A4
          </Button>
        </>
      );
    }

    return (
      <>
        <Button
          type="button"
          variant="secondary"
          disabled={submitMutation.isPending}
          onClick={onClose}
        >
          Batal
        </Button>
        <Button
          type="submit"
          form="quick-bill-form"
          variant="primary"
          className={
            willSettleNow
              ? 'bg-emerald-600 text-white hover:bg-emerald-700 active:bg-emerald-800 disabled:bg-emerald-600/50'
              : undefined
          }
          loading={submitMutation.isPending}
          loadingText={willSettleNow ? 'Menerbitkan & Melunasi…' : 'Menerbitkan Faktur…'}
          disabled={!canIssueInvoice || Boolean(lineMetrics.firstError) || !branchId}
          iconLeft={
            willSettleNow ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <Receipt className="h-4 w-4" />
            )
          }
        >
          {willSettleNow ? 'Terbitkan & Lunasi' : 'Terbitkan Faktur'}
        </Button>
      </>
    );
  })();

  return (
    <Drawer
      open={open}
      onClose={() => {
        if (!submitMutation.isPending) onClose();
      }}
      size="lg"
      title={drawerTitle}
      description={drawerDescription}
      footer={drawerFooter}
    >
      {/* 1. Status Sukses — Siap Cetak A4 */}
      {createdInvoice ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-emerald-600/25 bg-emerald-50/75 p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-semibold text-emerald-950">
                    Faktur Berhasil Diterbitkan
                  </h3>
                  <Badge tone={createdInvoice.status === 'PAID' ? 'forest' : 'ochre'}>
                    {INVOICE_STATUS_LABELS[createdInvoice.status] ?? createdInvoice.status}
                  </Badge>
                </div>
                <p className="font-mono text-sm font-bold text-emerald-900">
                  {createdInvoice.invoice_number}
                </p>
                <p className="text-xs text-emerald-900/80">
                  Pelanggan:{' '}
                  <strong>{createdInvoice.customer_name ?? 'Pelanggan Walk-In'}</strong> ·{' '}
                  {createdInvoice.lines?.length ?? 0} item tagihan.
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2 rounded-xl border border-emerald-600/20 bg-white p-3.5 text-xs sm:grid-cols-3">
              <div>
                <p className="text-[11px] text-ink-mute">Total Tagihan</p>
                <p className="mt-0.5 font-mono text-sm font-bold text-ink">
                  {formatMoney(createdInvoice.grand_total, createdInvoice.currency_code)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-ink-mute">Sudah Dibayar</p>
                <p className="mt-0.5 font-mono text-sm font-bold text-emerald-700">
                  {formatMoney(createdInvoice.amount_paid, createdInvoice.currency_code)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-ink-mute">Sisa Tagihan</p>
                <p className="mt-0.5 font-mono text-sm font-bold text-ink">
                  {formatMoney(
                    String(
                      Math.max(
                        0,
                        Number(createdInvoice.grand_total) - Number(createdInvoice.amount_paid),
                      ),
                    ),
                    createdInvoice.currency_code,
                  )}
                </p>
              </div>
            </div>
          </div>

          {createdInvoice.lines && createdInvoice.lines.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
                Rincian Item Faktur
              </p>
              <div className="overflow-hidden rounded-xl border border-line bg-white">
                <ul className="divide-y divide-line text-xs">
                  {createdInvoice.lines.map((line) => (
                    <li key={line.id} className="flex items-start justify-between gap-3 p-3">
                      <div className="min-w-0">
                        <p className="font-medium text-ink">{line.description}</p>
                        <p className="font-mono text-[11px] text-ink-mute">
                          {Number(line.quantity)} ×{' '}
                          {formatMoney(line.unit_price, createdInvoice.currency_code)}
                          {Number(line.discount_amount) > 0
                            ? ` · Diskon ${formatMoney(line.discount_amount, createdInvoice.currency_code)}`
                            : ''}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono font-semibold text-ink">
                        {formatMoney(line.line_total, createdInvoice.currency_code)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      ) : isSourceMode && previewQuery.isLoading ? (
        /* 2. Status Memuat Pratinjau Tagihan */
        <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
          <Loader2 className="h-6 w-6 animate-spin text-forest-700" aria-hidden="true" />
          <div className="space-y-1">
            <p className="text-sm font-medium text-ink">Menyiapkan pratinjau penagihan…</p>
            <p className="text-xs text-ink-mute">
              Menghitung tarif layanan, material/obat terpakai, dan potongan DP dari database.
            </p>
          </div>
        </div>
      ) : isSourceMode && previewQuery.isError ? (
        /* 3. Status Galat Pratinjau */
        <div className="rounded-xl border border-danger-500/30 bg-danger-50/70 p-4 text-xs text-danger-800">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger-600" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">Gagal memuat pratinjau penagihan</p>
              <p>{describeApiError(previewQuery.error, 'Data sumber penagihan tidak ditemukan.')}</p>
            </div>
          </div>
        </div>
      ) : existingInvoice ? (
        /* 4. Status Sudah Memiliki Faktur Aktif (Anti Double Billing) */
        <div className="space-y-4">
          {preview && (
            <div className="rounded-xl border border-line bg-paper/55 p-3.5 text-xs">
              <p className="font-semibold text-ink">{preview.source_label}</p>
              <p className="mt-0.5 text-ink-mute">
                Pelanggan: {preview.customer_name ?? 'Pelanggan Walk-In'}
                {preview.pet_name ? ` · Pasien: ${preview.pet_name}` : ''}
              </p>
            </div>
          )}

          <div
            className={cn(
              'rounded-2xl border p-5',
              existingInvoice.status === 'PAID'
                ? 'border-emerald-600/30 bg-emerald-50/75'
                : 'border-amber-500/35 bg-amber-50/80',
            )}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <p
                  className={cn(
                    'text-xs font-semibold uppercase tracking-wide',
                    existingInvoice.status === 'PAID' ? 'text-emerald-800' : 'text-amber-800',
                  )}
                >
                  Faktur Aktif Sudah Terbit
                </p>
                <p className="font-mono text-base font-bold text-ink">
                  {existingInvoice.invoice_number}
                </p>
              </div>
              <Badge tone={existingInvoice.status === 'PAID' ? 'forest' : 'ochre'}>
                {INVOICE_STATUS_LABELS[existingInvoice.status] ?? existingInvoice.status}
              </Badge>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2 rounded-xl border border-line bg-white p-3.5 text-xs sm:grid-cols-3">
              <div>
                <p className="text-[11px] text-ink-mute">Total Tagihan</p>
                <p className="mt-0.5 font-mono text-sm font-bold text-ink">
                  {formatMoney(existingInvoice.grand_total, existingInvoice.currency_code)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-ink-mute">Sudah Dibayar</p>
                <p className="mt-0.5 font-mono text-sm font-bold text-forest-700">
                  {formatMoney(existingInvoice.amount_paid, existingInvoice.currency_code)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-ink-mute">Sisa Tagihan</p>
                <p className="mt-0.5 font-mono text-sm font-bold text-ink">
                  {formatMoney(
                    String(
                      Math.max(
                        0,
                        Number(existingInvoice.grand_total) - Number(existingInvoice.amount_paid),
                      ),
                    ),
                    existingInvoice.currency_code,
                  )}
                </p>
              </div>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-ink-soft">
              Layanan ini sudah tertaut pada faktur aktif di atas sehingga penagihan ganda diblokir
              otomatis. Anda dapat langsung mencetak A4 atau mengelola pelunasan pada menu{' '}
              <strong>Keuangan → Faktur &amp; Tagihan</strong>.
            </p>
          </div>
        </div>
      ) : (
        /* 5. Formulir Penagihan Utama */
        <form id="quick-bill-form" noValidate onSubmit={handleSubmit} className="space-y-5">
          {!canIssueInvoice && (
            <Alert tone="info">
              Akun Anda hanya memiliki izin melihat faktur; penerbitan faktur baru memerlukan izin
              finance.invoice.manage.
            </Alert>
          )}
          {/* Header Konteks Sumber atau Pemilih Pelanggan Manual */}
          {isSourceMode && preview ? (
            <div className="space-y-2.5 rounded-xl border border-forest-700/20 bg-forest-50/45 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-forest-950">{preview.source_label}</p>
                {depositPaid > 0 && (
                  <Badge tone="forest" className="font-mono text-[11px]">
                    DP Terbayar: {formatMoney(String(depositPaid))}
                  </Badge>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-ink-soft">
                <span className="inline-flex items-center gap-1.5">
                  <UserRound className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                  <span>
                    Pelanggan:{' '}
                    <strong className="text-ink">
                      {preview.customer_name ?? 'Pelanggan Walk-In'}
                    </strong>
                  </span>
                </span>
                {preview.pet_name && (
                  <span className="inline-flex items-center gap-1.5">
                    <PawPrint className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                    <span>
                      Pasien: <strong className="text-ink">{preview.pet_name}</strong>
                    </span>
                  </span>
                )}
              </div>
            </div>
          ) : (
            <Field
              label="Pelanggan (Opsional)"
              htmlFor="quick-bill-customer"
              hint="Kosongkan apabila menerbitkan faktur untuk pelanggan walk-in tanpa akun CRM."
            >
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <Combobox
                    id="quick-bill-customer"
                    value={manualCustomerId}
                    onValueChange={setManualCustomerId}
                    placeholder="Pilih pelanggan atau biarkan Walk-In…"
                    emptyText="Pelanggan tidak ditemukan."
                    {...customerCombo.selectProps}
                  />
                </div>
                {manualCustomerId && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label="Hapus pilihan pelanggan"
                    onClick={() => setManualCustomerId('')}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </Field>
          )}

          {/* Toolbar Picker Cepat & Daftar Baris Item */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
                  Rincian Item Tagihan
                </p>
                <Badge tone="neutral">{lines.length} baris</Badge>
              </div>
              <QuickBillItemPickers
                orgId={orgId}
                branchId={branchId}
                disabled={!canIssueInvoice || submitMutation.isPending}
                onPickLine={handleAddPickedLine}
                onAddCustomLine={handleAddCustomLine}
              />
            </div>

            <div className="space-y-2.5">
              {lines.map((line, index) => {
                const metric = lineMetrics.rows[index];
                const tagLabel = line.source_tag
                  ? (SOURCE_TAG_LABELS[line.source_tag] ?? line.source_tag)
                  : null;
                return (
                  <div
                    key={line.localId}
                    className={cn(
                      'space-y-2.5 rounded-xl border p-3.5 transition-colors',
                      touchedSubmit && metric?.rowError
                        ? 'border-danger-500/60 bg-danger-50/25'
                        : 'border-line bg-paper/35',
                    )}
                  >
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor={`${line.localId}-desc`}
                            className="text-[11px] font-medium text-ink-mute"
                          >
                            Deskripsi Item #{index + 1} <span className="text-danger-600">*</span>
                          </label>
                          {tagLabel && (
                            <Badge tone="neutral" className="px-1.5 py-0 text-[10px]">
                              {tagLabel}
                            </Badge>
                          )}
                        </div>
                        <Input
                          id={`${line.localId}-desc`}
                          disabled={!canIssueInvoice}
                          value={line.description}
                          onChange={(e) =>
                            handleUpdateLine(line.localId, 'description', e.target.value)
                          }
                          placeholder="Contoh: Konsultasi Dokter Hewan / Grooming Full…"
                          maxLength={300}
                        />
                      </div>
                      <button
                        type="button"
                        disabled={!canIssueInvoice || lines.length <= 1 || submitMutation.isPending}
                        onClick={() => handleRemoveLine(line.localId)}
                        aria-label={`Hapus baris ${index + 1}`}
                        className="mt-5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-transparent text-ink-mute transition-colors hover:border-danger-200 hover:bg-danger-50 hover:text-danger-600 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-12">
                      <div className="sm:col-span-2">
                        <label
                          htmlFor={`${line.localId}-qty`}
                          className="mb-1 block text-[11px] font-medium text-ink-mute"
                        >
                          Qty
                        </label>
                        <Input
                          id={`${line.localId}-qty`}
                          type="number"
                          min="0.000001"
                          step="any"
                          disabled={!canIssueInvoice}
                          value={line.quantity}
                          onChange={(e) =>
                            handleUpdateLine(line.localId, 'quantity', e.target.value)
                          }
                          className="font-mono text-xs"
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <label
                          htmlFor={`${line.localId}-price`}
                          className="mb-1 block text-[11px] font-medium text-ink-mute"
                        >
                          Harga Satuan (Rp)
                        </label>
                        <Input
                          id={`${line.localId}-price`}
                          type="number"
                          min="0"
                          step="any"
                          disabled={!canIssueInvoice}
                          value={line.unit_price}
                          onChange={(e) =>
                            handleUpdateLine(line.localId, 'unit_price', e.target.value)
                          }
                          className="font-mono text-xs"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label
                          htmlFor={`${line.localId}-disc`}
                          className="mb-1 block text-[11px] font-medium text-ink-mute"
                        >
                          Diskon Baris (Rp)
                        </label>
                        <Input
                          id={`${line.localId}-disc`}
                          type="number"
                          min="0"
                          step="any"
                          disabled={!canIssueInvoice}
                          value={line.discount_amount}
                          onChange={(e) =>
                            handleUpdateLine(line.localId, 'discount_amount', e.target.value)
                          }
                          className="font-mono text-xs"
                        />
                      </div>
                      <div className="flex flex-col justify-end sm:col-span-3 sm:text-right">
                        <span className="text-[11px] text-ink-mute">Subtotal Baris</span>
                        <span className="mt-1 font-mono text-xs font-semibold text-ink">
                          {formatMoney(String(metric?.lineTotal ?? 0))}
                        </span>
                      </div>
                    </div>

                    {touchedSubmit && metric?.rowError && (
                      <p role="alert" className="text-[11px] text-danger-600">
                        {metric.rowError}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Ringkasan Keuangan Langsung */}
          <div className="space-y-1.5 rounded-xl border border-line bg-paper/50 p-4 text-xs">
            <div className="flex items-center justify-between text-ink-soft">
              <span>Subtotal</span>
              <span className="font-mono font-medium text-ink">
                {formatMoney(String(lineMetrics.subtotal))}
              </span>
            </div>
            <div className="flex items-center justify-between text-ink-soft">
              <span>Total Diskon</span>
              <span
                className={cn(
                  'font-mono font-medium',
                  lineMetrics.totalDiscount > 0 ? 'text-forest-700' : 'text-ink-mute',
                )}
              >
                {lineMetrics.totalDiscount > 0
                  ? `-${formatMoney(String(lineMetrics.totalDiscount))}`
                  : formatMoney('0')}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-line pt-2 text-sm font-bold text-ink">
              <span>Total Tagihan</span>
              <span className="font-mono text-forest-900">
                {formatMoney(String(lineMetrics.grandTotal))}
              </span>
            </div>
            {depositPaid > 0 && (
              <div className="flex items-center justify-between text-emerald-700">
                <span>Potongan DP Terbayar</span>
                <span className="font-mono font-semibold">
                  -{formatMoney(String(lineMetrics.depositApplied))}
                </span>
              </div>
            )}
            <div className="mt-2 flex items-center justify-between rounded-lg border border-emerald-600/25 bg-emerald-50/80 px-3 py-2.5">
              <span className="text-xs font-semibold text-emerald-950">Sisa Tagihan</span>
              <span className="font-mono text-base font-bold text-emerald-800">
                {formatMoney(String(lineMetrics.remaining))}
              </span>
            </div>
            {depositPaid > 0 && lineMetrics.grandTotal > 0 && lineMetrics.remaining === 0 && (
              <p className="pt-1 text-[11px] text-emerald-800">
                DP yang telah dibayarkan mencukupi seluruh tagihan — faktur akan otomatis berstatus{' '}
                <strong>Lunas</strong> saat diterbitkan.
              </p>
            )}
          </div>

          {touchedSubmit && lineMetrics.firstError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg border border-danger-500/30 bg-danger-50 px-3 py-2 text-xs text-danger-700"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{lineMetrics.firstError}</span>
            </div>
          )}

          {/* Kartu Opsi Pelunasan Seketika */}
          {canIssueInvoice && canRecordPayment && lineMetrics.remaining > 0 && (
            <div className="space-y-4 rounded-xl border border-emerald-600/25 bg-emerald-50/35 p-4">
              <CheckboxField
                name="quick-bill-pay-now"
                checked={payNow}
                onChange={(e) => setPayNow(e.target.checked)}
                label="Terima Pelunasan Sekarang"
                description={`Catat pembayaran lunas sebesar ${formatMoney(String(lineMetrics.remaining))} bersamaan dengan penerbitan faktur.`}
              />

              {payNow && (
                <div className="space-y-3.5 border-t border-emerald-600/15 pt-3.5">
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-ink">
                      Metode Pembayaran <span className="text-danger-600">*</span>
                    </p>
                    <div
                      role="radiogroup"
                      aria-label="Metode Pembayaran Pelunasan"
                      className="grid grid-cols-1 gap-2 sm:grid-cols-2"
                    >
                      {PAYMENT_METHOD_OPTIONS.map((opt) => {
                        const Icon = opt.icon;
                        const selected = paymentMethod === opt.method;
                        return (
                          <button
                            key={opt.method}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => setPaymentMethod(opt.method)}
                            className={cn(
                              'flex items-start justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors',
                              selected
                                ? 'border-emerald-700 bg-emerald-50/90 ring-1 ring-emerald-700/20'
                                : 'border-line bg-white hover:bg-paper/45',
                            )}
                          >
                            <div className="flex min-w-0 items-start gap-2">
                              <Icon
                                className={cn(
                                  'mt-0.5 h-4 w-4 shrink-0',
                                  selected ? 'text-emerald-700' : 'text-ink-mute',
                                )}
                                aria-hidden="true"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold leading-snug text-ink">
                                  {opt.label}
                                </p>
                                <p className="mt-0.5 text-[11px] leading-tight text-ink-mute">
                                  {opt.description}
                                </p>
                              </div>
                            </div>
                            <span
                              className={cn(
                                'mt-0.5 h-3.5 w-3.5 shrink-0 rounded-full border-2',
                                selected
                                  ? 'border-emerald-700 bg-emerald-700 shadow-[inset_0_0_0_2px_#fff]'
                                  : 'border-line-strong bg-white',
                              )}
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {paymentMethod === 'CASH' && (
                    <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-50/85 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
                      <Info
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700"
                        aria-hidden="true"
                      />
                      <span>
                        Pembayaran <strong>Tunai</strong> memerlukan{' '}
                        <strong>Sesi Kas terbuka (OPEN)</strong> pada cabang ini di menu{' '}
                        <strong>Kasir (POS)</strong> agar kas masuk tercatat otomatis.
                      </span>
                    </div>
                  )}

                  <Field
                    label="No. Referensi / Catatan Pembayaran (Opsional)"
                    htmlFor="quick-bill-payment-ref"
                    hint="Contoh: Nomor approval EDC, ID mutasi QRIS, atau nama pengirim transfer bank."
                  >
                    <Input
                      id="quick-bill-payment-ref"
                      maxLength={160}
                      placeholder="Opsional — mis. EDC-004821 / Transfer BCA a.n. Budi"
                      value={paymentReference}
                      onChange={(e) => setPaymentReference(e.target.value)}
                    />
                  </Field>
                </div>
              )}
            </div>
          )}
        </form>
      )}
    </Drawer>
  );
}
