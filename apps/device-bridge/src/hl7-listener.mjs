import net from 'node:net';

const VT = 0x0b; // MLLP Start Block
const FS = 0x1c; // MLLP End Block
const CR = 0x0d; // Carriage Return
const END_BLOCK = Buffer.from([FS, CR]);
const MAX_BUFFER_BYTES = 2 * 1024 * 1024;

function sanitizeAckField(raw, fallback) {
  const clean = String(raw ?? '')
    .replace(/[\x00-\x1f\x7f|^~\\&]/g, '')
    .trim()
    .slice(0, 64);
  return clean || fallback;
}

function normalizeRemoteIp(rawAddress) {
  const addr = String(rawAddress || '').trim();
  if (addr.startsWith('::ffff:')) {
    return addr.slice(7);
  }
  return addr;
}

function isPrivateLanOrLoopbackIp(ip) {
  if (ip === '127.0.0.1' || ip === '::1') return true;
  if (!net.isIPv4(ip)) return false;
  const [a, b] = ip.split('.').map(Number);
  if (a === 10) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  return false;
}

/**
 * Ekstrak Control ID (MSH-10) dari pesan HL7 v2 untuk membentuk ACK (AA/AE) standar.
 */
function buildHl7Ack(rawMessage, ackCode = 'AA', text = 'Diterima oleh Pawsnora Bridge') {
  const firstSegment = rawMessage.split(/\r\n|\r|\n/)[0] ?? '';
  const fields = firstSegment.split('|');
  const sendingApp = sanitizeAckField(fields[2], 'ANALYZER');
  const sendingFac = sanitizeAckField(fields[3], 'CLINIC');
  const msgCtrlId = sanitizeAckField(fields[9], '0');
  const ts = new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
  const ackBody = [
    `MSH|^~\\&|PAWSNORA_BRIDGE|LOCAL|${sendingApp}|${sendingFac}|${ts}||ACK^R01|ACK${msgCtrlId}|P|2.3`,
    `MSA|${ackCode}|${msgCtrlId}|${text}`,
  ].join('\r');
  return Buffer.concat([Buffer.from([VT]), Buffer.from(ackBody, 'utf8'), Buffer.from([FS, CR])]);
}

/**
 * Listener TCP MLLP HL7 v2 lokal untuk menerima hasil dari Hematology / Chemistry Analyzer
 * (mis. Mindray BC-2800Vet, IDEXX ProCyte, Fujifilm Dri-Chem) dan meneruskannya ke Pawsnora Cloud.
 */
export function startHl7MllpServer({
  port = 2575,
  onMessage,
  logger = console,
  maxConnections = 32,
  idleTimeoutMs = 60_000,
  allowedIps = process.env.BRIDGE_HL7_ALLOWED_IPS,
}) {
  const explicitAllowlist =
    typeof allowedIps === 'string' && allowedIps.trim()
      ? new Set(
          allowedIps
            .split(',')
            .map((ip) => normalizeRemoteIp(ip))
            .filter(Boolean),
        )
      : Array.isArray(allowedIps) && allowedIps.length > 0
        ? new Set(allowedIps.map((ip) => normalizeRemoteIp(ip)).filter(Boolean))
        : null;

  const activeSockets = new Set();

  const server = net.createServer((socket) => {
    const remoteIp = normalizeRemoteIp(socket.remoteAddress || '');

    // Pasang error handler segera agar TCP reset (ECONNRESET) tidak memicu uncaught exception
    socket.on('error', (err) => {
      logger.warn(`[HL7] Galat soket dari ${remoteIp || 'unknown'}:`, err?.message || err);
      if (!socket.destroyed) {
        socket.destroy();
      }
    });

    socket.on('close', () => {
      activeSockets.delete(socket);
    });

    // Enforce IP allowlist (default: hanya LAN privat RFC1918 + loopback)
    const ipAllowed = explicitAllowlist
      ? explicitAllowlist.has(remoteIp)
      : isPrivateLanOrLoopbackIp(remoteIp);
    if (!ipAllowed) {
      logger.warn(`[HL7] Menolak koneksi dari IP di luar allowlist: ${remoteIp || 'unknown'}`);
      socket.destroy();
      return;
    }

    if (activeSockets.size >= maxConnections) {
      logger.warn(`[HL7] Batas maksimum ${maxConnections} koneksi konkuren tercapai; menolak ${remoteIp}`);
      socket.destroy();
      return;
    }
    activeSockets.add(socket);

    socket.setTimeout(idleTimeoutMs);
    socket.on('timeout', () => {
      logger.warn(`[HL7] Koneksi idle melebihi ${idleTimeoutMs}ms dari ${remoteIp}; memutus soket.`);
      socket.destroy();
    });

    let buffer = Buffer.alloc(0);
    let queue = Promise.resolve();

    socket.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      // Batas 2 MB per frame HL7 untuk mencegah memory exhaustion
      if (buffer.length > MAX_BUFFER_BYTES) {
        logger.warn(`[HL7] Buffer melebihi 2 MB dari ${remoteIp}; memutus koneksi.`);
        socket.destroy();
        return;
      }

      while (true) {
        const startIdx = buffer.indexOf(VT);
        if (startIdx === -1) {
          // Tidak ada byte Start Block (VT) — buang byte sampah agar buffer tidak menumpuk
          buffer = Buffer.alloc(0);
          break;
        }
        if (startIdx > 0) {
          // Buang byte sampah sebelum MLLP Start Block (VT)
          buffer = buffer.subarray(startIdx);
        }

        const endIdx = buffer.indexOf(END_BLOCK, 1);
        if (endIdx === -1) {
          break;
        }

        const message = buffer.subarray(1, endIdx).toString('utf8').trim();
        buffer = buffer.subarray(endIdx + 2);

        if (!message) continue;

        queue = queue.then(async () => {
          if (socket.destroyed) return;
          try {
            await onMessage(message, remoteIp || 'lan');
            if (!socket.destroyed && socket.writable) {
              socket.write(buildHl7Ack(message, 'AA', 'Tersimpan ke Pawsnora Cloud'));
            }
          } catch (err) {
            logger.error('[HL7] Gagal meneruskan pesan ke Pawsnora:', err?.message || err);
            if (!socket.destroyed && socket.writable) {
              socket.write(buildHl7Ack(message, 'AE', 'Gagal sinkronisasi ke Pawsnora'));
            }
          }
        });
      }
    });
  });

  server.maxConnections = maxConnections;
  server.on('error', (err) => {
    logger.error('[HL7] Galat server MLLP:', err?.message || err);
  });

  server.listen(port, '0.0.0.0', () => {
    logger.log(`[HL7] MLLP Listener aktif pada TCP port ${port} (maks ${maxConnections} koneksi)`);
  });

  return server;
}
