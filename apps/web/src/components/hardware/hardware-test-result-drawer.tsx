'use client';

import { Check, CheckCircle2, Copy, Printer } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { formatDateTime } from '@/lib/format';
import {
  sendEscPosTestPrintToLocalBridge,
  sendLabelToLocalBridge,
} from '@/lib/hardware-bridge.client';
import { toast } from '@/stores/toast.store';
import { HARDWARE_CATEGORY_META, HARDWARE_EVENT_TYPE_LABELS } from './hardware.constants';
import type { BranchHardwareDevice, HardwareDeviceTestResult } from './hardware.types';

interface HardwareTestResultDrawerProps {
  device: BranchHardwareDevice | null;
  result: HardwareDeviceTestResult | null;
  onClose: () => void;
}

export function HardwareTestResultDrawer({
  device,
  result,
  onClose,
}: HardwareTestResultDrawerProps) {
  const [printing, setPrinting] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!device || !result) {
    return (
      <Drawer open={false} title="Hasil Uji Perangkat" onClose={onClose}>
        <div />
      </Drawer>
    );
  }

  const preview = result.preview ?? {};
  const receiptPreview =
    typeof preview.receipt_preview === 'string' ? preview.receipt_preview : null;
  const rawLabelCommand = typeof preview.raw_command === 'string' ? preview.raw_command : null;
  const sampleWeightKg =
    typeof preview.sample_reading_kg === 'string' ? preview.sample_reading_kg : null;
  const sampleMsh = typeof preview.sample_msh === 'string' ? preview.sample_msh : null;
  const hl7Endpoint = typeof preview.endpoint === 'string' ? preview.endpoint : null;
  const dicomAeTitle = typeof preview.ae_title === 'string' ? preview.ae_title : null;
  const dicomPort = typeof preview.port === 'number' ? preview.port : null;

  async function handleCopy(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
      toast.success('Cuplikan berhasil disalin.');
    } catch {
      toast.error('Gagal menyalin ke clipboard.');
    }
  }

  async function handleDirectPrint() {
    if (!device) return;
    setPrinting(true);
    try {
      if (device.category === 'THERMAL_PRINTER') {
        const lines = receiptPreview
          ? receiptPreview.split('\n')
          : [`Uji Cetak ${device.name}`, `Kode: ${device.code}`, 'Status: Siap Operasional POS'];
        const printRes = await sendEscPosTestPrintToLocalBridge({
          host:
            device.connection_mode === 'LOCAL_BRIDGE_LAN' ? device.config.lan_host : undefined,
          port: device.config.lan_port ?? 9100,
          lines,
          cutPaper: true,
          kickCashDrawer: Boolean(device.config.cash_drawer_kick),
          deviceCode: device.code,
          paperWidthMm: device.config.paper_width_mm === 58 ? 58 : 80,
          fallbackTitle: `Uji Struk ${device.name}`,
          allowBrowserFallback: true,
        });
        if (printRes.ok) toast.success(printRes.message);
        else toast.error(printRes.message);
      } else if (device.category === 'LABEL_PRINTER') {
        const rawCmd =
          rawLabelCommand ??
          `^XA^FO30,20^A0N,28,28^FDPawsnora Etiket Uji^FS^FO30,60^BCN,60,Y,N,N^FD${device.code}^FS^XZ`;
        const printRes = await sendLabelToLocalBridge({
          host:
            device.connection_mode === 'LOCAL_BRIDGE_LAN' ? device.config.lan_host : undefined,
          port: device.config.lan_port ?? 9100,
          rawCommand: rawCmd,
          deviceCode: device.code,
          fallbackLabel: {
            title: `Uji Label ${device.name}`,
            heading: 'ETIKET UJI PAWSNORA',
            subtitle: device.station_label || device.name,
            lines: [
              `Perangkat: ${device.name}`,
              `Protokol: ${device.config.label_protocol ?? 'ZPL'} (${device.config.label_width_mm ?? 50}×${device.config.label_height_mm ?? 30} mm)`,
            ],
            barcodeText: device.code,
          },
          allowBrowserFallback: true,
        });
        if (printRes.ok) toast.success(printRes.message);
        else toast.error(printRes.message);
      }
    } finally {
      setPrinting(false);
    }
  }

  const canDirectPrint =
    device.category === 'THERMAL_PRINTER' || device.category === 'LABEL_PRINTER';

  return (
    <Drawer
      open={Boolean(device && result)}
      size="md"
      title={`Hasil Uji · ${device.name}`}
      description={`${HARDWARE_CATEGORY_META[device.category].label} · Kode ${device.code}`}
      onClose={onClose}
      footer={
        <>
          {canDirectPrint && (
            <Button
              loading={printing}
              loadingText="Mengirim…"
              iconLeft={<Printer className="h-4 w-4" />}
              onClick={() => void handleDirectPrint()}
            >
              Cetak Fisik Sekarang
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            Tutup
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <Alert tone="ok">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span className="font-semibold">Uji Perangkat Tercatat Berhasil</span>
            </div>
            <p className="text-xs leading-relaxed">{result.summary}</p>
          </div>
        </Alert>

        <div className="grid grid-cols-2 gap-3 rounded-xl border border-line bg-paper/40 p-3.5 text-xs">
          <div>
            <span className="block text-ink-mute">Jenis Aktivitas</span>
            <strong className="mt-0.5 block text-ink">
              {HARDWARE_EVENT_TYPE_LABELS[result.event_type] ?? result.event_type}
            </strong>
          </div>
          <div>
            <span className="block text-ink-mute">Waktu Pengujian</span>
            <strong className="mt-0.5 block text-ink">{formatDateTime(result.tested_at)}</strong>
          </div>
        </div>

        {/* Pratinjau Struk Thermal ESC/POS */}
        {receiptPreview && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink">
                Pratinjau Struk Thermal ({String(preview.paper_width_mm ?? 80)} mm)
              </h3>
              <Badge tone="forest">ESC/POS</Badge>
            </div>
            <div className="mx-auto max-w-[320px] rounded-lg border border-dashed border-line-strong bg-[#fffef8] p-4 shadow-xs">
              <pre className="whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-ink">
                {receiptPreview}
              </pre>
            </div>
          </div>
        )}

        {/* Pratinjau Perintah Label ZPL / TSPL */}
        {rawLabelCommand && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink">
                Perintah Label ({String(preview.protocol ?? 'ZPL')})
              </h3>
              <Button
                variant="secondary"
                size="sm"
                iconLeft={
                  copiedKey === 'zpl' ? (
                    <Check className="h-3.5 w-3.5 text-ok-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )
                }
                onClick={() => void handleCopy(rawLabelCommand, 'zpl')}
              >
                {copiedKey === 'zpl' ? 'Disalin' : 'Salin Perintah'}
              </Button>
            </div>
            <pre className="overflow-x-auto rounded-lg border border-line bg-ink p-3.5 font-mono text-xs leading-relaxed text-paper">
              {rawLabelCommand}
            </pre>
          </div>
        )}

        {/* Pratinjau Timbangan Digital */}
        {sampleWeightKg && (
          <div className="rounded-xl border border-forest-600/25 bg-forest-50/50 p-4 text-center">
            <p className="text-xs font-medium uppercase tracking-wide text-forest-700">
              Sampel Pembacaan Timbangan
            </p>
            <p className="mt-1 font-mono text-3xl font-bold text-forest-900">
              {sampleWeightKg} <span className="text-base font-medium">kg</span>
            </p>
            <p className="mt-1 text-xs text-ink-soft">
              Baud rate terkonfigurasi: <strong>{String(preview.baud_rate ?? 9600)} bps</strong>
            </p>
          </div>
        )}

        {/* Pratinjau HL7 MSH */}
        {sampleMsh && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink">Contoh Header HL7 (ORU^R01)</h3>
              <Button
                variant="secondary"
                size="sm"
                iconLeft={
                  copiedKey === 'hl7' ? (
                    <Check className="h-3.5 w-3.5 text-ok-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )
                }
                onClick={() => void handleCopy(sampleMsh, 'hl7')}
              >
                {copiedKey === 'hl7' ? 'Disalin' : 'Salin MSH'}
              </Button>
            </div>
            <pre className="overflow-x-auto rounded-lg border border-line bg-ink p-3.5 font-mono text-xs leading-relaxed text-paper">
              {sampleMsh}
            </pre>
            {hl7Endpoint && (
              <p className="text-xs text-ink-mute">
                Endpoint Cloud:{' '}
                <code className="rounded bg-paper-deep px-1.5 py-0.5 font-mono text-ink">
                  {hl7Endpoint}
                </code>{' '}
                · Port MLLP Bridge: <strong>{String(preview.hl7_port ?? 2575)}</strong>
              </p>
            )}
          </div>
        )}

        {/* Pratinjau DICOM */}
        {dicomAeTitle && (
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-line bg-paper/45 p-4 text-sm">
            <div>
              <span className="block text-xs text-ink-mute">DICOM AE Title</span>
              <strong className="mt-0.5 block font-mono text-ink">{dicomAeTitle}</strong>
            </div>
            <div>
              <span className="block text-xs text-ink-mute">Port C-STORE</span>
              <strong className="mt-0.5 block font-mono text-ink">{dicomPort ?? 4242}</strong>
            </div>
          </div>
        )}
      </div>
    </Drawer>
  );
}
