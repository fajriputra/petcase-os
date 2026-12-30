import crypto from 'node:crypto';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import { buildEscPosReceiptBuffer, sendRawTcpPrint } from './escpos.mjs';
import { startHl7MllpServer } from './hl7-listener.mjs';

const API_BASE_URL = (process.env.PAWSNORA_API_BASE_URL || 'http://localhost:3001/api/v1').replace(/\/+$/, '');
const ORG_ID = (process.env.PAWSNORA_ORG_ID || '').trim();
const BRIDGE_TOKEN = (process.env.PAWSNORA_BRIDGE_TOKEN || '').trim();
const BRIDGE_LOCAL_SECRET = (process.env.BRIDGE_LOCAL_SECRET || '').trim();
const LOCAL_HTTP_PORT = Number(process.env.BRIDGE_LOCAL_HTTP_PORT || 18920);
const HL7_PORT = Number(process.env.BRIDGE_HL7_PORT || 2575);
const HEARTBEAT_INTERVAL_MS = Number(process.env.BRIDGE_HEARTBEAT_MS || 45_000);
const ALLOW_LOOPBACK_PRINTER = process.env.BRIDGE_ALLOW_LOOPBACK_PRINTER === 'true';
const BRIDGE_VERSION = '1.0.0';

const ALLOWED_PRINTER_PORTS = new Set(
  (process.env.BRIDGE_ALLOWED_PRINTER_PORTS || '9100,9101,9102')
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((p) => Number.isInteger(p) && p >= 1 && p <= 65535),
);
if (ALLOWED_PRINTER_PORTS.size === 0) {
  ALLOWED_PRINTER_PORTS.add(9100);
}

class BridgeHttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

async function postCloudBridge(path, body) {
  if (!ORG_ID || !BRIDGE_TOKEN) {
    console.warn(`[BRIDGE] PAWSNORA_ORG_ID / PAWSNORA_BRIDGE_TOKEN belum diisi; melewati ${path}`);
    return null;
  }
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Organization-Id': ORG_ID,
      'X-Bridge-Token': BRIDGE_TOKEN,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
  }
  return res.json().catch(() => ({}));
}

function parseJsonBody(req, maxBytes = 1024 * 1024) {
  const declaredLen = Number(req.headers['content-length']);
  if (Number.isFinite(declaredLen) && declaredLen > maxBytes) {
    return Promise.reject(new BridgeHttpError(413, 'Payload terlalu besar'));
  }

  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let settled = false;

    const finish = (err, value) => {
      if (settled) return;
      settled = true;
      if (err) reject(err);
      else resolve(value);
    };

    req.on('data', (c) => {
      if (settled) return;
      size += c.length;
      if (size > maxBytes) {
        req.pause();
        finish(new BridgeHttpError(413, 'Payload terlalu besar'));
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (settled) return;
      try {
        finish(null, chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
      } catch {
        finish(new BridgeHttpError(400, 'Body JSON tidak valid'));
      }
    });
    req.on('error', (err) => finish(err));
    req.on('aborted', () => finish(new BridgeHttpError(400, 'Permintaan dibatalkan oleh klien')));
  });
}

const DEFAULT_BRIDGE_ORIGINS =
  process.env.NODE_ENV === 'production'
    ? 'https://pawsnora.com,https://www.pawsnora.com'
    : 'https://pawsnora.com,https://www.pawsnora.com,http://localhost:3000,http://localhost:3090,http://127.0.0.1:3000,http://127.0.0.1:3090';

const ALLOWED_BRIDGE_ORIGINS = new Set(
  (process.env.BRIDGE_ALLOWED_ORIGINS || DEFAULT_BRIDGE_ORIGINS)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
);

function isAllowedLocalHostHeader(hostHeader) {
  if (typeof hostHeader !== 'string' || !hostHeader.trim()) return false;
  const normalized = hostHeader.trim().toLowerCase();
  const match = normalized.match(/^(127\.0\.0\.1|localhost|\[::1\])(?::(\d{1,5}))?$/);
  if (!match) return false;
  if (match[2] !== undefined) {
    const port = Number(match[2]);
    if (!Number.isInteger(port) || port < 1 || port > 65535) return false;
  }
  return true;
}

function isValidLocalSecret(req) {
  if (!BRIDGE_LOCAL_SECRET) return true;
  const headerVal = req.headers['x-bridge-local-secret'];
  const provided = Array.isArray(headerVal) ? headerVal[0] : headerVal;
  if (typeof provided !== 'string' || !provided.trim()) return false;
  const expectedBuf = Buffer.from(BRIDGE_LOCAL_SECRET, 'utf8');
  const providedBuf = Buffer.from(provided.trim(), 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

function isPrivateLanHost(host) {
  const h = String(host || '').trim();
  if (!net.isIPv4(h)) return false;
  const [a, b] = h.split('.').map(Number);
  if (a === 10) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (ALLOW_LOOPBACK_PRINTER && h === '127.0.0.1') return true;
  return false;
}

function parseAllowedPrinterPort(rawPort) {
  const p = rawPort === undefined || rawPort === null ? 9100 : Number(rawPort);
  if (!Number.isInteger(p) || p < 1 || p > 65535 || !ALLOWED_PRINTER_PORTS.has(p)) {
    return null;
  }
  return p;
}

/**
 * Server HTTP lokal (127.0.0.1:18920) yang dipanggil oleh browser POS/Farmasi pada PC kasir yang sama
 * untuk silent print ESC/POS, kick cash drawer, cetak ZPL/TSPL, dan webhook lokal Orthanc DICOM.
 */
const httpServer = http.createServer(async (req, res) => {
  // Blokir serangan DNS rebinding dengan memvalidasi header Host secara ketat
  if (!isAllowedLocalHostHeader(req.headers.host)) {
    res.writeHead(403, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'Header Host tidak diizinkan mengakses Local Device Bridge.' }));
    return;
  }

  const origin = req.headers.origin;
  if (origin) {
    if (!ALLOWED_BRIDGE_ORIGINS.has(origin)) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: 'Origin tidak diizinkan mengakses Local Device Bridge.' }));
      return;
    }
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Bridge-Local-Secret');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === 'POST' && !isValidLocalSecret(req)) {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'Header X-Bridge-Local-Secret tidak valid.' }));
    return;
  }

  try {
    if (req.method === 'GET' && req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          ok: true,
          service: 'pawsnora-device-bridge',
          version: BRIDGE_VERSION,
          host: os.hostname(),
          hl7_port: HL7_PORT,
          cloud_configured: Boolean(ORG_ID && BRIDGE_TOKEN),
          local_secret_required: Boolean(BRIDGE_LOCAL_SECRET),
        }),
      );
      return;
    }

    if (req.method === 'POST' && req.url === '/print/escpos') {
      const body = await parseJsonBody(req);
      const { host, port = 9100, lines = [], cutPaper = true, kickCashDrawer = false, deviceCode } = body;
      if (!host || !isPrivateLanHost(host)) {
        res.writeHead(422, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            ok: false,
            error: 'host printer harus berupa alamat IPv4 LAN privat RFC1918 (10.x / 172.16-31.x / 192.168.x).',
          }),
        );
        return;
      }
      const safePort = parseAllowedPrinterPort(port);
      if (safePort === null) {
        res.writeHead(422, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            ok: false,
            error: `port printer tidak diizinkan (hanya port dalam allowlist: ${[...ALLOWED_PRINTER_PORTS].join(', ')}).`,
          }),
        );
        return;
      }
      const payload = buildEscPosReceiptBuffer({ lines, cutPaper, kickCashDrawer });
      await sendRawTcpPrint({ host: String(host).trim(), port: safePort, payload });
      if (deviceCode) {
        void postCloudBridge('/hardware/bridge/events', {
          device_code: String(deviceCode).trim().slice(0, 32),
          event_type: 'PRINT_JOB',
          status: 'SUCCESS',
          payload_summary: `Struk ESC/POS dicetak ke ${String(host).trim()}:${safePort}${kickCashDrawer ? ' + laci kasir' : ''}`.slice(0, 400),
        }).catch(() => undefined);
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, bytesSent: payload.length }));
      return;
    }

    if (req.method === 'POST' && req.url === '/print/raw-label') {
      const body = await parseJsonBody(req);
      const { host, port = 9100, rawCommand, deviceCode } = body;
      if (!host || !isPrivateLanHost(host) || typeof rawCommand !== 'string' || !rawCommand.trim()) {
        res.writeHead(422, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            ok: false,
            error: 'host IPv4 LAN privat RFC1918 dan rawCommand (ZPL/TSPL) wajib diisi.',
          }),
        );
        return;
      }
      const safePort = parseAllowedPrinterPort(port);
      if (safePort === null) {
        res.writeHead(422, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            ok: false,
            error: `port printer tidak diizinkan (hanya port dalam allowlist: ${[...ALLOWED_PRINTER_PORTS].join(', ')}).`,
          }),
        );
        return;
      }
      const payload = Buffer.from(rawCommand, 'utf8');
      await sendRawTcpPrint({ host: String(host).trim(), port: safePort, payload });
      if (deviceCode) {
        void postCloudBridge('/hardware/bridge/events', {
          device_code: String(deviceCode).trim().slice(0, 32),
          event_type: 'PRINT_JOB',
          status: 'SUCCESS',
          payload_summary: `Label ZPL/TSPL dicetak ke ${String(host).trim()}:${safePort}`.slice(0, 400),
        }).catch(() => undefined);
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, bytesSent: payload.length }));
      return;
    }

    if (req.method === 'POST' && req.url === '/dicom/study-webhook') {
      const body = await parseJsonBody(req);
      const deviceCode = String(body.deviceCode || process.env.BRIDGE_DEFAULT_DICOM_CODE || 'RAD-USG-001')
        .trim()
        .slice(0, 32);
      const studySummary = `Studi DICOM diterima: ${String(body.modality || 'USG/X-Ray')} pasien ${String(body.patientName || '-')} (StudyUID: ${String(body.studyInstanceUid || '-')})`.slice(
        0,
        400,
      );
      await postCloudBridge('/hardware/bridge/events', {
        device_code: deviceCode,
        event_type: 'DICOM_INGEST',
        status: 'SUCCESS',
        payload_summary: studySummary,
      });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, summary: studySummary }));
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'Endpoint tidak ditemukan.' }));
  } catch (err) {
    if (res.headersSent || res.writableEnded || res.destroyed) return;
    const statusCode =
      typeof err?.statusCode === 'number' && err.statusCode >= 400 && err.statusCode < 600
        ? err.statusCode
        : 500;
    const headers =
      statusCode === 413
        ? { 'Content-Type': 'application/json', Connection: 'close' }
        : { 'Content-Type': 'application/json' };
    res.writeHead(statusCode, headers);
    res.end(JSON.stringify({ ok: false, error: err?.message || 'Kesalahan internal bridge' }), () => {
      if (statusCode === 413 && !req.destroyed) {
        req.destroy();
      }
    });
  }
});

httpServer.listen(LOCAL_HTTP_PORT, '127.0.0.1', () => {
  console.log(`[BRIDGE] Pawsnora Local Device Bridge v${BRIDGE_VERSION} aktif di http://127.0.0.1:${LOCAL_HTTP_PORT}`);
});

startHl7MllpServer({
  port: HL7_PORT,
  onMessage: async (hl7Text, remoteIp) => {
    const deviceCode = String(process.env.BRIDGE_DEFAULT_HL7_CODE || 'LAB-HEM-001').trim().slice(0, 32);
    console.log(`[HL7] Menerima frame ${hl7Text.length} byte dari ${remoteIp}`);
    await postCloudBridge('/hardware/bridge/events', {
      device_code: deviceCode,
      event_type: 'HL7_INGEST',
      status: 'SUCCESS',
      payload_summary: `Frame HL7 (${hl7Text.length} byte) diterima dari ${remoteIp}`.slice(0, 400),
    });
  },
});

async function sendHeartbeat() {
  try {
    await postCloudBridge('/hardware/bridge/heartbeat', {
      bridge_version: BRIDGE_VERSION,
      bridge_host: os.hostname(),
      devices: [],
    });
  } catch (err) {
    console.warn('[BRIDGE] Heartbeat gagal:', err?.message || err);
  }
}

void sendHeartbeat();
setInterval(() => void sendHeartbeat(), HEARTBEAT_INTERVAL_MS);
