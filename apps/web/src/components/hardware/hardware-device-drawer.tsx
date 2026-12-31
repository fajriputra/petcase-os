'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Info, Network } from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import {
  CheckboxField,
  CodeInput,
  DecimalUnitInput,
  Field,
  Input,
  Select,
} from '@/components/ui/field';
import { ApiClientError, apiRequest, describeApiError } from '@/lib/api-client';
import { toast } from '@/stores/toast.store';
import {
  buildDefaultConfigForCategory,
  HARDWARE_CATEGORY_META,
  HARDWARE_CONNECTION_MODE_META,
  HARDWARE_DEVICE_CATEGORIES,
  LABEL_PROTOCOL_OPTIONS,
  SCALE_BAUD_RATE_OPTIONS,
  THERMAL_PAPER_WIDTH_OPTIONS,
} from './hardware.constants';
import type {
  BranchHardwareDevice,
  CreateHardwareDevicePayload,
  HardwareConnectionMode,
  HardwareDeviceCategory,
  HardwareDeviceConfig,
  UpdateHardwareDevicePayload,
} from './hardware.types';

interface HardwareDeviceDrawerProps {
  open: boolean;
  orgId: string;
  branchId: string;
  editingDevice: BranchHardwareDevice | null;
  defaultCategory?: HardwareDeviceCategory;
  allowedCategories?: readonly HardwareDeviceCategory[];
  onClose: () => void;
  onSaved?: (device: BranchHardwareDevice) => void;
}

interface DeviceFormState {
  code: string;
  name: string;
  category: HardwareDeviceCategory;
  connection_mode: HardwareConnectionMode;
  station_label: string;
  vendor_model: string;
  is_default_for_category: boolean;
  is_active: boolean;
  paper_width_mm: string;
  cash_drawer_kick: boolean;
  auto_print_pos: boolean;
  label_protocol: string;
  label_width_mm: string;
  label_height_mm: string;
  baud_rate: string;
  unit: string;
  lan_host: string;
  lan_port: string;
  hl7_port: string;
  hl7_sender_id: string;
  dicom_ae_title: string;
  dicom_port: string;
  orthanc_url: string;
  barcode_suffix_enter: boolean;
}

function createInitialFormState(
  editingDevice: BranchHardwareDevice | null,
  defaultCategory: HardwareDeviceCategory = 'THERMAL_PRINTER',
): DeviceFormState {
  if (editingDevice) {
    const cfg = editingDevice.config ?? {};
    return {
      code: editingDevice.code,
      name: editingDevice.name,
      category: editingDevice.category,
      connection_mode: editingDevice.connection_mode,
      station_label: editingDevice.station_label ?? '',
      vendor_model: editingDevice.vendor_model ?? '',
      is_default_for_category: editingDevice.is_default_for_category,
      is_active: editingDevice.is_active,
      paper_width_mm: String(cfg.paper_width_mm ?? 80),
      cash_drawer_kick: Boolean(cfg.cash_drawer_kick),
      auto_print_pos: Boolean(cfg.auto_print_pos),
      label_protocol: cfg.label_protocol ?? 'ZPL',
      label_width_mm: String(cfg.label_width_mm ?? 50),
      label_height_mm: String(cfg.label_height_mm ?? 30),
      baud_rate: String(cfg.baud_rate ?? 9600),
      unit: cfg.unit ?? 'kg',
      lan_host: cfg.lan_host ?? '',
      lan_port: String(cfg.lan_port ?? 9100),
      hl7_port: String(cfg.hl7_port ?? 2575),
      hl7_sender_id: cfg.hl7_sender_id ?? '',
      dicom_ae_title: cfg.dicom_ae_title ?? 'PAWSNORA_RAD',
      dicom_port: String(cfg.dicom_port ?? 4242),
      orthanc_url: cfg.orthanc_url ?? '',
      barcode_suffix_enter: cfg.barcode_suffix_enter !== false,
    };
  }

  const defaults = buildDefaultConfigForCategory(defaultCategory);
  return {
    code: '',
    name: '',
    category: defaultCategory,
    connection_mode: HARDWARE_CATEGORY_META[defaultCategory].defaultMode,
    station_label: '',
    vendor_model: '',
    is_default_for_category: false,
    is_active: true,
    paper_width_mm: String(defaults.paper_width_mm ?? 80),
    cash_drawer_kick: Boolean(defaults.cash_drawer_kick ?? true),
    auto_print_pos: Boolean(defaults.auto_print_pos ?? true),
    label_protocol: defaults.label_protocol ?? 'ZPL',
    label_width_mm: String(defaults.label_width_mm ?? 50),
    label_height_mm: String(defaults.label_height_mm ?? 30),
    baud_rate: String(defaults.baud_rate ?? 9600),
    unit: defaults.unit ?? 'kg',
    lan_host: '',
    lan_port: String(defaults.lan_port ?? 9100),
    hl7_port: String(defaults.hl7_port ?? 2575),
    hl7_sender_id: defaults.hl7_sender_id ?? '',
    dicom_ae_title: defaults.dicom_ae_title ?? 'PAWSNORA_RAD',
    dicom_port: String(defaults.dicom_port ?? 4242),
    orthanc_url: '',
    barcode_suffix_enter: defaults.barcode_suffix_enter !== false,
  };
}

function parsePositiveInt(raw: string, fallback: number): number {
  const num = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(num) && num > 0 ? num : fallback;
}

function buildConfigPayload(state: DeviceFormState): HardwareDeviceConfig {
  const cfg: HardwareDeviceConfig = {};

  switch (state.category) {
    case 'THERMAL_PRINTER':
      cfg.paper_width_mm = state.paper_width_mm === '58' ? 58 : 80;
      cfg.cash_drawer_kick = state.cash_drawer_kick;
      cfg.auto_print_pos = state.auto_print_pos;
      if (state.connection_mode === 'LOCAL_BRIDGE_LAN') {
        if (state.lan_host.trim()) cfg.lan_host = state.lan_host.trim();
        cfg.lan_port = parsePositiveInt(state.lan_port, 9100);
      }
      break;

    case 'LABEL_PRINTER':
      cfg.label_protocol = state.label_protocol || 'ZPL';
      cfg.label_width_mm = parsePositiveInt(state.label_width_mm, 50);
      cfg.label_height_mm = parsePositiveInt(state.label_height_mm, 30);
      if (state.connection_mode === 'LOCAL_BRIDGE_LAN') {
        if (state.lan_host.trim()) cfg.lan_host = state.lan_host.trim();
        cfg.lan_port = parsePositiveInt(state.lan_port, 9100);
      }
      break;

    case 'PET_SCALE':
      cfg.baud_rate = parsePositiveInt(state.baud_rate, 9600);
      cfg.unit = 'kg';
      if (state.connection_mode === 'LOCAL_BRIDGE_LAN' && state.lan_host.trim()) {
        cfg.lan_host = state.lan_host.trim();
        if (state.lan_port.trim()) {
          cfg.lan_port = parsePositiveInt(state.lan_port, 9100);
        }
      }
      break;

    case 'LAB_ANALYZER_HL7':
      cfg.hl7_port = parsePositiveInt(state.hl7_port, 2575);
      if (state.hl7_sender_id.trim()) cfg.hl7_sender_id = state.hl7_sender_id.trim();
      if (state.lan_host.trim()) cfg.lan_host = state.lan_host.trim();
      break;

    case 'RADIOLOGY_DICOM':
      cfg.dicom_ae_title = state.dicom_ae_title.trim() || 'PAWSNORA_RAD';
      cfg.dicom_port = parsePositiveInt(state.dicom_port, 4242);
      if (state.orthanc_url.trim()) cfg.orthanc_url = state.orthanc_url.trim();
      break;

    case 'BARCODE_SCANNER':
      cfg.barcode_suffix_enter = state.barcode_suffix_enter;
      break;

    case 'ICU_MONITOR':
      if (state.connection_mode === 'WEB_SERIAL') {
        cfg.baud_rate = parsePositiveInt(state.baud_rate, 9600);
      } else {
        cfg.hl7_port = parsePositiveInt(state.hl7_port, 2575);
        if (state.hl7_sender_id.trim()) cfg.hl7_sender_id = state.hl7_sender_id.trim();
        if (state.lan_host.trim()) cfg.lan_host = state.lan_host.trim();
      }
      break;
  }

  return cfg;
}

export function HardwareDeviceDrawer({
  open,
  orgId,
  branchId,
  editingDevice,
  defaultCategory,
  allowedCategories,
  onClose,
  onSaved,
}: HardwareDeviceDrawerProps) {
  const queryClient = useQueryClient();
  const isEditing = Boolean(editingDevice);

  const allowedSet = useMemo(
    () =>
      new Set<HardwareDeviceCategory>(
        allowedCategories && allowedCategories.length > 0
          ? allowedCategories
          : HARDWARE_DEVICE_CATEGORIES,
      ),
    [allowedCategories],
  );

  const safeDefaultCategory: HardwareDeviceCategory =
    defaultCategory && allowedSet.has(defaultCategory)
      ? defaultCategory
      : allowedSet.has('THERMAL_PRINTER')
        ? 'THERMAL_PRINTER'
        : (Array.from(allowedSet)[0] ?? 'THERMAL_PRINTER');

  const [form, setForm] = useState<DeviceFormState>(() =>
    createInitialFormState(editingDevice, safeDefaultCategory),
  );
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});

  useEffect(() => {
    if (!open) return;
    setForm(createInitialFormState(editingDevice, safeDefaultCategory));
    setErrors({});
  }, [open, editingDevice, safeDefaultCategory]);

  const categoryMeta = HARDWARE_CATEGORY_META[form.category];
  const modeMeta = HARDWARE_CONNECTION_MODE_META[form.connection_mode];

  const categoryOptions = useMemo(
    () =>
      HARDWARE_DEVICE_CATEGORIES.map((cat) => {
        const meta = HARDWARE_CATEGORY_META[cat];
        const unlocked = isEditing || allowedSet.has(cat);
        return {
          value: cat,
          label: unlocked
            ? meta.label
            : `${meta.label} (Paket ${meta.requiredPlanLabel ?? 'Lanjutan'})`,
          disabled: !unlocked,
        };
      }),
    [allowedSet, isEditing],
  );

  const compatibleModeOptions = useMemo(
    () =>
      categoryMeta.compatibleModes.map((mode) => ({
        value: mode,
        label: HARDWARE_CONNECTION_MODE_META[mode].label,
      })),
    [categoryMeta],
  );

  function handleCategoryChange(nextCategory: HardwareDeviceCategory) {
    const nextMeta = HARDWARE_CATEGORY_META[nextCategory];
    const nextDefaults = buildDefaultConfigForCategory(nextCategory);
    setForm((prev) => ({
      ...prev,
      category: nextCategory,
      connection_mode: nextMeta.compatibleModes.includes(prev.connection_mode)
        ? prev.connection_mode
        : nextMeta.defaultMode,
      paper_width_mm: String(nextDefaults.paper_width_mm ?? prev.paper_width_mm),
      cash_drawer_kick: nextDefaults.cash_drawer_kick ?? prev.cash_drawer_kick,
      auto_print_pos: nextDefaults.auto_print_pos ?? prev.auto_print_pos,
      label_protocol: nextDefaults.label_protocol ?? prev.label_protocol,
      label_width_mm: String(nextDefaults.label_width_mm ?? prev.label_width_mm),
      label_height_mm: String(nextDefaults.label_height_mm ?? prev.label_height_mm),
      baud_rate: String(nextDefaults.baud_rate ?? prev.baud_rate),
      hl7_port: String(nextDefaults.hl7_port ?? prev.hl7_port),
      dicom_ae_title: nextDefaults.dicom_ae_title ?? prev.dicom_ae_title,
      dicom_port: String(nextDefaults.dicom_port ?? prev.dicom_port),
      barcode_suffix_enter: nextDefaults.barcode_suffix_enter ?? prev.barcode_suffix_enter,
    }));
    setErrors((prev) => ({ ...prev, category: undefined, connection_mode: undefined }));
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      const config = buildConfigPayload(form);

      if (editingDevice) {
        const payload: UpdateHardwareDevicePayload = {
          name: form.name.trim(),
          connection_mode: form.connection_mode,
          station_label: form.station_label.trim(),
          vendor_model: form.vendor_model.trim(),
          config,
          is_default_for_category: form.is_default_for_category,
          is_active: form.is_active,
        };
        const res = await apiRequest<BranchHardwareDevice>(
          `/hardware/devices/${editingDevice.id}`,
          {
            method: 'PATCH',
            organizationId: orgId,
            branchId,
            body: payload,
          },
        );
        return res.data;
      }

      const payload: CreateHardwareDevicePayload = {
        code: form.code.trim() || undefined,
        name: form.name.trim(),
        category: form.category,
        connection_mode: form.connection_mode,
        station_label: form.station_label.trim() || undefined,
        vendor_model: form.vendor_model.trim() || undefined,
        config,
        is_default_for_category: form.is_default_for_category,
        is_active: form.is_active,
      };
      const res = await apiRequest<BranchHardwareDevice>('/hardware/devices', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: payload,
      });
      return res.data;
    },
    onSuccess: (device) => {
      toast.success(
        isEditing
          ? `Perangkat "${device.name}" berhasil diperbarui.`
          : `Perangkat "${device.name}" berhasil ditambahkan ke cabang.`,
      );
      void queryClient.invalidateQueries({ queryKey: ['hardware-devices', orgId, branchId] });
      onSaved?.(device);
      onClose();
    },
    onError: (err) => {
      if (err instanceof ApiClientError && err.details.length > 0) {
        const fieldErrs: Record<string, string> = {};
        for (const d of err.details) {
          if (d.field && d.message) fieldErrs[d.field] = d.message;
        }
        if (Object.keys(fieldErrs).length > 0) {
          setErrors((prev) => ({ ...prev, ...fieldErrs }));
        }
      }
      toast.error(
        describeApiError(
          err,
          isEditing ? 'Gagal memperbarui perangkat cabang.' : 'Gagal menambahkan perangkat cabang.',
        ),
      );
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (form.name.trim().length < 2) {
      nextErrors.name = 'Nama perangkat minimal 2 karakter.';
    }
    if (!categoryMeta.compatibleModes.includes(form.connection_mode)) {
      nextErrors.connection_mode = 'Mode koneksi tidak kompatibel dengan kategori ini.';
    }
    if (
      (form.category === 'THERMAL_PRINTER' || form.category === 'LABEL_PRINTER') &&
      form.connection_mode === 'LOCAL_BRIDGE_LAN' &&
      !form.lan_host.trim()
    ) {
      nextErrors.lan_host = 'Masukkan alamat IP printer LAN (contoh: 192.168.1.50).';
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    setErrors({});
    saveMutation.mutate();
  }

  return (
    <Drawer
      open={open}
      size="lg"
      title={isEditing ? 'Edit Perangkat Cabang' : 'Tambah Perangkat Cabang'}
      description={
        isEditing
          ? 'Perbarui mode koneksi, lokasi stasiun, dan parameter teknis perangkat ini.'
          : 'Daftarkan perangkat kasir, farmasi, poli periksa, laboratorium, atau radiologi untuk cabang aktif.'
      }
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saveMutation.isPending}>
            Batal
          </Button>
          <Button
            type="submit"
            form="hardware-device-form"
            loading={saveMutation.isPending}
            loadingText="Menyimpan…"
          >
            {isEditing ? 'Simpan Perubahan' : 'Simpan Perangkat'}
          </Button>
        </>
      }
    >
      <form id="hardware-device-form" noValidate onSubmit={handleSubmit} className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Kategori Perangkat"
            htmlFor="hw-category"
            required
            error={errors.category}
            hint={
              isEditing
                ? 'Kategori perangkat terkunci setelah didaftarkan.'
                : categoryMeta.description
            }
          >
            <Select
              id="hw-category"
              disabled={isEditing}
              value={form.category}
              options={categoryOptions}
              onChange={(e) => handleCategoryChange(e.target.value as HardwareDeviceCategory)}
            />
          </Field>

          <Field
            label="Mode Koneksi"
            htmlFor="hw-mode"
            required
            error={errors.connection_mode}
            hint={modeMeta.description}
          >
            <Select
              id="hw-mode"
              value={form.connection_mode}
              options={compatibleModeOptions}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  connection_mode: e.target.value as HardwareConnectionMode,
                }))
              }
            />
          </Field>
        </div>

        {modeMeta.needsBridge && (
          <Alert tone="info">
            <div className="flex flex-wrap items-center gap-2">
              <Network className="h-3.5 w-3.5 shrink-0" />
              <span className="font-medium">Membutuhkan Pawsnora Local Device Bridge (LAN).</span>
              <span>
                Pastikan token Bridge cabang sudah terpasang di PC kasir atau server lokal klinik.
              </span>
            </div>
          </Alert>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nama Perangkat" htmlFor="hw-name" required error={errors.name}>
            <Input
              id="hw-name"
              placeholder={categoryMeta.namePlaceholder}
              invalid={Boolean(errors.name)}
              maxLength={120}
              value={form.name}
              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
            />
          </Field>

          <Field
            label="Kode Perangkat"
            htmlFor="hw-code"
            error={errors.code}
            hint={
              isEditing
                ? 'Kode unik perangkat pada cabang ini.'
                : 'Opsional — kosongkan agar sistem membuat kode otomatis (mis. PRT-KAS-001).'
            }
          >
            <CodeInput
              id="hw-code"
              mode="upper"
              disabled={isEditing}
              maxLength={28}
              placeholder="Otomatis bila kosong"
              invalid={Boolean(errors.code)}
              value={form.code}
              onValueChange={(val) => setForm((prev) => ({ ...prev, code: val }))}
            />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Lokasi / Stasiun" htmlFor="hw-station" error={errors.station_label}>
            <Input
              id="hw-station"
              placeholder={categoryMeta.stationPlaceholder}
              maxLength={100}
              value={form.station_label}
              onChange={(e) => setForm((prev) => ({ ...prev, station_label: e.target.value }))}
            />
          </Field>

          <Field label="Merk & Model" htmlFor="hw-vendor" error={errors.vendor_model}>
            <Input
              id="hw-vendor"
              placeholder={categoryMeta.vendorPlaceholder}
              maxLength={120}
              value={form.vendor_model}
              onChange={(e) => setForm((prev) => ({ ...prev, vendor_model: e.target.value }))}
            />
          </Field>
        </div>

        {/* Pengaturan Teknis Dinamis per Kategori */}
        <div className="space-y-4 rounded-xl border border-line bg-paper/45 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/70 pb-3">
            <div>
              <h3 className="text-sm font-semibold text-ink">
                Pengaturan Teknis · {categoryMeta.shortLabel}
              </h3>
              <p className="mt-0.5 text-xs text-ink-mute">{categoryMeta.setupTip}</p>
            </div>
            <Badge tone="forest">{modeMeta.shortLabel}</Badge>
          </div>

          {form.category === 'THERMAL_PRINTER' && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Lebar Kertas Thermal" htmlFor="hw-paper-width">
                  <Select
                    id="hw-paper-width"
                    value={form.paper_width_mm}
                    options={THERMAL_PAPER_WIDTH_OPTIONS}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, paper_width_mm: e.target.value }))
                    }
                  />
                </Field>
                {form.connection_mode === 'LOCAL_BRIDGE_LAN' && (
                  <div className="grid grid-cols-[1fr_110px] gap-2.5">
                    <Field
                      label="Alamat IP Printer LAN"
                      htmlFor="hw-lan-host"
                      required
                      error={errors.lan_host}
                    >
                      <Input
                        id="hw-lan-host"
                        placeholder="192.168.1.50"
                        invalid={Boolean(errors.lan_host)}
                        value={form.lan_host}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, lan_host: e.target.value }))
                        }
                      />
                    </Field>
                    <Field label="Port TCP" htmlFor="hw-lan-port">
                      <Input
                        id="hw-lan-port"
                        inputMode="numeric"
                        placeholder="9100"
                        value={form.lan_port}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            lan_port: e.target.value.replace(/\D/g, '').slice(0, 5),
                          }))
                        }
                      />
                    </Field>
                  </div>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <CheckboxField
                  name="hw-cash-drawer-kick"
                  label="Buka Laci Kasir Otomatis (RJ-11)"
                  description="Kirim sinyal ESC p untuk membuka laci uang setiap transaksi tunai selesai."
                  checked={form.cash_drawer_kick}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, cash_drawer_kick: e.target.checked }))
                  }
                />
                <CheckboxField
                  name="hw-auto-print-pos"
                  label="Cetak Otomatis setelah Bayar POS"
                  description="Langsung mencetak struk begitu pembayaran di Kasir POS dinyatakan lunas."
                  checked={form.auto_print_pos}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, auto_print_pos: e.target.checked }))
                  }
                />
              </div>
            </div>
          )}

          {form.category === 'LABEL_PRINTER' && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Protokol Printer Label" htmlFor="hw-label-proto">
                  <Select
                    id="hw-label-proto"
                    value={form.label_protocol}
                    options={LABEL_PROTOCOL_OPTIONS}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, label_protocol: e.target.value }))
                    }
                  />
                </Field>
                <Field label="Lebar Stiker" htmlFor="hw-label-width">
                  <DecimalUnitInput
                    id="hw-label-width"
                    unit="mm"
                    maxDecimals={0}
                    min={20}
                    max={150}
                    placeholder="50"
                    value={form.label_width_mm}
                    onValueChange={(val) =>
                      setForm((prev) => ({ ...prev, label_width_mm: val }))
                    }
                  />
                </Field>
                <Field label="Tinggi Stiker" htmlFor="hw-label-height">
                  <DecimalUnitInput
                    id="hw-label-height"
                    unit="mm"
                    maxDecimals={0}
                    min={15}
                    max={150}
                    placeholder="30"
                    value={form.label_height_mm}
                    onValueChange={(val) =>
                      setForm((prev) => ({ ...prev, label_height_mm: val }))
                    }
                  />
                </Field>
              </div>

              {form.connection_mode === 'LOCAL_BRIDGE_LAN' && (
                <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
                  <Field
                    label="Alamat IP Printer Label LAN"
                    htmlFor="hw-label-lan-host"
                    required
                    error={errors.lan_host}
                  >
                    <Input
                      id="hw-label-lan-host"
                      placeholder="192.168.1.51"
                      invalid={Boolean(errors.lan_host)}
                      value={form.lan_host}
                      onChange={(e) => setForm((prev) => ({ ...prev, lan_host: e.target.value }))}
                    />
                  </Field>
                  <Field label="Port TCP" htmlFor="hw-label-lan-port">
                    <Input
                      id="hw-label-lan-port"
                      inputMode="numeric"
                      placeholder="9100"
                      value={form.lan_port}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          lan_port: e.target.value.replace(/\D/g, '').slice(0, 5),
                        }))
                      }
                    />
                  </Field>
                </div>
              )}
            </div>
          )}

          {form.category === 'PET_SCALE' && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Baud Rate Serial"
                htmlFor="hw-baud-rate"
                hint="Cocokkan dengan pengaturan RS-232 di buku manual timbangan (umumnya 9600 bps)."
              >
                <Select
                  id="hw-baud-rate"
                  value={form.baud_rate}
                  options={SCALE_BAUD_RATE_OPTIONS}
                  onChange={(e) => setForm((prev) => ({ ...prev, baud_rate: e.target.value }))}
                />
              </Field>
              <Field
                label="Satuan Pembacaan"
                htmlFor="hw-scale-unit"
                hint="Pawsnora otomatis menormalkan pembacaan gram/lb ke kilogram (kg)."
              >
                <Input id="hw-scale-unit" value="Kilogram (kg)" disabled />
              </Field>
              {form.connection_mode === 'LOCAL_BRIDGE_LAN' && (
                <Field label="Host / IP Bridge Timbangan (Opsional)" htmlFor="hw-scale-host">
                  <Input
                    id="hw-scale-host"
                    placeholder="192.168.1.60"
                    value={form.lan_host}
                    onChange={(e) => setForm((prev) => ({ ...prev, lan_host: e.target.value }))}
                  />
                </Field>
              )}
            </div>
          )}

          {form.category === 'LAB_ANALYZER_HL7' && (
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Port TCP HL7 (MLLP)" htmlFor="hw-hl7-port" hint="Default Bridge: 2575">
                <Input
                  id="hw-hl7-port"
                  inputMode="numeric"
                  placeholder="2575"
                  value={form.hl7_port}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      hl7_port: e.target.value.replace(/\D/g, '').slice(0, 5),
                    }))
                  }
                />
              </Field>
              <Field
                label="Sender ID MSH"
                htmlFor="hw-hl7-sender"
                hint="ID pengirim pada header MSH-3 alat lab."
              >
                <CodeInput
                  id="hw-hl7-sender"
                  mode="upper"
                  placeholder="MINDRAY-BC2800"
                  value={form.hl7_sender_id}
                  onValueChange={(val) => setForm((prev) => ({ ...prev, hl7_sender_id: val }))}
                />
              </Field>
              <Field label="IP Mesin Lab (Opsional)" htmlFor="hw-hl7-host">
                <Input
                  id="hw-hl7-host"
                  placeholder="192.168.1.70"
                  value={form.lan_host}
                  onChange={(e) => setForm((prev) => ({ ...prev, lan_host: e.target.value }))}
                />
              </Field>
            </div>
          )}

          {form.category === 'RADIOLOGY_DICOM' && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="DICOM AE Title"
                  htmlFor="hw-dicom-ae"
                  hint="Nama identifikasi penerima DICOM pada mesin USG / X-Ray."
                >
                  <CodeInput
                    id="hw-dicom-ae"
                    mode="upper"
                    maxLength={16}
                    placeholder="PAWSNORA_RAD"
                    value={form.dicom_ae_title}
                    onValueChange={(val) => setForm((prev) => ({ ...prev, dicom_ae_title: val }))}
                  />
                </Field>
                <Field
                  label="Port DICOM C-STORE"
                  htmlFor="hw-dicom-port"
                  hint="Default Orthanc / DICOM: 4242"
                >
                  <Input
                    id="hw-dicom-port"
                    inputMode="numeric"
                    placeholder="4242"
                    value={form.dicom_port}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        dicom_port: e.target.value.replace(/\D/g, '').slice(0, 5),
                      }))
                    }
                  />
                </Field>
              </div>
              <Field
                label="URL Server Orthanc / PACS Lokal (Opsional)"
                htmlFor="hw-orthanc-url"
                hint="Contoh: http://192.168.1.20:8042 untuk tautan langsung pratinjau DICOM lokal."
              >
                <Input
                  id="hw-orthanc-url"
                  placeholder="http://192.168.1.20:8042"
                  value={form.orthanc_url}
                  onChange={(e) => setForm((prev) => ({ ...prev, orthanc_url: e.target.value }))}
                />
              </Field>
            </div>
          )}

          {form.category === 'BARCODE_SCANNER' && (
            <CheckboxField
              name="hw-barcode-enter"
              label="Akhiran Enter Otomatis setelah Scan"
              description="Menandakan scanner otomatis mengirim tombol Enter (CR/LF) sehingga barang langsung masuk keranjang Kasir POS."
              checked={form.barcode_suffix_enter}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, barcode_suffix_enter: e.target.checked }))
              }
            />
          )}

          {form.category === 'ICU_MONITOR' && (
            <div className="grid gap-4 sm:grid-cols-2">
              {form.connection_mode === 'WEB_SERIAL' ? (
                <Field label="Baud Rate Serial Monitor" htmlFor="hw-icu-baud">
                  <Select
                    id="hw-icu-baud"
                    value={form.baud_rate}
                    options={SCALE_BAUD_RATE_OPTIONS}
                    onChange={(e) => setForm((prev) => ({ ...prev, baud_rate: e.target.value }))}
                  />
                </Field>
              ) : (
                <>
                  <Field label="Port TCP HL7 Monitor" htmlFor="hw-icu-port">
                    <Input
                      id="hw-icu-port"
                      inputMode="numeric"
                      placeholder="2575"
                      value={form.hl7_port}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          hl7_port: e.target.value.replace(/\D/g, '').slice(0, 5),
                        }))
                      }
                    />
                  </Field>
                  <Field label="IP Monitor ICU (Opsional)" htmlFor="hw-icu-host">
                    <Input
                      id="hw-icu-host"
                      placeholder="192.168.1.80"
                      value={form.lan_host}
                      onChange={(e) => setForm((prev) => ({ ...prev, lan_host: e.target.value }))}
                    />
                  </Field>
                </>
              )}
            </div>
          )}
        </div>

        {/* Status & Prioritas */}
        <div className="space-y-3 rounded-xl border border-line bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-ink-mute">
            <Info className="h-3.5 w-3.5" />
            <span>Status Operasional Cabang</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <CheckboxField
              name="hw-is-default"
              label="Jadikan Perangkat Utama (Default)"
              description="Dipilih otomatis untuk kategori ini pada cabang aktif."
              checked={form.is_default_for_category}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, is_default_for_category: e.target.checked }))
              }
            />
            <CheckboxField
              name="hw-is-active"
              label="Perangkat Aktif"
              description="Nonaktifkan sementara jika alat sedang diservis atau tidak dipakai."
              checked={form.is_active}
              onChange={(e) => setForm((prev) => ({ ...prev, is_active: e.target.checked }))}
            />
          </div>
        </div>
      </form>
    </Drawer>
  );
}
