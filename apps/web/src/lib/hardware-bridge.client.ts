import { openPrintDocument } from './print-document';

export const DEFAULT_LOCAL_BRIDGE_URL = 'http://127.0.0.1:18920';

/**
 * Definisi ringan Web Serial API agar tetap type-safe di lingkungan TypeScript Next.js
 * tanpa menambahkan paket @types eksternal.
 */
interface WebSerialPort {
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  readonly readable: ReadableStream<Uint8Array> | null;
}

interface WebSerialApi {
  requestPort(): Promise<WebSerialPort>;
  getPorts?: () => Promise<WebSerialPort[]>;
}

type NavigatorWithSerial = Navigator & {
  serial?: WebSerialApi;
};

export type HardwareClientErrorCode =
  | 'UNSUPPORTED'
  | 'CANCELLED'
  | 'TIMEOUT'
  | 'OPEN_FAILED'
  | 'READ_FAILED';

export class HardwareClientError extends Error {
  readonly code: HardwareClientErrorCode;

  constructor(code: HardwareClientErrorCode, message: string) {
    super(message);
    this.name = 'HardwareClientError';
    this.code = code;
  }
}

export interface WebSerialWeightReading {
  weightKg: number;
  formattedKg: string;
  rawLine: string;
}

export interface LocalBridgeHealthResult {
  reachable: boolean;
  baseUrl: string;
  checkedAt: string;
  service?: string;
  version?: string;
  host?: string;
  hl7Port?: number;
  cloudConfigured?: boolean;
  error?: string;
}

export interface LocalBridgePrintResult {
  ok: boolean;
  mode: 'LOCAL_BRIDGE' | 'BROWSER_FALLBACK';
  bytesSent?: number;
  message: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function normalizeBridgeBaseUrl(raw?: string): string {
  const cleaned = (raw || DEFAULT_LOCAL_BRIDGE_URL).trim().replace(/\/+$/, '');
  return cleaned || DEFAULT_LOCAL_BRIDGE_URL;
}

/**
 * Mengecek dukungan Web Serial API (Chrome / Edge desktop) secara aman untuk SSR.
 */
export function isWebSerialSupported(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  const nav = navigator as NavigatorWithSerial;
  return Boolean(nav.serial && typeof nav.serial.requestPort === 'function');
}

/**
 * Mengurai string keluaran serial timbangan hewan digital ke angka desimal kilogram (`kg`).
 * Mendukung pola standar RS-232/USB seperti:
 * - `ST,GS,+  4.85kg` / `US,NT,+004.85 kg`
 * - `WT: 4.85 kg` / `4,85 kg`
 * - `4850 g` (dikonversi otomatis ke `4.85` kg)
 * - `10.50 lb` (dikonversi otomatis ke `kg`)
 */
export function parseWeightReadingFromStream(raw: string): number | null {
  const normalized = raw.replace(/\r/g, '\n');
  const lines = normalized
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i]!;
    const unitMatch = line.match(/[+-]?\s*(\d{1,5}(?:[.,]\d{1,3})?)\s*(kg|kgs|g|gr|gm|lb|lbs)\b/i);
    if (unitMatch) {
      const numeric = Number(unitMatch[1]!.replace(',', '.'));
      const unit = unitMatch[2]!.toLowerCase();
      if (!Number.isFinite(numeric) || numeric <= 0) continue;

      let kg = numeric;
      if (unit === 'g' || unit === 'gr' || unit === 'gm') {
        kg = numeric / 1000;
      } else if (unit === 'lb' || unit === 'lbs') {
        kg = numeric * 0.45359237;
      }

      if (kg > 0 && kg <= 500) {
        return Math.round(kg * 100) / 100;
      }
    }

    const bareMatch = line.match(/(?:^|[,:\s+])(\d{1,3}\.\d{1,3})(?:\s|$)/);
    if (bareMatch) {
      const numeric = Number(bareMatch[1]);
      if (Number.isFinite(numeric) && numeric > 0 && numeric <= 500) {
        return Math.round(numeric * 100) / 100;
      }
    }
  }

  return null;
}

/**
 * Membaca satu angka berat (`kg`) dari timbangan hewan digital melalui WebSerial API.
 * Menangani pembatalan dialog port, timeout, dan penutupan koneksi port secara bersih.
 */
export async function readWeightFromWebSerial(options?: {
  baudRate?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
}): Promise<WebSerialWeightReading> {
  if (!isWebSerialSupported()) {
    throw new HardwareClientError(
      'UNSUPPORTED',
      'Browser ini belum mendukung WebSerial. Gunakan Google Chrome atau Microsoft Edge desktop untuk membaca timbangan USB/Serial.',
    );
  }

  const baudRate = options?.baudRate && options.baudRate > 0 ? options.baudRate : 9600;
  const timeoutMs = options?.timeoutMs && options.timeoutMs > 0 ? options.timeoutMs : 12_000;
  const serial = (navigator as NavigatorWithSerial).serial!;

  let port: WebSerialPort;
  try {
    port = await serial.requestPort();
  } catch (err) {
    const domErr = err as { name?: string; message?: string };
    if (domErr?.name === 'NotFoundError' || domErr?.name === 'AbortError') {
      throw new HardwareClientError(
        'CANCELLED',
        'Pemilihan port timbangan dibatalkan. Klik tombol kembali bila siap membaca berat.',
      );
    }
    throw new HardwareClientError(
      'OPEN_FAILED',
      domErr?.message || 'Gagal meminta akses port serial timbangan dari browser.',
    );
  }

  try {
    await port.open({ baudRate });
  } catch (err) {
    const domErr = err as { message?: string };
    throw new HardwareClientError(
      'OPEN_FAILED',
      `Gagal membuka port serial (${baudRate} bps). Pastikan timbangan tidak sedang dipakai aplikasi lain.${domErr?.message ? ` (${domErr.message})` : ''}`,
    );
  }

  if (!port.readable) {
    try {
      await port.close();
    } catch {
      // Abaikan galat penutupan
    }
    throw new HardwareClientError(
      'READ_FAILED',
      'Port serial terbuka tetapi tidak menyediakan aliran data baca dari timbangan.',
    );
  }

  const reader = port.readable.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let timedOut = false;
  let aborted = false;

  const timer = window.setTimeout(() => {
    timedOut = true;
    void reader.cancel().catch(() => undefined);
  }, timeoutMs);

  const onAbort = () => {
    aborted = true;
    void reader.cancel().catch(() => undefined);
  };
  options?.signal?.addEventListener('abort', onAbort, { once: true });

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        buffer += decoder.decode(value, { stream: true });
        if (buffer.length > 2048) {
          buffer = buffer.slice(-1024);
        }
        const parsed = parseWeightReadingFromStream(buffer);
        if (parsed !== null) {
          const lines = buffer
            .replace(/\r/g, '\n')
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean);
          const rawLine = lines[lines.length - 1] ?? buffer.trim();
          return {
            weightKg: parsed,
            formattedKg: parsed.toFixed(2),
            rawLine,
          };
        }
      }
    }

    if (aborted) {
      throw new HardwareClientError('CANCELLED', 'Pembacaan timbangan dibatalkan.');
    }
    if (timedOut) {
      throw new HardwareClientError(
        'TIMEOUT',
        'Waktu tunggu habis tanpa data berat yang stabil. Pastikan hewan sudah berada di atas timbangan dan baud rate sesuai.',
      );
    }
    throw new HardwareClientError(
      'READ_FAILED',
      'Koneksi serial tertutup sebelum angka berat terbaca.',
    );
  } finally {
    window.clearTimeout(timer);
    options?.signal?.removeEventListener('abort', onAbort);
    try {
      await reader.cancel();
    } catch {
      // Abaikan jika stream sudah berhenti
    }
    try {
      reader.releaseLock();
    } catch {
      // Abaikan jika lock sudah lepas
    }
    try {
      await port.close();
    } catch {
      // Abaikan jika port sudah tertutup
    }
  }
}

/**
 * Mengecek kesehatan layanan pendamping Pawsnora Local Device Bridge pada PC kasir/klinik.
 */
export async function checkLocalDeviceBridgeHealth(
  bridgeBaseUrl: string = DEFAULT_LOCAL_BRIDGE_URL,
  timeoutMs = 2500,
): Promise<LocalBridgeHealthResult> {
  const baseUrl = normalizeBridgeBaseUrl(bridgeBaseUrl);
  const checkedAt = new Date().toISOString();

  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return {
      reachable: false,
      baseUrl,
      checkedAt,
      error: 'Pengecekan Bridge lokal hanya tersedia di browser.',
    };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${baseUrl}/health`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) {
      return {
        reachable: false,
        baseUrl,
        checkedAt,
        error: `Bridge merespons status HTTP ${res.status}.`,
      };
    }
    const json = (await res.json()) as {
      ok?: boolean;
      service?: string;
      version?: string;
      host?: string;
      hl7_port?: number;
      cloud_configured?: boolean;
    };
    return {
      reachable: Boolean(json.ok),
      baseUrl,
      checkedAt,
      service: json.service,
      version: json.version,
      host: json.host,
      hl7Port: typeof json.hl7_port === 'number' ? json.hl7_port : undefined,
      cloudConfigured: Boolean(json.cloud_configured),
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      reachable: false,
      baseUrl,
      checkedAt,
      error: isAbort
        ? 'Bridge lokal tidak merespons dalam batas waktu.'
        : 'Layanan Pawsnora Local Device Bridge tidak terdeteksi di PC ini.',
    };
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Fallback cetak struk uji thermal 58mm / 80mm melalui dialog cetak browser.
 */
export function printThermalTestViaBrowser(params: {
  lines: string[];
  paperWidthMm?: 58 | 80;
  title?: string;
}): void {
  const preset = params.paperWidthMm === 58 ? 'thermal-58' : 'thermal-80';
  const safeBody = params.lines.map((line) => escapeHtml(line)).join('\n');
  openPrintDocument({
    title: params.title ?? 'Uji Cetak Struk Thermal',
    preset,
    bodyHtml: `<pre style="margin:0;white-space:pre-wrap;font-family:ui-monospace,Menlo,monospace;font-size:inherit;line-height:1.35;">${safeBody}</pre>`,
  });
}

/**
 * Fallback cetak label etiket obat / tabung lab melalui dialog cetak browser.
 */
export function printLabelTestViaBrowser(params: {
  title?: string;
  heading?: string;
  subtitle?: string;
  lines: string[];
  barcodeText?: string;
}): void {
  const detailHtml = params.lines
    .map((line) => `<p style="margin:2px 0;font-size:9.5px;">${escapeHtml(line)}</p>`)
    .join('');
  const barcodeHtml = params.barcodeText
    ? `<div style="margin-top:6px;padding-top:4px;border-top:1px dashed #666;text-align:center;font-family:ui-monospace,Menlo,monospace;font-size:10px;letter-spacing:0.16em;font-weight:700;">|||| || ||| | ||||<br/>${escapeHtml(params.barcodeText)}</div>`
    : '';

  openPrintDocument({
    title: params.title ?? 'Uji Cetak Label Etiket',
    preset: 'label-drug',
    bodyHtml: `
      <div class="hdr">
        <h1>${escapeHtml(params.heading ?? 'ETIKET UJI PAWSNORA')}</h1>
        ${params.subtitle ? `<p>${escapeHtml(params.subtitle)}</p>` : ''}
      </div>
      ${detailHtml}
      ${barcodeHtml}
    `,
  });
}

/**
 * Mengirim perintah cetak struk ESC/POS langsung ke Pawsnora Local Device Bridge (`127.0.0.1:18920/print/escpos`),
 * dengan fallback otomatis ke cetak struk thermal 58/80mm browser bila Bridge tidak tersedia.
 */
export async function sendEscPosTestPrintToLocalBridge(params: {
  bridgeBaseUrl?: string;
  host?: string;
  port?: number;
  lines: string[];
  cutPaper?: boolean;
  kickCashDrawer?: boolean;
  deviceCode?: string;
  paperWidthMm?: 58 | 80;
  fallbackTitle?: string;
  allowBrowserFallback?: boolean;
}): Promise<LocalBridgePrintResult> {
  const baseUrl = normalizeBridgeBaseUrl(params.bridgeBaseUrl);
  const allowFallback = params.allowBrowserFallback !== false;

  if (params.host && params.host.trim()) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    try {
      const res = await fetch(`${baseUrl}/print/escpos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          host: params.host.trim(),
          port: params.port ?? 9100,
          lines: params.lines,
          cutPaper: params.cutPaper ?? true,
          kickCashDrawer: Boolean(params.kickCashDrawer),
          deviceCode: params.deviceCode,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        bytesSent?: number;
        error?: string;
      };
      if (res.ok && json.ok) {
        return {
          ok: true,
          mode: 'LOCAL_BRIDGE',
          bytesSent: json.bytesSent,
          message: `Struk ESC/POS berhasil dikirim ke printer LAN ${params.host}:${params.port ?? 9100}${params.kickCashDrawer ? ' beserta sinyal buka laci kasir.' : '.'}`,
        };
      }
      if (!allowFallback) {
        return {
          ok: false,
          mode: 'LOCAL_BRIDGE',
          message: json.error || `Bridge menolak cetak (HTTP ${res.status}).`,
        };
      }
    } catch {
      if (!allowFallback) {
        return {
          ok: false,
          mode: 'LOCAL_BRIDGE',
          message: 'Bridge lokal tidak dapat dihubungi pada PC ini.',
        };
      }
    } finally {
      window.clearTimeout(timer);
    }
  }

  if (allowFallback) {
    printThermalTestViaBrowser({
      lines: params.lines,
      paperWidthMm: params.paperWidthMm ?? 80,
      title: params.fallbackTitle ?? 'Uji Cetak Struk Thermal',
    });
    return {
      ok: true,
      mode: 'BROWSER_FALLBACK',
      message: params.host
        ? `Bridge lokal belum aktif di PC ini — dialihkan ke dialog cetak thermal ${params.paperWidthMm ?? 80}mm browser.`
        : `Dialog cetak thermal ${params.paperWidthMm ?? 80}mm browser dibuka.`,
    };
  }

  return {
    ok: false,
    mode: 'LOCAL_BRIDGE',
    message: 'Alamat IP printer LAN belum diisi.',
  };
}

/**
 * Mengirim perintah cetak label mentah ZPL/TSPL ke Pawsnora Local Device Bridge (`127.0.0.1:18920/print/raw-label`),
 * dengan fallback otomatis ke cetak label browser bila Bridge tidak tersedia.
 */
export async function sendLabelToLocalBridge(params: {
  bridgeBaseUrl?: string;
  host?: string;
  port?: number;
  rawCommand: string;
  deviceCode?: string;
  fallbackLabel?: {
    title?: string;
    heading?: string;
    subtitle?: string;
    lines: string[];
    barcodeText?: string;
  };
  allowBrowserFallback?: boolean;
}): Promise<LocalBridgePrintResult> {
  const baseUrl = normalizeBridgeBaseUrl(params.bridgeBaseUrl);
  const allowFallback = params.allowBrowserFallback !== false;

  if (params.host && params.host.trim()) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    try {
      const res = await fetch(`${baseUrl}/print/raw-label`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          host: params.host.trim(),
          port: params.port ?? 9100,
          rawCommand: params.rawCommand,
          deviceCode: params.deviceCode,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        bytesSent?: number;
        error?: string;
      };
      if (res.ok && json.ok) {
        return {
          ok: true,
          mode: 'LOCAL_BRIDGE',
          bytesSent: json.bytesSent,
          message: `Perintah label berhasil dikirim ke printer LAN ${params.host}:${params.port ?? 9100}.`,
        };
      }
      if (!allowFallback) {
        return {
          ok: false,
          mode: 'LOCAL_BRIDGE',
          message: json.error || `Bridge menolak cetak label (HTTP ${res.status}).`,
        };
      }
    } catch {
      if (!allowFallback) {
        return {
          ok: false,
          mode: 'LOCAL_BRIDGE',
          message: 'Bridge lokal tidak dapat dihubungi pada PC ini.',
        };
      }
    } finally {
      window.clearTimeout(timer);
    }
  }

  if (allowFallback) {
    printLabelTestViaBrowser(
      params.fallbackLabel ?? {
        title: 'Uji Cetak Label Etiket',
        heading: 'ETIKET UJI PAWSNORA',
        lines: ['Perangkat: Printer Label Cabang', 'Status: Siap cetak etiket obat & tabung lab'],
        barcodeText: params.deviceCode ?? 'LBL-TEST-001',
      },
    );
    return {
      ok: true,
      mode: 'BROWSER_FALLBACK',
      message: params.host
        ? 'Bridge lokal belum aktif di PC ini — dialihkan ke dialog cetak label browser.'
        : 'Dialog cetak label browser dibuka.',
    };
  }

  return {
    ok: false,
    mode: 'LOCAL_BRIDGE',
    message: 'Alamat IP printer label LAN belum diisi.',
  };
}
