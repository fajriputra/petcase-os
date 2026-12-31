import net from 'node:net';
import { HttpStatus } from '@nestjs/common';
import { DomainException } from '../../common/exceptions/domain.exception';

export const HARDWARE_DEVICE_CATEGORIES = [
  'BARCODE_SCANNER',
  'THERMAL_PRINTER',
  'LABEL_PRINTER',
  'PET_SCALE',
  'LAB_ANALYZER_HL7',
  'RADIOLOGY_DICOM',
  'ICU_MONITOR',
] as const;
export type HardwareDeviceCategory = (typeof HARDWARE_DEVICE_CATEGORIES)[number];

export const HARDWARE_CONNECTION_MODES = [
  'BROWSER_PRINT',
  'HID_KEYBOARD',
  'WEB_USB',
  'WEB_SERIAL',
  'LOCAL_BRIDGE_LAN',
  'HL7_TCP',
  'DICOM_CSTORE',
] as const;
export type HardwareConnectionMode = (typeof HARDWARE_CONNECTION_MODES)[number];

export const HARDWARE_CATEGORY_PREFIX: Record<HardwareDeviceCategory, string> = {
  BARCODE_SCANNER: 'SCN',
  THERMAL_PRINTER: 'PRT',
  LABEL_PRINTER: 'LBL',
  PET_SCALE: 'SCL',
  LAB_ANALYZER_HL7: 'LAB',
  RADIOLOGY_DICOM: 'RAD',
  ICU_MONITOR: 'ICU',
};

export const HARDWARE_CATEGORY_LABELS_ID: Record<HardwareDeviceCategory, string> = {
  BARCODE_SCANNER: 'Scanner Barcode / QR (Kasir & Gudang)',
  THERMAL_PRINTER: 'Printer Struk Thermal 58/80mm & Laci Kasir',
  LABEL_PRINTER: 'Printer Label Etiket Obat & Tabung Lab',
  PET_SCALE: 'Timbangan Hewan Digital',
  LAB_ANALYZER_HL7: 'Analyzer Laboratorium (HL7 / ASTM)',
  RADIOLOGY_DICOM: 'USG / X-Ray Radiologi (DICOM)',
  ICU_MONITOR: 'Monitor Tanda Vital ICU',
};

export interface HardwareCategoryEntitlementRule {
  readonly featureCode: 'module.clinical' | 'module.hospital' | null;
  readonly requiredPlanLabel: string;
}

export const HARDWARE_CATEGORY_REQUIRED_ENTITLEMENT: Record<
  HardwareDeviceCategory,
  HardwareCategoryEntitlementRule
> = {
  BARCODE_SCANNER: { featureCode: null, requiredPlanLabel: 'Petshop & Grooming Starter' },
  THERMAL_PRINTER: { featureCode: null, requiredPlanLabel: 'Petshop & Grooming Starter' },
  LABEL_PRINTER: { featureCode: null, requiredPlanLabel: 'Petshop & Grooming Starter' },
  PET_SCALE: { featureCode: 'module.clinical', requiredPlanLabel: 'Klinik Hewan Pro' },
  LAB_ANALYZER_HL7: { featureCode: 'module.clinical', requiredPlanLabel: 'Klinik Hewan Pro' },
  RADIOLOGY_DICOM: { featureCode: 'module.hospital', requiredPlanLabel: 'Rumah Sakit & Jaringan' },
  ICU_MONITOR: { featureCode: 'module.hospital', requiredPlanLabel: 'Rumah Sakit & Jaringan' },
};

export function resolveAllowedHardwareCategories(
  enabledFeatureCodes: ReadonlySet<string>,
): HardwareDeviceCategory[] {
  return HARDWARE_DEVICE_CATEGORIES.filter((category) => {
    const req = HARDWARE_CATEGORY_REQUIRED_ENTITLEMENT[category].featureCode;
    return req === null || enabledFeatureCodes.has(req);
  });
}

export const HARDWARE_COMPATIBLE_MODES: Record<
  HardwareDeviceCategory,
  readonly HardwareConnectionMode[]
> = {
  BARCODE_SCANNER: ['HID_KEYBOARD', 'WEB_USB', 'WEB_SERIAL'],
  THERMAL_PRINTER: ['BROWSER_PRINT', 'WEB_USB', 'LOCAL_BRIDGE_LAN'],
  LABEL_PRINTER: ['BROWSER_PRINT', 'WEB_USB', 'LOCAL_BRIDGE_LAN'],
  PET_SCALE: ['WEB_SERIAL', 'LOCAL_BRIDGE_LAN'],
  LAB_ANALYZER_HL7: ['HL7_TCP', 'LOCAL_BRIDGE_LAN'],
  RADIOLOGY_DICOM: ['DICOM_CSTORE', 'LOCAL_BRIDGE_LAN'],
  ICU_MONITOR: ['HL7_TCP', 'LOCAL_BRIDGE_LAN', 'WEB_SERIAL'],
};

export const BROWSER_DIRECT_MODES = new Set<HardwareConnectionMode>([
  'BROWSER_PRINT',
  'HID_KEYBOARD',
  'WEB_USB',
  'WEB_SERIAL',
]);

export const ALLOWED_SERIAL_BAUD_RATES = [
  1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200,
] as const;
const ALLOWED_BAUD_RATE_SET = new Set<number>(ALLOWED_SERIAL_BAUD_RATES);

export const ALLOWED_PAPER_WIDTHS_MM = [58, 80] as const;
const ALLOWED_LABEL_PROTOCOLS = new Set(['ZPL', 'TSPL', 'EPL', 'CPCL', 'ESC_POS', 'BROWSER']);
const ALLOWED_WEIGHT_UNITS = new Set(['kg', 'g', 'lb']);

function failHardwareConfig(message: string): never {
  throw new DomainException({
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    code: 'VALIDATION_ERROR',
    message,
  });
}

export function isRfc1918PrivateIpv4(rawIp: string): boolean {
  const ip = rawIp.trim();
  if (!net.isIPv4(ip)) return false;
  const parts = ip.split('.').map(Number);
  const a = parts[0]!;
  const b = parts[1]!;
  if (a === 10) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}

export function sanitizeHl7Identifier(raw: string): string {
  return Array.from(raw)
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 0x20 && code <= 0x7e && !'|^~\\&'.includes(ch);
    })
    .join('')
    .trim()
    .slice(0, 32);
}

function validatePortNumber(key: string, value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 65535) {
    failHardwareConfig(`${key} harus berupa bilangan bulat port antara 1 dan 65535.`);
  }
  return value;
}

function validatePrivateOrthancUrl(raw: unknown): string {
  if (typeof raw !== 'string') {
    failHardwareConfig('orthanc_url harus berupa string URL http(s) yang valid.');
  }
  const trimmed = raw.trim();
  if (trimmed.length > 200) {
    failHardwareConfig('orthanc_url maksimal 200 karakter.');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    failHardwareConfig('orthanc_url bukan URL yang valid.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    failHardwareConfig('orthanc_url hanya boleh menggunakan skema http:// atau https://.');
  }
  if (parsed.username || parsed.password) {
    failHardwareConfig('orthanc_url tidak boleh menyertakan kredensial dalam URL.');
  }
  const host = parsed.hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  const isAllowedHost =
    host === 'localhost' || host === '127.0.0.1' || isRfc1918PrivateIpv4(host);
  if (!isAllowedHost) {
    failHardwareConfig(
      'orthanc_url harus mengarah ke server LAN privat (10.x, 172.16-31.x, 192.168.x) atau localhost.',
    );
  }
  return trimmed;
}

export function sanitizeHardwareConfig(
  raw: Record<string, unknown> | undefined,
  options?: { allowLoopback?: boolean },
): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const allowLoopback = options?.allowLoopback ?? process.env.NODE_ENV !== 'production';
  const out: Record<string, unknown> = {};

  for (const [k, v] of Object.entries(raw)) {
    if (v === undefined || v === null) continue;

    switch (k) {
      case 'lan_host': {
        if (typeof v === 'string' && v.trim() === '') continue;
        if (typeof v !== 'string') {
          failHardwareConfig('lan_host harus berupa alamat IPv4 LAN privat.');
        }
        const host = v.trim();
        const isAllowed =
          isRfc1918PrivateIpv4(host) || (allowLoopback && host === '127.0.0.1');
        if (!isAllowed) {
          failHardwareConfig(
            'lan_host harus berupa alamat IPv4 LAN privat yang valid (10.x.x.x, 172.16-31.x.x, atau 192.168.x.x).',
          );
        }
        out[k] = host;
        break;
      }

      case 'lan_port':
      case 'hl7_port':
      case 'dicom_port': {
        out[k] = validatePortNumber(k, v);
        break;
      }

      case 'baud_rate': {
        if (typeof v !== 'number' || !ALLOWED_BAUD_RATE_SET.has(v)) {
          failHardwareConfig(
            `baud_rate harus salah satu dari: ${ALLOWED_SERIAL_BAUD_RATES.join(', ')}.`,
          );
        }
        out[k] = v;
        break;
      }

      case 'paper_width_mm': {
        if (v !== 58 && v !== 80) {
          failHardwareConfig('paper_width_mm hanya boleh bernilai 58 atau 80.');
        }
        out[k] = v;
        break;
      }

      case 'label_width_mm':
      case 'label_height_mm': {
        if (typeof v !== 'number' || !Number.isInteger(v) || v < 10 || v > 300) {
          failHardwareConfig(`${k} harus berupa bilangan bulat antara 10 dan 300 mm.`);
        }
        out[k] = v;
        break;
      }

      case 'orthanc_url': {
        if (typeof v === 'string' && v.trim() === '') continue;
        out[k] = validatePrivateOrthancUrl(v);
        break;
      }

      case 'hl7_sender_id':
      case 'dicom_ae_title': {
        if (typeof v === 'string' && v.trim() === '') continue;
        if (typeof v !== 'string') {
          failHardwareConfig(`${k} harus berupa teks ASCII aman (maksimal 32 karakter).`);
        }
        const cleaned = sanitizeHl7Identifier(v);
        if (!cleaned) {
          failHardwareConfig(
            `${k} hanya boleh berisi karakter ASCII aman tanpa karakter kontrol atau pemisah HL7.`,
          );
        }
        out[k] = cleaned;
        break;
      }

      case 'label_protocol': {
        if (typeof v === 'string' && v.trim() === '') continue;
        if (typeof v !== 'string' || !ALLOWED_LABEL_PROTOCOLS.has(v.trim().toUpperCase())) {
          failHardwareConfig('label_protocol tidak valid (gunakan ZPL, TSPL, EPL, CPCL, ESC_POS, atau Browser).');
        }
        out[k] = v.trim();
        break;
      }

      case 'unit': {
        if (typeof v === 'string' && v.trim() === '') continue;
        if (typeof v !== 'string' || !ALLOWED_WEIGHT_UNITS.has(v.trim().toLowerCase())) {
          failHardwareConfig('unit timbangan harus salah satu dari: kg, g, lb.');
        }
        out[k] = v.trim().toLowerCase();
        break;
      }

      case 'cash_drawer_kick':
      case 'auto_print_pos':
      case 'barcode_suffix_enter': {
        if (typeof v !== 'boolean') {
          failHardwareConfig(`${k} harus berupa boolean (true/false).`);
        }
        out[k] = v;
        break;
      }

      default:
        // Abaikan kunci tidak dikenal
        break;
    }
  }

  return out;
}

export function buildTestSimulationPayload(params: {
  category: HardwareDeviceCategory;
  name: string;
  code: string;
  branchName?: string;
  config?: Record<string, unknown>;
}): {
  eventType: 'TEST_PING' | 'TEST_PRINT' | 'WEIGHT_READING' | 'HL7_INGEST' | 'DICOM_INGEST';
  summary: string;
  preview: Record<string, unknown>;
} {
  const nowStr = new Date().toISOString();
  const cfg = params.config ?? {};
  const branchHeader = params.branchName || 'CABANG PAWSNORA';

  if (params.category === 'THERMAL_PRINTER') {
    const widthMm = Number(cfg.paper_width_mm ?? 80);
    const kickDrawer = Boolean(cfg.cash_drawer_kick ?? cfg.open_cash_drawer);
    return {
      eventType: 'TEST_PRINT',
      summary: `Uji cetak struk thermal ${widthMm}mm berhasil${kickDrawer ? ' + sinyal buka laci kasir (ESC p)' : ''}.`,
      preview: {
        protocol: 'ESC/POS',
        paper_width_mm: widthMm,
        cash_drawer_kick: kickDrawer,
        receipt_preview: [
          '================================',
          `  ${branchHeader.slice(0, 28)}`,
          '      UJI CETAK STRUK CABANG    ',
          `Perangkat : ${params.name}`,
          `Kode      : ${params.code}`,
          `Waktu     : ${nowStr.slice(0, 19).replace('T', ' ')}`,
          '--------------------------------',
          'Status    : SIAP OPERASIONAL POS',
          '================================',
        ].join('\n'),
      },
    };
  }

  if (params.category === 'LABEL_PRINTER') {
    const proto = String(cfg.label_protocol ?? 'ZPL');
    return {
      eventType: 'TEST_PRINT',
      summary: `Uji cetak label etiket obat & barcode (${proto}) berhasil.`,
      preview: {
        protocol: proto,
        raw_command: `^XA^FO30,20^A0N,28,28^FDPawsnora Etiket Uji^FS^FO30,60^BCN,60,Y,N,N^FD${params.code}^FS^XZ`,
      },
    };
  }

  if (params.category === 'PET_SCALE') {
    return {
      eventType: 'WEIGHT_READING',
      summary: `Koneksi serial/bridge timbangan digital (${cfg.baud_rate ?? 9600} bps) siap dibaca.`,
      preview: {
        baud_rate: Number(cfg.baud_rate ?? 9600),
        sample_reading_kg: '4.85',
      },
    };
  }

  if (params.category === 'LAB_ANALYZER_HL7') {
    const safeSenderId =
      sanitizeHl7Identifier(String(cfg.hl7_sender_id || '')) ||
      sanitizeHl7Identifier(params.code) ||
      'ANALYZER';
    return {
      eventType: 'HL7_INGEST',
      summary: `Endpoint HL7 ORU^R01 siap menerima kiriman dari ${params.name}.`,
      preview: {
        endpoint: '/api/v1/hospital-advanced/lab-device/hl7-ingest',
        hl7_port: Number(cfg.hl7_port ?? 2575),
        sample_msh: `MSH|^~\\&|${safeSenderId}|CLINIC|PAWSNORA|LAB|${nowStr.replace(/[-:TZ.]/g, '').slice(0, 14)}||ORU^R01|TEST01|P|2.3`,
      },
    };
  }

  if (params.category === 'RADIOLOGY_DICOM') {
    const safeAeTitle =
      sanitizeHl7Identifier(String(cfg.dicom_ae_title || '')) || 'PAWSNORA_RAD';
    return {
      eventType: 'DICOM_INGEST',
      summary: `Penerima DICOM AE Title ${safeAeTitle} siap menautkan hasil USG/X-Ray ke SOAP.`,
      preview: {
        ae_title: safeAeTitle,
        port: Number(cfg.dicom_port ?? 4242),
      },
    };
  }

  return {
    eventType: 'TEST_PING',
    summary: `Uji koneksi perangkat ${params.name} (${params.code}) berhasil.`,
    preview: {
      tested_at: nowStr,
      category: params.category,
    },
  };
}
