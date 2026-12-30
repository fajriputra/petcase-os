import net from 'node:net';

// Hapus seluruh byte kontrol ASCII (termasuk ESC 0x1b, GS 0x1d, DLE 0x10, NUL 0x00, CR 0x0d, DEL 0x7f)
// agar teks baris struk tidak pernah dapat menginjeksi perintah ESC/POS seperti buka laci kasir.
const CONTROL_BYTES_RE = /[\x00-\x08\x0b-\x1f\x7f]/g;
const MAX_RECEIPT_LINES = 200;
const MAX_RECEIPT_LINE_CHARS = 512;

/**
 * Encoder perintah ESC/POS standar (Epson TM-T82, Star, Xprinter, Rongta 58/80mm)
 * dan sinyal pembuka laci kasir RJ-11 (ESC p 0 25 250).
 */
export function buildEscPosReceiptBuffer({
  lines = [],
  cutPaper = true,
  kickCashDrawer = false,
} = {}) {
  const safeLines = Array.isArray(lines) ? lines.slice(0, MAX_RECEIPT_LINES) : [];
  const chunks = [];
  // ESC @ (Initialize printer)
  chunks.push(Buffer.from([0x1b, 0x40]));

  for (const line of safeLines) {
    const cleanLine = String(line ?? '')
      .replace(CONTROL_BYTES_RE, '')
      .slice(0, MAX_RECEIPT_LINE_CHARS);
    chunks.push(Buffer.from(`${cleanLine}\n`, 'utf8'));
  }

  // Feed 4 lines
  chunks.push(Buffer.from([0x1b, 0x64, 0x04]));

  if (cutPaper) {
    // GS V 66 0 (Partial cut)
    chunks.push(Buffer.from([0x1d, 0x56, 0x42, 0x00]));
  }

  if (kickCashDrawer) {
    // ESC p 0 25 250 (Kick cash drawer pin 2)
    chunks.push(Buffer.from([0x1b, 0x70, 0x00, 0x19, 0xfa]));
  }

  return Buffer.concat(chunks);
}

/**
 * Kirim buffer mentah (ESC/POS atau ZPL/TSPL) ke printer LAN TCP (umumnya port 9100).
 */
export function sendRawTcpPrint({ host, port = 9100, payload, timeoutMs = 5000 }) {
  return new Promise((resolve, reject) => {
    const socket = new net.Socket();
    let settled = false;

    const finish = (err) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      if (err) reject(err);
      else resolve({ bytesSent: payload.length });
    };

    socket.setTimeout(timeoutMs);
    socket.once('timeout', () => finish(new Error(`Timeout koneksi ke printer ${host}:${port}`)));
    socket.once('error', (err) => finish(err));
    socket.connect(port, host, () => {
      socket.write(payload, (writeErr) => {
        if (writeErr) {
          finish(writeErr);
          return;
        }
        socket.end(() => finish(null));
      });
    });
  });
}
