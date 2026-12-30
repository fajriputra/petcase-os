'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Save } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { TaxRateRow } from '@/components/catalogs/catalogs.types';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { Drawer } from '@/components/ui/drawer';
import { Field, Input } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatIdr } from '@/lib/format';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import { EFAKTUR_PPN_RATE_PRESETS } from './accounting.constants';
import { efakturFormSchema } from './accounting.schemas';
import type { EfakturItem, EligibleEfakturInvoiceItem } from './accounting.types';
import {
  computePpnString,
  getCurrentMonthPeriod,
  normalizeMoneyInputString,
  stripDecimalTrailingZeros,
} from './accounting.utils';

interface EfakturFormDrawerProps {
  open: boolean;
  orgId: string;
  branchId: string | undefined;
  efaktur: EfakturItem | null;
  onClose: () => void;
}

interface DynamicPpnRateOption {
  id: string;
  label: string;
  rate: number | null;
}

function detectPpnPreset(
  dppStr: string,
  ppnStr: string,
  options: ReadonlyArray<DynamicPpnRateOption>,
): string {
  const dpp = Number(dppStr);
  const ppn = Number(ppnStr);
  const defaultOption = options.find((o) => o.rate !== null && o.rate > 0) ?? options[0];
  if (!Number.isFinite(dpp) || dpp <= 0 || !Number.isFinite(ppn)) {
    return defaultOption?.id ?? 'custom';
  }
  const ratio = ppn / dpp;
  for (const opt of options) {
    if (opt.rate === null) continue;
    if (opt.rate === 0 && ppn === 0) return opt.id;
    if (opt.rate > 0 && Math.abs(ratio - opt.rate) < 0.002) return opt.id;
  }
  return 'custom';
}

export function EfakturFormDrawer({
  open,
  orgId,
  branchId,
  efaktur,
  onClose,
}: EfakturFormDrawerProps) {
  const qc = useQueryClient();
  const isEdit = Boolean(efaktur);

  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [invoiceId, setInvoiceId] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [buyerName, setBuyerName] = useState('');
  const [buyerNpwp, setBuyerNpwp] = useState('');
  const [taxPeriod, setTaxPeriod] = useState(() => getCurrentMonthPeriod());
  const [dppAmount, setDppAmount] = useState('');
  const [ppnPreset, setPpnPreset] = useState<string>('11');
  const [ppnAmount, setPpnAmount] = useState('0');
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const userTouchedPpnRef = useRef(false);

  const taxRatesQuery = useQuery({
    queryKey: [...tenantQueryKey(orgId, null, 'catalog-tax-rates'), 'efaktur-options'],
    enabled: open,
    staleTime: 60_000,
    retry: false,
    queryFn: async () =>
      extractList<TaxRateRow>(
        (
          await apiRequest<TaxRateRow[]>('/catalogs/tax-rates?page=1&page_size=100', {
            organizationId: orgId,
          })
        ).data,
      ),
  });

  const ppnRateOptions = useMemo<DynamicPpnRateOption[]>(() => {
    const activeRates = (taxRatesQuery.data ?? []).filter((t) => t.is_active);
    if (activeRates.length === 0) {
      return EFAKTUR_PPN_RATE_PRESETS.map((p) => ({ id: p.id, label: p.label, rate: p.rate }));
    }
    const mapped: DynamicPpnRateOption[] = activeRates.map((t) => {
      const pct = Number(t.rate_percent);
      const validPct = Number.isFinite(pct) && pct >= 0 ? pct : 0;
      return {
        id: `tax:${t.id}`,
        label: `${t.name} (${validPct}%)`,
        rate: validPct / 100,
      };
    });
    mapped.push({ id: 'custom', label: 'Kustom', rate: null });
    return mapped;
  }, [taxRatesQuery.data]);

  const defaultPresetId = useMemo(
    () => (ppnRateOptions.find((o) => o.rate !== null && o.rate > 0) ?? ppnRateOptions[0])?.id ?? 'custom',
    [ppnRateOptions],
  );
  const ppnRateOptionsRef = useRef(ppnRateOptions);
  ppnRateOptionsRef.current = ppnRateOptions;
  const defaultPresetIdRef = useRef(defaultPresetId);
  defaultPresetIdRef.current = defaultPresetId;

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setInvoiceSearch('');
    userTouchedPpnRef.current = false;
    if (efaktur) {
      const cleanDpp = stripDecimalTrailingZeros(efaktur.dpp_amount);
      const cleanPpn = stripDecimalTrailingZeros(efaktur.ppn_amount);
      setInvoiceId(efaktur.invoice_id ?? '');
      setSerialNumber(efaktur.faktur_serial_number);
      setBuyerName(efaktur.buyer_name);
      setBuyerNpwp(efaktur.buyer_npwp ?? '');
      setTaxPeriod(efaktur.tax_period);
      setDppAmount(cleanDpp);
      setPpnAmount(cleanPpn);
      setPpnPreset(detectPpnPreset(cleanDpp, cleanPpn, ppnRateOptionsRef.current));
    } else {
      setInvoiceId('');
      setSerialNumber('');
      setBuyerName('');
      setBuyerNpwp('');
      setTaxPeriod(getCurrentMonthPeriod());
      setDppAmount('');
      setPpnPreset(defaultPresetIdRef.current);
      setPpnAmount('0');
    }
  }, [open, efaktur]);

  useEffect(() => {
    if (!open || userTouchedPpnRef.current) return;
    if (efaktur) {
      const cleanDpp = stripDecimalTrailingZeros(efaktur.dpp_amount);
      const cleanPpn = stripDecimalTrailingZeros(efaktur.ppn_amount);
      setPpnPreset(detectPpnPreset(cleanDpp, cleanPpn, ppnRateOptions));
    } else if (!ppnRateOptions.some((o) => o.id === ppnPreset)) {
      setPpnPreset(defaultPresetId);
      const opt = ppnRateOptions.find((o) => o.id === defaultPresetId);
      if (opt && opt.rate !== null && dppAmount) {
        setPpnAmount(computePpnString(dppAmount, opt.rate));
      }
    }
  }, [open, efaktur, ppnRateOptions, defaultPresetId, ppnPreset, dppAmount]);

  const eligibleInvoicesQuery = useQuery({
    queryKey: [
      'accounting',
      orgId,
      'efaktur',
      'eligible-invoices',
      invoiceSearch,
      efaktur?.invoice_id ?? '',
    ],
    enabled: open,
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (invoiceSearch.trim()) qs.set('q', invoiceSearch.trim());
      if (efaktur?.invoice_id) qs.set('include_invoice_id', efaktur.invoice_id);
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      const res = await apiRequest<unknown>(`/accounting/efaktur/eligible-invoices${suffix}`, {
        organizationId: orgId,
      });
      return extractList<EligibleEfakturInvoiceItem>(res.data);
    },
  });

  const eligibleInvoices = eligibleInvoicesQuery.data ?? [];
  const invoiceOptions = useMemo(
    () => [
      { value: '', label: 'Tanpa tautan faktur (input manual)' },
      ...eligibleInvoices.map((inv) => ({
        value: inv.id,
        label: `${inv.invoice_number} — ${inv.customer_name} (${formatIdr(inv.grand_total)})`,
      })),
    ],
    [eligibleInvoices],
  );

  function handleInvoiceSelect(nextInvoiceId: string) {
    setInvoiceId(nextInvoiceId);
    if (!nextInvoiceId) return;
    const found = eligibleInvoices.find((inv) => inv.id === nextInvoiceId);
    if (!found) return;
    const nextDpp = stripDecimalTrailingZeros(found.computed_dpp);
    const nextPpn = stripDecimalTrailingZeros(found.computed_ppn);
    setBuyerName(found.customer_name);
    setTaxPeriod(found.tax_period);
    setDppAmount(nextDpp);
    setPpnAmount(nextPpn);
    setPpnPreset(detectPpnPreset(nextDpp, nextPpn, ppnRateOptions));
    userTouchedPpnRef.current = true;
    setErrors({});
  }

  function handleDppChange(raw: string) {
    const clean = normalizeMoneyInputString(raw);
    setDppAmount(clean);
    if (errors.dpp_amount) setErrors((prev) => ({ ...prev, dpp_amount: undefined }));
    const presetObj = ppnRateOptions.find((p) => p.id === ppnPreset);
    if (presetObj && presetObj.rate !== null) {
      setPpnAmount(computePpnString(clean, presetObj.rate));
    }
  }

  function handlePresetSelect(nextPreset: string) {
    userTouchedPpnRef.current = true;
    setPpnPreset(nextPreset);
    const presetObj = ppnRateOptions.find((p) => p.id === nextPreset);
    if (presetObj && presetObj.rate !== null) {
      setPpnAmount(computePpnString(dppAmount, presetObj.rate));
      if (errors.ppn_amount) setErrors((prev) => ({ ...prev, ppn_amount: undefined }));
    }
  }

  function handlePpnManualChange(raw: string) {
    userTouchedPpnRef.current = true;
    const clean = normalizeMoneyInputString(raw);
    setPpnAmount(clean);
    setPpnPreset('custom');
    if (errors.ppn_amount) setErrors((prev) => ({ ...prev, ppn_amount: undefined }));
  }

  const dppNum = Number(dppAmount) || 0;
  const ppnNum = Number(ppnAmount) || 0;
  const totalWithPpn = dppNum + ppnNum;

  const createMutation = useMutation({
    mutationFn: (payload: {
      invoice_id?: string;
      faktur_serial_number?: string;
      buyer_name: string;
      buyer_npwp?: string;
      tax_period: string;
      dpp_amount: string;
      ppn_amount: string;
    }) =>
      apiRequest<EfakturItem>('/accounting/efaktur', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: payload,
      }),
    onSuccess: (res) => {
      toast.success(`e-Faktur ${res.data.faktur_serial_number} berhasil dicatat.`);
      void qc.invalidateQueries({ queryKey: ['accounting', orgId, 'efaktur'] });
      onClose();
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mencatat e-Faktur Pajak.')),
  });

  const updateMutation = useMutation({
    mutationFn: (payload: {
      id: string;
      invoice_id: string | null;
      faktur_serial_number?: string;
      buyer_name: string;
      buyer_npwp: string | null;
      tax_period: string;
      dpp_amount: string;
      ppn_amount: string;
    }) =>
      apiRequest<EfakturItem>(`/accounting/efaktur/${payload.id}`, {
        method: 'PATCH',
        organizationId: orgId,
        body: {
          invoice_id: payload.invoice_id,
          faktur_serial_number: payload.faktur_serial_number,
          buyer_name: payload.buyer_name,
          buyer_npwp: payload.buyer_npwp,
          tax_period: payload.tax_period,
          dpp_amount: payload.dpp_amount,
          ppn_amount: payload.ppn_amount,
        },
      }),
    onSuccess: (res) => {
      toast.success(`e-Faktur ${res.data.faktur_serial_number} berhasil diperbarui.`);
      void qc.invalidateQueries({ queryKey: ['accounting', orgId, 'efaktur'] });
      onClose();
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal memperbarui e-Faktur Pajak.')),
  });

  const isPending = createMutation.isPending || updateMutation.isPending;

  function handleSubmit() {
    const parsed = efakturFormSchema.safeParse({
      invoice_id: invoiceId || undefined,
      faktur_serial_number: serialNumber,
      buyer_name: buyerName,
      buyer_npwp: buyerNpwp,
      tax_period: taxPeriod,
      dpp_amount: dppAmount,
      ppn_amount: ppnAmount || '0',
    });

    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setErrors({
        faktur_serial_number: flat.faktur_serial_number?.[0],
        buyer_name: flat.buyer_name?.[0],
        buyer_npwp: flat.buyer_npwp?.[0],
        tax_period: flat.tax_period?.[0],
        dpp_amount: flat.dpp_amount?.[0],
        ppn_amount: flat.ppn_amount?.[0],
      });
      return;
    }

    setErrors({});
    const cleanNpwp = parsed.data.buyer_npwp
      ? parsed.data.buyer_npwp.replace(/[.\-\s]/g, '')
      : '';

    if (isEdit && efaktur) {
      updateMutation.mutate({
        id: efaktur.id,
        invoice_id: invoiceId || null,
        faktur_serial_number: parsed.data.faktur_serial_number || undefined,
        buyer_name: parsed.data.buyer_name,
        buyer_npwp: cleanNpwp || null,
        tax_period: parsed.data.tax_period,
        dpp_amount: parsed.data.dpp_amount,
        ppn_amount: parsed.data.ppn_amount,
      });
      return;
    }

    createMutation.mutate({
      invoice_id: invoiceId || undefined,
      faktur_serial_number: parsed.data.faktur_serial_number || undefined,
      buyer_name: parsed.data.buyer_name,
      buyer_npwp: cleanNpwp || undefined,
      tax_period: parsed.data.tax_period,
      dpp_amount: parsed.data.dpp_amount,
      ppn_amount: parsed.data.ppn_amount,
    });
  }

  return (
    <Drawer
      open={open}
      onClose={() => !isPending && onClose()}
      size="md"
      title={isEdit ? 'Ubah Data e-Faktur Pajak DJP' : 'Buat e-Faktur Pajak DJP'}
      description={
        isEdit
          ? 'Perbarui data e-Faktur yang masih berstatus Siap Ekspor.'
          : 'Tautkan faktur penjualan untuk mengisi otomatis atau catat manual faktur pajak PPN.'
      }
      footer={
        <>
          <Button type="button" variant="secondary" disabled={isPending} onClick={onClose}>
            Batal
          </Button>
          <Button
            type="button"
            loading={isPending}
            disabled={!buyerName.trim() || !dppAmount.trim() || !taxPeriod.trim()}
            iconLeft={isEdit ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            onClick={handleSubmit}
          >
            {isEdit ? 'Simpan Perubahan' : 'Simpan e-Faktur'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field
          label="Pilih Faktur Penjualan (Opsional)"
          htmlFor="efaktur-invoice"
          hint="Memilih faktur otomatis mengisi Nama Pembeli, Masa Pajak, DPP, dan PPN."
        >
          <Combobox
            id="efaktur-invoice"
            value={invoiceId}
            options={invoiceOptions}
            loading={eligibleInvoicesQuery.isLoading}
            onSearchChange={setInvoiceSearch}
            placeholder="Pilih faktur penjualan atau biarkan manual…"
            searchPlaceholder="Cari nomor faktur atau nama pelanggan…"
            emptyText="Tidak ada faktur tersedia untuk e-Faktur."
            onValueChange={handleInvoiceSelect}
          />
        </Field>

        <Field
          label="No. Seri Faktur Pajak / NSFP (Opsional)"
          htmlFor="efaktur-nsfp"
          error={errors.faktur_serial_number}
          hint="Format DJP: 010.000-YY.XXXXXXXX atau 16 digit angka."
        >
          <Input
            id="efaktur-nsfp"
            value={serialNumber}
            invalid={Boolean(errors.faktur_serial_number)}
            onChange={(e) => {
              setSerialNumber(e.target.value);
              if (errors.faktur_serial_number) {
                setErrors((prev) => ({ ...prev, faktur_serial_number: undefined }));
              }
            }}
            placeholder="Kosongkan untuk generate otomatis"
            className="font-mono"
          />
        </Field>

        <Field label="Nama Pembeli / WP" htmlFor="efaktur-buyer" required error={errors.buyer_name}>
          <Input
            id="efaktur-buyer"
            value={buyerName}
            invalid={Boolean(errors.buyer_name)}
            onChange={(e) => {
              setBuyerName(e.target.value);
              if (errors.buyer_name) setErrors((prev) => ({ ...prev, buyer_name: undefined }));
            }}
            placeholder="Mis. PT Satwa Nusantara Sejahtera"
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="NPWP / NIK Pembeli (Opsional)"
            htmlFor="efaktur-npwp"
            error={errors.buyer_npwp}
            hint="15 digit NPWP lama atau 16 digit NPWP/NIK baru."
          >
            <Input
              id="efaktur-npwp"
              value={buyerNpwp}
              invalid={Boolean(errors.buyer_npwp)}
              onChange={(e) => {
                setBuyerNpwp(e.target.value);
                if (errors.buyer_npwp) setErrors((prev) => ({ ...prev, buyer_npwp: undefined }));
              }}
              placeholder="Mis. 01.234.567.8-012.000"
              className="font-mono"
            />
          </Field>

          <Field
            label="Masa Pajak (YYYY-MM)"
            htmlFor="efaktur-period"
            required
            error={errors.tax_period}
          >
            <Input
              id="efaktur-period"
              type="month"
              value={taxPeriod}
              invalid={Boolean(errors.tax_period)}
              onChange={(e) => {
                setTaxPeriod(e.target.value);
                if (errors.tax_period) setErrors((prev) => ({ ...prev, tax_period: undefined }));
              }}
            />
          </Field>
        </div>

        <Field label="DPP — Dasar Pengenaan Pajak (Rp)" htmlFor="efaktur-dpp" required error={errors.dpp_amount}>
          <Input
            id="efaktur-dpp"
            inputMode="decimal"
            value={dppAmount}
            invalid={Boolean(errors.dpp_amount)}
            onChange={(e) => handleDppChange(e.target.value)}
            placeholder="Mis. 1000000"
            className="font-mono"
          />
        </Field>

        <div>
          <p className="mb-1.5 text-[13px] font-medium text-ink">Tarif PPN Cepat</p>
          <div className="flex flex-wrap gap-2">
            {ppnRateOptions.map((preset) => {
              const active = ppnPreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handlePresetSelect(preset.id)}
                  className={`rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-forest-700 text-white shadow-xs'
                      : 'border border-line-strong bg-white text-ink-soft hover:bg-paper-deep hover:text-ink'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <Field
          label="PPN — Pajak Pertambahan Nilai (Rp)"
          htmlFor="efaktur-ppn"
          required
          error={errors.ppn_amount}
          hint={
            ppnPreset === 'custom'
              ? 'Mode kustom aktif — pastikan PPN tidak melebihi DPP.'
              : 'Dihitung otomatis dari DPP × tarif yang dipilih; ubah langsung untuk mode Kustom.'
          }
        >
          <Input
            id="efaktur-ppn"
            inputMode="decimal"
            value={ppnAmount}
            invalid={Boolean(errors.ppn_amount)}
            onChange={(e) => handlePpnManualChange(e.target.value)}
            placeholder="0"
            className="font-mono"
          />
        </Field>

        <div className="rounded-xl border border-forest-700/20 bg-forest-50/60 p-3.5 text-xs space-y-1.5">
          <div className="flex items-center justify-between text-ink-soft">
            <span>Dasar Pengenaan Pajak (DPP)</span>
            <span className="font-mono font-medium text-ink">{formatIdr(dppNum)}</span>
          </div>
          <div className="flex items-center justify-between text-ink-soft">
            <span>PPN Terutang</span>
            <span className="font-mono font-medium text-ink">{formatIdr(ppnNum)}</span>
          </div>
          <div className="flex items-center justify-between border-t border-forest-700/15 pt-1.5 text-sm font-semibold text-forest-900">
            <span>Total Nilai Faktur (DPP + PPN)</span>
            <span className="font-mono">{formatIdr(totalWithPpn)}</span>
          </div>
        </div>
      </div>
    </Drawer>
  );
}
