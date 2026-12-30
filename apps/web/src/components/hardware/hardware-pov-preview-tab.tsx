'use client';

import {
  ArrowRight,
  CheckCircle2,
  FlaskConical,
  MonitorCheck,
  Network,
  Plus,
  Printer,
  Radio,
  Scale,
  ScanBarcode,
  Sparkles,
  Tag,
  Usb,
} from 'lucide-react';
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DecimalUnitInput, Input } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import { formatIdr } from '@/lib/format';
import {
  HardwareClientError,
  isWebSerialSupported,
  parseWeightReadingFromStream,
  readWeightFromWebSerial,
  sendEscPosTestPrintToLocalBridge,
  sendLabelToLocalBridge,
} from '@/lib/hardware-bridge.client';
import { toast } from '@/stores/toast.store';
import type { BranchHardwareDevice, HardwareDeviceCategory } from './hardware.types';

interface HardwarePovPreviewTabProps {
  devices: BranchHardwareDevice[];
  orgName?: string;
  branchName?: string;
  canManage: boolean;
  onOpenBridgeModal: () => void;
  onQuickAddCategory: (category: HardwareDeviceCategory) => void;
}

interface SimulatedCartItem {
  sku: string;
  name: string;
  price: number;
  qty: number;
}

const SAMPLE_BARCODE_CATALOG: Record<string, { name: string; price: number }> = {
  'SKU-RC-2KG': { name: 'Royal Canin Sensible 2 kg', price: 245000 },
  'SKU-VAK-F4': { name: 'Vaksin Kucing Tricat F4', price: 185000 },
  'SKU-AMX-250': { name: 'Amoxicillin Vet 250 mg (10 tab)', price: 48000 },
  'SKU-SHP-OAT': { name: 'Sampo Oatmeal Hypoallergenic', price: 92000 },
};

function sanitizeZplFieldText(raw: string): string {
  return raw
    .replace(/[\^~\r\n]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function HardwarePovPreviewTab({
  devices,
  orgName,
  branchName,
  canManage,
  onOpenBridgeModal,
  onQuickAddCategory,
}: HardwarePovPreviewTabProps) {
  const clinicTitle = orgName?.trim() || 'Klinik Hewan Pawsnora';
  const branchTitle = branchName?.trim() || 'Cabang Utama';

  const thermalDevice = useMemo(
    () =>
      devices.find((d) => d.category === 'THERMAL_PRINTER' && d.is_default_for_category) ??
      devices.find((d) => d.category === 'THERMAL_PRINTER'),
    [devices],
  );
  const scannerDevice = useMemo(
    () =>
      devices.find((d) => d.category === 'BARCODE_SCANNER' && d.is_default_for_category) ??
      devices.find((d) => d.category === 'BARCODE_SCANNER'),
    [devices],
  );
  const scaleDevice = useMemo(
    () =>
      devices.find((d) => d.category === 'PET_SCALE' && d.is_default_for_category) ??
      devices.find((d) => d.category === 'PET_SCALE'),
    [devices],
  );
  const labelDevice = useMemo(
    () =>
      devices.find((d) => d.category === 'LABEL_PRINTER' && d.is_default_for_category) ??
      devices.find((d) => d.category === 'LABEL_PRINTER'),
    [devices],
  );
  const hl7Device = useMemo(
    () =>
      devices.find((d) => d.category === 'LAB_ANALYZER_HL7' && d.is_default_for_category) ??
      devices.find((d) => d.category === 'LAB_ANALYZER_HL7'),
    [devices],
  );
  const dicomDevice = useMemo(
    () =>
      devices.find((d) => d.category === 'RADIOLOGY_DICOM' && d.is_default_for_category) ??
      devices.find((d) => d.category === 'RADIOLOGY_DICOM'),
    [devices],
  );

  // === POV 1: Kasir POS ===
  const [scanInput, setScanInput] = useState('');
  const [lastScannedCode, setLastScannedCode] = useState<string | null>(null);
  const [paperWidth, setPaperWidth] = useState<58 | 80>(() =>
    thermalDevice?.config.paper_width_mm === 58 ? 58 : 80,
  );
  const [cart, setCart] = useState<SimulatedCartItem[]>([
    { sku: 'SKU-RC-2KG', name: 'Royal Canin Sensible 2 kg', price: 245000, qty: 1 },
    { sku: 'SKU-AMX-250', name: 'Amoxicillin Vet 250 mg (10 tab)', price: 48000, qty: 1 },
  ]);
  const [printingReceipt, setPrintingReceipt] = useState(false);

  const cartSubtotal = useMemo(
    () => cart.reduce((acc, item) => acc + item.price * item.qty, 0),
    [cart],
  );

  function commitScannedCode(raw: string) {
    const code = raw.trim().toUpperCase();
    if (!code) return;
    setLastScannedCode(code);
    const catalog = SAMPLE_BARCODE_CATALOG[code];
    const resolvedName = catalog?.name ?? `Produk Pindai (${code})`;
    const resolvedPrice = catalog?.price ?? 65000;

    setCart((prev) => {
      const idx = prev.findIndex((i) => i.sku === code);
      if (idx >= 0) {
        return prev.map((item, i) => (i === idx ? { ...item, qty: item.qty + 1 } : item));
      }
      return [...prev, { sku: code, name: resolvedName, price: resolvedPrice, qty: 1 }];
    });
    setScanInput('');
    toast.success(`Barcode ${code} masuk ke keranjang POS.`);
  }

  function handleBarcodeKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitScannedCode(scanInput);
    }
  }

  async function handlePrintSimulatedReceipt() {
    setPrintingReceipt(true);
    try {
      const divider = paperWidth === 58 ? '------------------------' : '--------------------------------';
      const lines = [
        divider,
        clinicTitle.toUpperCase().slice(0, paperWidth === 58 ? 24 : 32),
        branchTitle.slice(0, paperWidth === 58 ? 24 : 32),
        'STRUK SIMULASI KASIR POS',
        divider,
        ...cart.map(
          (item) => `${item.name.slice(0, 22)} x${item.qty}  ${formatIdr(item.price * item.qty)}`,
        ),
        divider,
        `TOTAL BAYAR : ${formatIdr(cartSubtotal)}`,
        'METODE      : Tunai + Laci Kasir',
        divider,
        'Terima kasih atas kunjungan Anda!',
      ];
      const res = await sendEscPosTestPrintToLocalBridge({
        host:
          thermalDevice?.connection_mode === 'LOCAL_BRIDGE_LAN'
            ? thermalDevice.config.lan_host
            : undefined,
        port: thermalDevice?.config.lan_port ?? 9100,
        lines,
        cutPaper: true,
        kickCashDrawer: Boolean(thermalDevice?.config.cash_drawer_kick ?? true),
        deviceCode: thermalDevice?.code,
        paperWidthMm: paperWidth,
        fallbackTitle: `Pratinjau Struk ${paperWidth}mm`,
        allowBrowserFallback: true,
      });
      if (res.ok) toast.success(res.message);
      else toast.error(res.message);
    } finally {
      setPrintingReceipt(false);
    }
  }

  // === POV 2: Ruang Periksa (Timbangan Digital WebSerial) ===
  const [webSerialAvailable, setWebSerialAvailable] = useState(false);
  const [scaleWeight, setScaleWeight] = useState('4.20');
  const [scaleRawFrame, setScaleRawFrame] = useState<string | null>(null);
  const [readingScale, setReadingScale] = useState(false);
  const serialAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setWebSerialAvailable(isWebSerialSupported());
    return () => {
      serialAbortRef.current?.abort();
      serialAbortRef.current = null;
    };
  }, []);

  const numericWeight = Number(scaleWeight) || 0;
  const amoxDoseMg = numericWeight > 0 ? (numericWeight * 12.5).toFixed(1) : '—';
  const meloxDoseMg = numericWeight > 0 ? (numericWeight * 0.1).toFixed(2) : '—';

  async function handleReadLiveScale() {
    if (!webSerialAvailable) {
      toast.info(
        'WebSerial hanya tersedia di Google Chrome atau Microsoft Edge desktop. Gunakan tombol Simulasi 4,85 kg untuk melihat alurnya.',
      );
      return;
    }
    serialAbortRef.current?.abort();
    const controller = new AbortController();
    serialAbortRef.current = controller;

    setReadingScale(true);
    try {
      const baudRate = scaleDevice?.config.baud_rate ?? 9600;
      const reading = await readWeightFromWebSerial({
        baudRate,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setScaleWeight(reading.formattedKg);
      setScaleRawFrame(reading.rawLine);
      toast.success(`Berat terbaca dari timbangan digital: ${reading.formattedKg} kg.`);
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof HardwareClientError && err.code === 'CANCELLED') {
        toast.info(err.message);
      } else {
        toast.error(err instanceof Error ? err.message : 'Gagal membaca timbangan WebSerial.');
      }
    } finally {
      if (serialAbortRef.current === controller) {
        serialAbortRef.current = null;
      }
      if (!controller.signal.aborted) {
        setReadingScale(false);
      }
    }
  }

  function handleSimulateScale() {
    const sampleFrame = 'ST,GS,+  4.85kg';
    const parsed = parseWeightReadingFromStream(sampleFrame);
    if (parsed !== null) {
      setScaleWeight(parsed.toFixed(2));
      setScaleRawFrame(sampleFrame);
      toast.success(
        `Simulasi frame serial diterima (${parsed.toFixed(2)} kg) dan mengisi form pasien.`,
      );
    }
  }

  // === POV 3: Farmasi & Lab (Label Etiket ZPL/TSPL) ===
  const [labelMode, setLabelMode] = useState<'DRUG' | 'LAB'>('DRUG');
  const [printingLabel, setPrintingLabel] = useState(false);

  const safeZplClinicTitle = sanitizeZplFieldText(clinicTitle).slice(0, 22);
  const zplPreview =
    labelMode === 'DRUG'
      ? `^XA^PW400^LL240^FO20,16^A0N,24,24^FD${safeZplClinicTitle}^FS^FO20,52^A0N,22,22^FDPasien: Mochi (4.85 kg)^FS^FO20,84^A0N,22,22^FDAmoxicillin Vet 250mg^FS^FO20,116^A0N,20,20^FD2x sehari 1/2 tab sesudah makan^FS^FO20,154^BCN,46,Y,N,N^FDRX-2026-0412^FS^XZ`
      : `^XA^PW400^LL240^FO20,16^A0N,22,22^FDLAB HEMATOLOGI (EDTA)^FS^FO20,48^A0N,22,22^FDPasien: Mochi / Pemilik: Rina^FS^FO20,82^BCN,68,Y,N,N^FDLAB-260412-009^FS^XZ`;

  async function handlePrintSimulatedLabel() {
    setPrintingLabel(true);
    try {
      const res = await sendLabelToLocalBridge({
        host:
          labelDevice?.connection_mode === 'LOCAL_BRIDGE_LAN'
            ? labelDevice.config.lan_host
            : undefined,
        port: labelDevice?.config.lan_port ?? 9100,
        rawCommand: zplPreview,
        deviceCode: labelDevice?.code,
        fallbackLabel:
          labelMode === 'DRUG'
            ? {
                title: 'Simulasi Etiket Obat',
                heading: 'ETIKET OBAT VETERINER',
                subtitle: `${clinicTitle} · ${branchTitle}`,
                lines: [
                  'Pasien: Mochi (Kucing · 4,85 kg)',
                  'Obat: Amoxicillin Vet 250 mg',
                  'Aturan Pakai: 2× sehari ½ tablet sesudah makan',
                ],
                barcodeText: 'RX-2026-0412',
              }
            : {
                title: 'Simulasi Barcode Tabung Lab',
                heading: 'SAMPEL TABUNG LAB (EDTA)',
                subtitle: `${clinicTitle} · ${branchTitle}`,
                lines: ['Pasien: Mochi (Kucing Domestik)', 'Panel: Hematologi Lengkap (CBC)'],
                barcodeText: 'LAB-260412-009',
              },
        allowBrowserFallback: true,
      });
      if (res.ok) toast.success(res.message);
      else toast.error(res.message);
    } finally {
      setPrintingLabel(false);
    }
  }

  // === POV 4: Lab Analyzer HL7 & Radiologi DICOM ===
  const [simulatedInbound, setSimulatedInbound] = useState<'HL7' | 'DICOM'>('HL7');

  return (
    <div className="space-y-6">
      {/* Banner pengantar POV */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-forest-700/20 bg-gradient-to-br from-forest-50/90 via-white to-paper p-5">
        <div className="max-w-2xl space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="forest">Simulasi Operasional Langsung</Badge>
            <span className="text-xs text-ink-mute">
              {clinicTitle} · {branchTitle}
            </span>
          </div>
          <h2 className="font-display text-xl font-medium text-ink">
            Pratinjau Alur Live (POV) Sesudah Perangkat Cabang Terintegrasi
          </h2>
          <p className="text-sm leading-relaxed text-ink-soft">
            Coba langsung bagaimana scanner barcode, printer struk thermal, timbangan digital,
            stiker etiket obat, analyzer lab HL7, dan mesin USG/X-Ray bekerja bersama Pawsnora di
            meja kasir, poli periksa, farmasi, dan ruang lab.
          </p>
        </div>

        <Button
          variant="secondary"
          iconLeft={<Network className="h-4 w-4" />}
          onClick={onOpenBridgeModal}
        >
          Status & Setup Bridge LAN
        </Button>
      </div>

      {/* Grid 2 kolom untuk POV 1 & POV 2 */}
      <div className="grid gap-6 xl:grid-cols-2">
        {/* POV 1: Kasir POS */}
        <Panel
          title="POV Kasir POS · Barcode HID + Thermal 58/80mm + Laci Kasir"
          description="Arahkan kursor lalu pindai barcode fisik (atau tekan Enter) — item otomatis masuk keranjang dan siap cetak struk + buka laci."
          actions={
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone={scannerDevice ? 'ok' : 'neutral'}>
                {scannerDevice ? `Scanner: ${scannerDevice.code}` : 'Scanner Belum Terdaftar'}
              </Badge>
              <Badge tone={thermalDevice ? 'ok' : 'neutral'}>
                {thermalDevice ? `Thermal: ${thermalDevice.code}` : 'Thermal Belum Terdaftar'}
              </Badge>
            </div>
          }
        >
          <div className="grid gap-5 md:grid-cols-[1fr_240px]">
            {/* Kiri: Kotak uji scan barcode */}
            <div className="space-y-4">
              <div className="space-y-2 rounded-xl border border-line bg-paper/45 p-3.5">
                <label
                  htmlFor="pov-barcode-input"
                  className="flex items-center gap-1.5 text-xs font-semibold text-ink"
                >
                  <ScanBarcode className="h-4 w-4 text-forest-700" />
                  <span>Kotak Uji Pindai Barcode (Mode HID Keyboard)</span>
                </label>
                <div className="flex gap-2">
                  <Input
                    id="pov-barcode-input"
                    placeholder="Pindai barcode atau ketik SKU lalu Enter…"
                    value={scanInput}
                    onChange={(e) => setScanInput(e.target.value)}
                    onKeyDown={handleBarcodeKeyDown}
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => commitScannedCode(scanInput || 'SKU-VAK-F4')}
                  >
                    Tambah
                  </Button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[11px] text-ink-mute">Uji cepat:</span>
                  {Object.keys(SAMPLE_BARCODE_CATALOG).map((sku) => (
                    <button
                      key={sku}
                      type="button"
                      onClick={() => commitScannedCode(sku)}
                      className="rounded-md border border-line bg-white px-2 py-0.5 font-mono text-[11px] text-forest-800 transition-colors hover:border-forest-600/40 hover:bg-forest-50"
                    >
                      {sku}
                    </button>
                  ))}
                </div>
                {lastScannedCode && (
                  <p className="flex items-center gap-1.5 text-xs text-ok-600">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      Terakhir dipindai: <strong className="font-mono">{lastScannedCode}</strong>{' '}
                      (akhiran Enter terdeteksi)
                    </span>
                  </p>
                )}
              </div>

              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-ink-soft">Lebar Kertas Struk:</span>
                  <div className="inline-flex rounded-lg border border-line bg-paper-deep/60 p-0.5">
                    {([58, 80] as const).map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setPaperWidth(w)}
                        className={
                          paperWidth === w
                            ? 'rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-forest-800 shadow-xs'
                            : 'rounded-md px-2.5 py-1 text-xs text-ink-soft hover:text-ink'
                        }
                      >
                        {w} mm
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    loading={printingReceipt}
                    loadingText="Mencetak…"
                    iconLeft={<Printer className="h-3.5 w-3.5" />}
                    onClick={() => void handlePrintSimulatedReceipt()}
                  >
                    Uji Cetak Struk {paperWidth}mm
                  </Button>
                  {canManage && !thermalDevice && (
                    <Button
                      size="sm"
                      variant="secondary"
                      iconLeft={<Plus className="h-3.5 w-3.5" />}
                      onClick={() => onQuickAddCategory('THERMAL_PRINTER')}
                    >
                      Daftarkan Printer
                    </Button>
                  )}
                </div>
              </div>
            </div>

            {/* Kanan: Simulasi visual kertas struk thermal */}
            <div className="flex flex-col items-center">
              <div
                className={
                  paperWidth === 58
                    ? 'w-[196px] rounded-lg border border-dashed border-line-strong bg-[#fffef8] p-3 font-mono text-[10px] leading-snug text-ink shadow-xs transition-all'
                    : 'w-full max-w-[240px] rounded-lg border border-dashed border-line-strong bg-[#fffef8] p-3.5 font-mono text-[11px] leading-snug text-ink shadow-xs transition-all'
                }
              >
                <div className="border-b border-dashed border-ink/30 pb-2 text-center">
                  <p className="font-bold uppercase tracking-tight">{clinicTitle}</p>
                  <p className="text-[10px] text-ink-soft">{branchTitle}</p>
                  <p className="mt-0.5 text-[9px] text-ink-mute">POS-2026-00412 · Kasir 1</p>
                </div>

                <div className="my-2 space-y-1.5 border-b border-dashed border-ink/30 pb-2">
                  {cart.map((item) => (
                    <div key={item.sku}>
                      <div className="truncate font-semibold">{item.name}</div>
                      <div className="flex justify-between text-[10px] text-ink-soft">
                        <span>
                          {item.qty} × {formatIdr(item.price)}
                        </span>
                        <span className="font-semibold text-ink">
                          {formatIdr(item.price * item.qty)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-0.5">
                  <div className="flex justify-between font-bold">
                    <span>TOTAL</span>
                    <span>{formatIdr(cartSubtotal)}</span>
                  </div>
                  <div className="flex justify-between text-[10px] text-ink-soft">
                    <span>Laci Kasir</span>
                    <span className="text-forest-800">ESC p (Buka)</span>
                  </div>
                </div>

                <p className="mt-2.5 border-t border-dashed border-ink/30 pt-2 text-center text-[9px] text-ink-mute">
                  Terima kasih · Sehat selalu!
                </p>
              </div>
            </div>
          </div>
        </Panel>

        {/* POV 2: Ruang Periksa (Timbangan Digital WebSerial) */}
        <Panel
          title="POV Ruang Periksa · Timbangan Hewan Digital (WebSerial)"
          description="Dokter atau perawat cukup menaikkan hewan ke timbangan, klik 1 tombol, lalu berat (kg) & estimasi dosis obat langsung terisi otomatis."
          actions={
            <Badge tone={webSerialAvailable ? 'ok' : 'warn'}>
              {webSerialAvailable ? 'WebSerial Chrome Siap' : 'Gunakan Chrome / Edge Desktop'}
            </Badge>
          }
        >
          <div className="space-y-4">
            <div className="rounded-xl border border-line bg-paper/45 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/70 pb-3">
                <div>
                  <p className="text-xs font-medium text-ink-mute">Pasien Aktif di Poli Periksa</p>
                  <p className="text-sm font-semibold text-ink">
                    Mochi · Kucing Domestik (Betina, 2 thn)
                  </p>
                </div>
                <Badge tone={scaleDevice ? 'forest' : 'neutral'}>
                  {scaleDevice
                    ? `${scaleDevice.name} (${scaleDevice.config.baud_rate ?? 9600} bps)`
                    : 'Mode Simulasi 9600 bps'}
                </Badge>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                <div>
                  <label
                    htmlFor="pov-scale-weight"
                    className="mb-1.5 block text-xs font-medium text-ink"
                  >
                    Berat Badan Terukur (kg)
                  </label>
                  <DecimalUnitInput
                    id="pov-scale-weight"
                    unit="kg"
                    maxDecimals={2}
                    value={scaleWeight}
                    onValueChange={setScaleWeight}
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    loading={readingScale}
                    loadingText="Membaca…"
                    iconLeft={<Usb className="h-3.5 w-3.5" />}
                    onClick={() => void handleReadLiveScale()}
                  >
                    Baca WebSerial
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    iconLeft={<Sparkles className="h-3.5 w-3.5" />}
                    onClick={handleSimulateScale}
                  >
                    Simulasi 4,85 kg
                  </Button>
                </div>
              </div>

              {scaleRawFrame && (
                <p className="mt-2.5 font-mono text-[11px] text-forest-800">
                  Frame serial terakhir: <code>{scaleRawFrame}</code> → tersimpan{' '}
                  <strong>{scaleWeight} kg</strong>
                </p>
              )}
            </div>

            {/* Estimasi kalkulasi dosis otomatis */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-forest-600/20 bg-forest-50/45 p-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wide text-forest-700">
                  Kalkulasi Dosis Otomatis
                </p>
                <p className="mt-1 text-sm font-semibold text-ink">Amoxicillin (12,5 mg/kg)</p>
                <p className="mt-0.5 font-mono text-lg font-bold text-forest-800">
                  {amoxDoseMg} mg <span className="text-xs font-normal text-ink-soft">/ dosis</span>
                </p>
              </div>
              <div className="rounded-xl border border-line bg-white p-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wide text-ink-mute">
                  Kalkulasi Analgesik
                </p>
                <p className="mt-1 text-sm font-semibold text-ink">Meloxicam (0,1 mg/kg)</p>
                <p className="mt-0.5 font-mono text-lg font-bold text-ink">
                  {meloxDoseMg} mg <span className="text-xs font-normal text-ink-soft">/ dosis</span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-mute">
              <span>
                Tombol <strong>&ldquo;Ambil dari Timbangan&rdquo;</strong> juga aktif langsung pada
                halaman Profil Pasien → Berat Badan.
              </span>
              {canManage && !scaleDevice && (
                <Button
                  size="sm"
                  variant="secondary"
                  iconLeft={<Scale className="h-3.5 w-3.5" />}
                  onClick={() => onQuickAddCategory('PET_SCALE')}
                >
                  Daftarkan Timbangan
                </Button>
              )}
            </div>
          </div>
        </Panel>
      </div>

      {/* Grid 2 kolom untuk POV 3 & POV 4 */}
      <div className="grid gap-6 xl:grid-cols-2">
        {/* POV 3: Farmasi & Lab (Label Etiket ZPL/TSPL) */}
        <Panel
          title="POV Farmasi & Lab · Printer Label Etiket Obat & Tabung (ZPL/TSPL)"
          description="Pratinjau visual stiker 50×30 mm yang dicetak langsung dari antrean resep farmasi dan pengambilan sampel lab."
          actions={
            <div className="inline-flex rounded-lg border border-line bg-paper-deep/60 p-0.5">
              <button
                type="button"
                onClick={() => setLabelMode('DRUG')}
                className={
                  labelMode === 'DRUG'
                    ? 'rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-forest-800 shadow-xs'
                    : 'rounded-md px-2.5 py-1 text-xs text-ink-soft hover:text-ink'
                }
              >
                Etiket Obat
              </button>
              <button
                type="button"
                onClick={() => setLabelMode('LAB')}
                className={
                  labelMode === 'LAB'
                    ? 'rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-forest-800 shadow-xs'
                    : 'rounded-md px-2.5 py-1 text-xs text-ink-soft hover:text-ink'
                }
              >
                Tabung Sampel Lab
              </button>
            </div>
          }
        >
          <div className="space-y-4">
            {/* Mockup Stiker 50x30mm */}
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line-strong bg-paper-deep/50 p-5">
              <div className="w-full max-w-[300px] rounded-xl border-2 border-ink/80 bg-white p-3.5 shadow-sm">
                <div className="flex items-start justify-between border-b border-line pb-1.5">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-forest-800">
                      {clinicTitle}
                    </p>
                    <p className="text-[11px] font-semibold text-ink">
                      {labelMode === 'DRUG' ? 'ETIKET OBAT VETERINER' : 'SAMPEL TABUNG LAB · EDTA'}
                    </p>
                  </div>
                  <span className="rounded bg-paper-deep px-1.5 py-0.5 font-mono text-[9px] font-semibold text-ink-soft">
                    50×30 mm
                  </span>
                </div>

                {labelMode === 'DRUG' ? (
                  <div className="mt-2 space-y-1 text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-ink-mute">Pasien:</span>
                      <strong className="text-ink">Mochi (4,85 kg)</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-ink-mute">Obat:</span>
                      <strong className="text-ink">Amoxicillin Vet 250 mg</strong>
                    </div>
                    <div className="rounded bg-forest-50 px-2 py-1 text-[11px] font-semibold text-forest-900">
                      2× sehari ½ tablet · Sesudah makan
                    </div>
                  </div>
                ) : (
                  <div className="mt-2 space-y-1 text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-ink-mute">Pasien:</span>
                      <strong className="text-ink">Mochi · Pemilik: Rina</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-ink-mute">Panel:</span>
                      <strong className="text-ink">Hematologi Lengkap (CBC)</strong>
                    </div>
                  </div>
                )}

                <div className="mt-2.5 border-t border-dashed border-line pt-2 text-center">
                  <div
                    aria-hidden="true"
                    className="mx-auto flex h-7 w-44 items-stretch justify-between overflow-hidden"
                  >
                    {[2, 1, 3, 1, 2, 1, 1, 3, 2, 1, 2, 3, 1, 2, 1, 1, 3, 2, 1, 2].map((w, idx) => (
                      <span key={idx} className="bg-ink" style={{ width: `${w * 2}px` }} />
                    ))}
                  </div>
                  <p className="mt-1 font-mono text-[10px] font-bold tracking-[0.18em] text-ink">
                    {labelMode === 'DRUG' ? 'RX-2026-0412' : 'LAB-260412-009'}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-ink-soft">
                Cuplikan Perintah {labelDevice?.config.label_protocol ?? 'ZPL'} Terkirim:
              </p>
              <pre className="overflow-x-auto rounded-lg border border-line bg-ink px-3 py-2 font-mono text-[11px] text-paper">
                {zplPreview}
              </pre>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                size="sm"
                loading={printingLabel}
                loadingText="Mencetak…"
                iconLeft={<Tag className="h-3.5 w-3.5" />}
                onClick={() => void handlePrintSimulatedLabel()}
              >
                Uji Cetak Stiker Sekarang
              </Button>
              {canManage && !labelDevice && (
                <Button
                  size="sm"
                  variant="secondary"
                  iconLeft={<Plus className="h-3.5 w-3.5" />}
                  onClick={() => onQuickAddCategory('LABEL_PRINTER')}
                >
                  Daftarkan Printer Label
                </Button>
              )}
            </div>
          </div>
        </Panel>

        {/* POV 4: Lab Analyzer HL7 & Radiologi DICOM */}
        <Panel
          title="POV Lab Analyzer (HL7) & Radiologi USG/X-Ray (DICOM)"
          description="Alur otomatis jaringan LAN lokal → Bridge Cabang → hasil langsung tampil di Order Lab & Lampiran Rekam Medis SOAP."
          actions={
            <div className="inline-flex rounded-lg border border-line bg-paper-deep/60 p-0.5">
              <button
                type="button"
                onClick={() => setSimulatedInbound('HL7')}
                className={
                  simulatedInbound === 'HL7'
                    ? 'rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-forest-800 shadow-xs'
                    : 'rounded-md px-2.5 py-1 text-xs text-ink-soft hover:text-ink'
                }
              >
                Alur Lab HL7
              </button>
              <button
                type="button"
                onClick={() => setSimulatedInbound('DICOM')}
                className={
                  simulatedInbound === 'DICOM'
                    ? 'rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-forest-800 shadow-xs'
                    : 'rounded-md px-2.5 py-1 text-xs text-ink-soft hover:text-ink'
                }
              >
                Alur USG / DICOM
              </button>
            </div>
          }
        >
          <div className="space-y-4">
            {/* Diagram Alur Visual 3-Langkah */}
            <div className="grid gap-2.5 sm:grid-cols-[1fr_auto_1fr_auto_1fr] sm:items-center">
              <div className="rounded-xl border border-line bg-paper/55 p-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                  {simulatedInbound === 'HL7' ? (
                    <FlaskConical className="h-4 w-4 text-forest-700" />
                  ) : (
                    <Radio className="h-4 w-4 text-forest-700" />
                  )}
                  <span>{simulatedInbound === 'HL7' ? 'Mesin Lab LAN' : 'Mesin USG / X-Ray'}</span>
                </div>
                <p className="mt-1 text-[11px] text-ink-mute">
                  {simulatedInbound === 'HL7'
                    ? hl7Device?.name || 'Mindray BC-2800Vet / IDEXX'
                    : dicomDevice?.name || 'Mindray Vetus / Orthanc'}
                </p>
              </div>

              <div className="hidden justify-center text-ink-mute sm:flex">
                <ArrowRight className="h-4 w-4" />
              </div>

              <div className="rounded-xl border border-forest-600/25 bg-forest-50/55 p-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-forest-900">
                  <Network className="h-4 w-4 text-forest-700" />
                  <span>Bridge Lokal LAN</span>
                </div>
                <p className="mt-1 font-mono text-[11px] text-forest-800">
                  {simulatedInbound === 'HL7'
                    ? `MLLP TCP :${hl7Device?.config.hl7_port ?? 2575}`
                    : `AE ${dicomDevice?.config.dicom_ae_title || 'PAWSNORA_RAD'} :${dicomDevice?.config.dicom_port ?? 4242}`}
                </p>
              </div>

              <div className="hidden justify-center text-ink-mute sm:flex">
                <ArrowRight className="h-4 w-4" />
              </div>

              <div className="rounded-xl border border-ok-600/25 bg-ok-50/45 p-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-ok-600">
                  <MonitorCheck className="h-4 w-4" />
                  <span>
                    {simulatedInbound === 'HL7' ? 'Order Lab Otomatis' : 'Lampiran SOAP Otomatis'}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-ink-soft">
                  {simulatedInbound === 'HL7'
                    ? 'Nilai abnormal ditandai & siap verifikasi drh.'
                    : 'Studi USG/X-Ray tertaut ke kunjungan pasien.'}
                </p>
              </div>
            </div>

            {simulatedInbound === 'HL7' ? (
              <div className="overflow-hidden rounded-xl border border-line bg-white">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-paper/40 px-3.5 py-2.5 text-xs">
                  <span className="font-semibold text-ink">
                    Contoh Hasil HL7 ORU^R01 Masuk · Order LAB-260412-009
                  </span>
                  <Badge tone="ok">Siap Verifikasi Dokter</Badge>
                </div>
                <div className="divide-y divide-line text-xs">
                  {[
                    {
                      param: 'WBC (Sel Darah Putih)',
                      val: '19.8',
                      unit: '10⁹/L',
                      ref: '5.5–19.5',
                      flag: 'Tinggi',
                      tone: 'warn' as const,
                    },
                    {
                      param: 'RBC (Sel Darah Merah)',
                      val: '7.42',
                      unit: '10¹²/L',
                      ref: '5.0–10.0',
                      flag: 'Normal',
                      tone: 'ok' as const,
                    },
                    {
                      param: 'HGB (Hemoglobin)',
                      val: '12.9',
                      unit: 'g/dL',
                      ref: '9.3–15.3',
                      flag: 'Normal',
                      tone: 'ok' as const,
                    },
                    {
                      param: 'PLT (Trombosit)',
                      val: '312',
                      unit: '10⁹/L',
                      ref: '151–600',
                      flag: 'Normal',
                      tone: 'ok' as const,
                    },
                  ].map((row) => (
                    <div
                      key={row.param}
                      className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2"
                    >
                      <span className="font-medium text-ink">{row.param}</span>
                      <div className="flex items-center gap-3">
                        <span className="font-mono font-semibold text-ink">
                          {row.val} <span className="font-normal text-ink-mute">{row.unit}</span>
                        </span>
                        <span className="hidden text-[11px] text-ink-mute sm:inline">
                          Ref {row.ref}
                        </span>
                        <Badge tone={row.tone}>{row.flag}</Badge>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-line bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
                  <div>
                    <p className="text-xs font-semibold text-ink">
                      Contoh Studi DICOM Masuk → Lampiran SOAP Kunjungan
                    </p>
                    <p className="font-mono text-[11px] text-ink-mute">
                      StudyUID: 1.2.840.113619.2.55.3.283116435 · Modalitas: USG Abdomen
                    </p>
                  </div>
                  <Badge tone="ok">Tertaut ke Mochi</Badge>
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-[120px_1fr] sm:items-center">
                  <div className="flex h-20 flex-col items-center justify-center rounded-lg bg-ink text-paper">
                    <Radio className="h-5 w-5 text-forest-300" />
                    <span className="mt-1 font-mono text-[10px] text-paper/80">DICOM · 4 Frame</span>
                  </div>
                  <div className="space-y-1 text-xs text-ink-soft">
                    <p>
                      <strong className="text-ink">Pasien:</strong> Mochi (Kucing Domestik)
                    </p>
                    <p>
                      <strong className="text-ink">Pengirim:</strong>{' '}
                      {dicomDevice?.config.dicom_ae_title || 'PAWSNORA_RAD'} via Orthanc Lokal
                    </p>
                    <p className="text-forest-800">
                      Dokter langsung membuka citra dari tab <strong>Lampiran SOAP</strong> tanpa
                      memindahkan flashdisk secara manual.
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {canManage && !hl7Device && simulatedInbound === 'HL7' && (
                <Button
                  size="sm"
                  variant="secondary"
                  iconLeft={<FlaskConical className="h-3.5 w-3.5" />}
                  onClick={() => onQuickAddCategory('LAB_ANALYZER_HL7')}
                >
                  Daftarkan Lab Analyzer HL7
                </Button>
              )}
              {canManage && !dicomDevice && simulatedInbound === 'DICOM' && (
                <Button
                  size="sm"
                  variant="secondary"
                  iconLeft={<Radio className="h-3.5 w-3.5" />}
                  onClick={() => onQuickAddCategory('RADIOLOGY_DICOM')}
                >
                  Daftarkan Radiologi DICOM
                </Button>
              )}
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}
