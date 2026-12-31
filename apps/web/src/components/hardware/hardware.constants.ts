import {
  Activity,
  FlaskConical,
  type LucideIcon,
  Printer,
  Radio,
  Scale,
  ScanBarcode,
  Tag,
} from 'lucide-react';
import type { BadgeTone } from '@/components/ui/badge.constants';
import type {
  HardwareConnectionMode,
  HardwareDeviceCategory,
  HardwareDeviceConfig,
  HardwareLiveStatus,
} from './hardware.types';

export const HARDWARE_DEVICE_CATEGORIES: readonly HardwareDeviceCategory[] = [
  'BARCODE_SCANNER',
  'THERMAL_PRINTER',
  'LABEL_PRINTER',
  'PET_SCALE',
  'LAB_ANALYZER_HL7',
  'RADIOLOGY_DICOM',
  'ICU_MONITOR',
] as const;

export interface HardwareCategoryMeta {
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly setupTip: string;
  readonly namePlaceholder: string;
  readonly stationPlaceholder: string;
  readonly vendorPlaceholder: string;
  readonly testActionLabel: string;
  readonly icon: LucideIcon;
  readonly compatibleModes: readonly HardwareConnectionMode[];
  readonly defaultMode: HardwareConnectionMode;
  readonly requiredEntitlement?: 'module.clinical' | 'module.hospital';
  readonly requiredPlanLabel?: string;
}

export const HARDWARE_CATEGORY_META: Record<HardwareDeviceCategory, HardwareCategoryMeta> = {
  BARCODE_SCANNER: {
    label: 'Scanner Barcode / QR',
    shortLabel: 'Scanner Barcode',
    description: 'Memindai SKU produk kasir, stok gudang, dan kode sampel laboratorium.',
    setupTip:
      'Mode HID Keyboard bekerja plug-and-play tanpa driver. Aktifkan akhiran Enter pada buku manual scanner.',
    namePlaceholder: 'Contoh: Scanner Kasir Depan 1',
    stationPlaceholder: 'Contoh: Meja Kasir 1',
    vendorPlaceholder: 'Contoh: Honeywell Voyager 1250g / Eppos',
    testActionLabel: 'Uji Koneksi',
    icon: ScanBarcode,
    compatibleModes: ['HID_KEYBOARD', 'WEB_USB', 'WEB_SERIAL'],
    defaultMode: 'HID_KEYBOARD',
  },
  THERMAL_PRINTER: {
    label: 'Printer Struk Thermal & Laci Kasir',
    shortLabel: 'Printer Struk',
    description: 'Cetak struk kasir 58mm/80mm dan buka laci kasir otomatis lewat kabel RJ-11.',
    setupTip:
      'Gunakan Cetak Langsung Browser untuk setup cepat, atau Bridge Lokal LAN untuk silent print tanpa dialog browser.',
    namePlaceholder: 'Contoh: Printer Kasir Utama 80mm',
    stationPlaceholder: 'Contoh: Meja Kasir 1',
    vendorPlaceholder: 'Contoh: Epson TM-T82X / Xprinter XP-80',
    testActionLabel: 'Uji Cetak',
    icon: Printer,
    compatibleModes: ['BROWSER_PRINT', 'WEB_USB', 'LOCAL_BRIDGE_LAN'],
    defaultMode: 'LOCAL_BRIDGE_LAN',
  },
  LABEL_PRINTER: {
    label: 'Printer Label Etiket Obat & Tabung Lab',
    shortLabel: 'Printer Label',
    description: 'Cetak stiker aturan pakai obat farmasi dan label barcode tabung sampel lab.',
    setupTip:
      'Pilih protokol ZPL (Zebra) atau TSPL (TSC/Xprinter) untuk cetak tajam tanpa margin via Bridge LAN.',
    namePlaceholder: 'Contoh: Printer Etiket Farmasi',
    stationPlaceholder: 'Contoh: Meja Farmasi / Apotek',
    vendorPlaceholder: 'Contoh: Zebra ZD220 / Xprinter XP-365B',
    testActionLabel: 'Uji Cetak',
    icon: Tag,
    compatibleModes: ['BROWSER_PRINT', 'WEB_USB', 'LOCAL_BRIDGE_LAN'],
    defaultMode: 'LOCAL_BRIDGE_LAN',
  },
  PET_SCALE: {
    label: 'Timbangan Hewan Digital',
    shortLabel: 'Timbangan Digital',
    description: 'Membaca berat badan pasien (kg) langsung ke form rekam medis tanpa salah ketik.',
    setupTip:
      'Hubungkan kabel USB-to-RS232 ke PC poli, lalu klik "Ambil dari Timbangan" di Google Chrome / Edge.',
    namePlaceholder: 'Contoh: Timbangan Poli Periksa 1',
    stationPlaceholder: 'Contoh: Poli Periksa 1',
    vendorPlaceholder: 'Contoh: CAS SW-1 / Ohaus Defender / Timbangan RS-232',
    testActionLabel: 'Uji Pembacaan',
    icon: Scale,
    compatibleModes: ['WEB_SERIAL', 'LOCAL_BRIDGE_LAN'],
    defaultMode: 'WEB_SERIAL',
    requiredEntitlement: 'module.clinical',
    requiredPlanLabel: 'Klinik Hewan Pro',
  },
  LAB_ANALYZER_HL7: {
    label: 'Analyzer Laboratorium (HL7)',
    shortLabel: 'Lab Analyzer HL7',
    description: 'Menerima hasil hematologi & kimia darah otomatis lewat jaringan LAN (MLLP TCP).',
    setupTip:
      'Arahkan IP tujuan HL7 pada mesin lab ke IP PC Bridge Lokal cabang dengan port TCP 2575.',
    namePlaceholder: 'Contoh: Hematologi Mindray BC-2800Vet',
    stationPlaceholder: 'Contoh: Ruang Laboratorium',
    vendorPlaceholder: 'Contoh: Mindray BC-2800Vet / IDEXX / Fujifilm',
    testActionLabel: 'Uji Endpoint HL7',
    icon: FlaskConical,
    compatibleModes: ['HL7_TCP', 'LOCAL_BRIDGE_LAN'],
    defaultMode: 'HL7_TCP',
    requiredEntitlement: 'module.clinical',
    requiredPlanLabel: 'Klinik Hewan Pro',
  },
  RADIOLOGY_DICOM: {
    label: 'USG / X-Ray Radiologi (DICOM)',
    shortLabel: 'Radiologi DICOM',
    description: 'Menautkan studi citra USG & X-Ray dari server PACS/Orthanc ke lampiran SOAP.',
    setupTip:
      'Daftarkan AE Title Pawsnora di mesin USG/X-Ray atau Orthanc lokal agar studi terkirim otomatis.',
    namePlaceholder: 'Contoh: Mesin USG Abdomen Poli 2',
    stationPlaceholder: 'Contoh: Ruang USG & Radiologi',
    vendorPlaceholder: 'Contoh: Mindray Vetus / SonoScape / Orthanc PACS',
    testActionLabel: 'Uji Penerima DICOM',
    icon: Radio,
    compatibleModes: ['DICOM_CSTORE', 'LOCAL_BRIDGE_LAN'],
    defaultMode: 'DICOM_CSTORE',
    requiredEntitlement: 'module.hospital',
    requiredPlanLabel: 'Rumah Sakit & Jaringan',
  },
  ICU_MONITOR: {
    label: 'Monitor Tanda Vital ICU',
    shortLabel: 'Monitor ICU',
    description: 'Menerima pantauan detak jantung, SpO2, dan suhu pasien rawat inap/ICU.',
    setupTip:
      'Hubungkan lewat jaringan LAN HL7 atau port serial pada workstation ruang rawat inap.',
    namePlaceholder: 'Contoh: Monitor Pasien ICU Kandang 1',
    stationPlaceholder: 'Contoh: Ruang Rawat Inap / ICU',
    vendorPlaceholder: 'Contoh: Mindray ePM Vet / Contec CMS8000',
    testActionLabel: 'Uji Koneksi',
    icon: Activity,
    compatibleModes: ['HL7_TCP', 'LOCAL_BRIDGE_LAN', 'WEB_SERIAL'],
    defaultMode: 'LOCAL_BRIDGE_LAN',
    requiredEntitlement: 'module.hospital',
    requiredPlanLabel: 'Rumah Sakit & Jaringan',
  },
};

export interface HardwareConnectionModeMeta {
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly needsBridge: boolean;
}

export const HARDWARE_CONNECTION_MODE_META: Record<
  HardwareConnectionMode,
  HardwareConnectionModeMeta
> = {
  BROWSER_PRINT: {
    label: 'Cetak Langsung Browser',
    shortLabel: 'Browser Print',
    description: 'Menggunakan dialog cetak browser bawaan tanpa perlu memasang Bridge lokal.',
    needsBridge: false,
  },
  HID_KEYBOARD: {
    label: 'USB / Bluetooth HID (Mode Keyboard)',
    shortLabel: 'USB / BT HID',
    description: 'Langsung terdeteksi seperti keyboard; cukup arahkan kursor lalu pindai barcode.',
    needsBridge: false,
  },
  WEB_USB: {
    label: 'WebUSB Langsung (Chrome / Edge)',
    shortLabel: 'WebUSB',
    description: 'Akses perangkat USB langsung dari browser Chrome/Edge pada PC kasir.',
    needsBridge: false,
  },
  WEB_SERIAL: {
    label: 'WebSerial USB / RS-232 (Chrome / Edge)',
    shortLabel: 'WebSerial',
    description: 'Membaca port serial/COM langsung dari browser Chrome/Edge tanpa driver tambahan.',
    needsBridge: false,
  },
  LOCAL_BRIDGE_LAN: {
    label: 'Jaringan LAN via Bridge Lokal',
    shortLabel: 'Bridge LAN',
    description:
      'Berkomunikasi melalui Pawsnora Local Device Bridge di PC klinik untuk silent print & alat LAN.',
    needsBridge: true,
  },
  HL7_TCP: {
    label: 'Protokol Medis HL7 TCP (MLLP)',
    shortLabel: 'HL7 TCP',
    description: 'Menerima frame hasil medis HL7 v2 dari mesin analyzer lewat Bridge Lokal cabang.',
    needsBridge: true,
  },
  DICOM_CSTORE: {
    label: 'Protokol Radiologi DICOM C-STORE',
    shortLabel: 'DICOM C-STORE',
    description: 'Menerima citra USG/X-Ray dari mesin radiologi atau server Orthanc lokal cabang.',
    needsBridge: true,
  },
};

export const HARDWARE_LIVE_STATUS_META: Record<
  HardwareLiveStatus,
  { readonly label: string; readonly tone: BadgeTone; readonly dotClass: string }
> = {
  ONLINE: {
    label: 'Online',
    tone: 'ok',
    dotClass: 'bg-ok-600',
  },
  READY: {
    label: 'Siap di Browser',
    tone: 'forest',
    dotClass: 'bg-forest-600',
  },
  CONFIGURED: {
    label: 'Terkonfigurasi',
    tone: 'neutral',
    dotClass: 'bg-ink-mute',
  },
  OFFLINE: {
    label: 'Offline',
    tone: 'warn',
    dotClass: 'bg-warn-600',
  },
  ERROR: {
    label: 'Gangguan',
    tone: 'danger',
    dotClass: 'bg-danger-600',
  },
};

export const HARDWARE_EVENT_TYPE_LABELS: Record<string, string> = {
  HEARTBEAT: 'Detak Jantung Bridge',
  TEST_PING: 'Uji Koneksi',
  TEST_PRINT: 'Uji Cetak',
  PRINT_JOB: 'Perintah Cetak',
  WEIGHT_READING: 'Pembacaan Timbangan',
  HL7_INGEST: 'Penerimaan Hasil Lab (HL7)',
  DICOM_INGEST: 'Penerimaan Citra Radiologi',
  ERROR: 'Laporan Gangguan',
};

export const HARDWARE_EVENT_STATUS_META: Record<
  string,
  { readonly label: string; readonly tone: BadgeTone }
> = {
  SUCCESS: { label: 'Berhasil', tone: 'ok' },
  FAILED: { label: 'Gagal', tone: 'danger' },
  QUEUED: { label: 'Dalam Antrean', tone: 'warn' },
};

export const THERMAL_PAPER_WIDTH_OPTIONS = [
  { value: '58', label: '58 mm (Kertas Thermal Mini)' },
  { value: '80', label: '80 mm (Standar Kasir POS)' },
] as const;

export const LABEL_PROTOCOL_OPTIONS = [
  { value: 'ZPL', label: 'ZPL (Zebra & Kompatibel)' },
  { value: 'TSPL', label: 'TSPL (TSC / Xprinter Label)' },
  { value: 'Browser', label: 'Dialog Cetak Browser' },
] as const;

export const SCALE_BAUD_RATE_OPTIONS = [
  { value: '9600', label: '9600 bps (Standar Umum)' },
  { value: '19200', label: '19200 bps' },
  { value: '115200', label: '115200 bps' },
] as const;

export function buildDefaultConfigForCategory(
  category: HardwareDeviceCategory,
): HardwareDeviceConfig {
  switch (category) {
    case 'THERMAL_PRINTER':
      return {
        paper_width_mm: 80,
        cash_drawer_kick: true,
        auto_print_pos: true,
        lan_port: 9100,
      };
    case 'LABEL_PRINTER':
      return {
        label_protocol: 'ZPL',
        label_width_mm: 50,
        label_height_mm: 30,
        lan_port: 9100,
      };
    case 'PET_SCALE':
      return {
        baud_rate: 9600,
        unit: 'kg',
      };
    case 'LAB_ANALYZER_HL7':
      return {
        hl7_port: 2575,
        hl7_sender_id: 'LAB-CABANG',
      };
    case 'RADIOLOGY_DICOM':
      return {
        dicom_ae_title: 'PAWSNORA_RAD',
        dicom_port: 4242,
      };
    case 'BARCODE_SCANNER':
      return {
        barcode_suffix_enter: true,
      };
    case 'ICU_MONITOR':
      return {
        hl7_port: 2575,
        baud_rate: 9600,
      };
  }
}

/**
 * Mengubah konfigurasi perangkat menjadi daftar ringkasan singkat berbahasa Indonesia untuk kartu perangkat.
 */
export function summarizeDeviceConfig(
  category: HardwareDeviceCategory,
  mode: HardwareConnectionMode,
  config: HardwareDeviceConfig | undefined,
): string[] {
  const cfg = config ?? {};
  const chips: string[] = [];

  if (category === 'THERMAL_PRINTER') {
    chips.push(`Kertas ${cfg.paper_width_mm ?? 80} mm`);
    if (cfg.cash_drawer_kick) chips.push('Buka Laci Kasir (RJ-11)');
    if (cfg.auto_print_pos) chips.push('Cetak Otomatis POS');
    if (mode === 'LOCAL_BRIDGE_LAN' && cfg.lan_host) {
      chips.push(`LAN ${cfg.lan_host}:${cfg.lan_port ?? 9100}`);
    }
  } else if (category === 'LABEL_PRINTER') {
    chips.push(`Protokol ${cfg.label_protocol ?? 'ZPL'}`);
    chips.push(`${cfg.label_width_mm ?? 50}×${cfg.label_height_mm ?? 30} mm`);
    if (mode === 'LOCAL_BRIDGE_LAN' && cfg.lan_host) {
      chips.push(`LAN ${cfg.lan_host}:${cfg.lan_port ?? 9100}`);
    }
  } else if (category === 'PET_SCALE') {
    chips.push(`${cfg.baud_rate ?? 9600} bps`);
    chips.push(`Satuan ${cfg.unit ?? 'kg'}`);
    if (mode === 'LOCAL_BRIDGE_LAN' && cfg.lan_host) {
      chips.push(`LAN ${cfg.lan_host}${cfg.lan_port ? `:${cfg.lan_port}` : ''}`);
    }
  } else if (category === 'LAB_ANALYZER_HL7') {
    chips.push(`Port HL7 ${cfg.hl7_port ?? 2575}`);
    if (cfg.hl7_sender_id) chips.push(`Pengirim ${cfg.hl7_sender_id}`);
    if (cfg.lan_host) chips.push(`IP ${cfg.lan_host}`);
  } else if (category === 'RADIOLOGY_DICOM') {
    chips.push(`AE Title ${cfg.dicom_ae_title || 'PAWSNORA_RAD'}`);
    chips.push(`Port ${cfg.dicom_port ?? 4242}`);
    if (cfg.orthanc_url) chips.push('Orthanc Terhubung');
  } else if (category === 'BARCODE_SCANNER') {
    chips.push(cfg.barcode_suffix_enter === false ? 'Tanpa Akhiran Enter' : 'Akhiran Enter Otomatis');
  } else if (category === 'ICU_MONITOR') {
    if (mode === 'WEB_SERIAL') {
      chips.push(`${cfg.baud_rate ?? 9600} bps`);
    } else {
      chips.push(`Port ${cfg.hl7_port ?? 2575}`);
      if (cfg.lan_host) chips.push(`IP ${cfg.lan_host}`);
    }
  }

  return chips;
}
