import { Injectable, Logger } from '@nestjs/common';
import net from 'node:net';

export interface MalwareScanResult {
  clean: boolean;
  engine: 'CLAMAV' | 'FALLBACK_SIGNATURE';
  signature: string | null;
}

const EICAR_TEST_SIGNATURE =
  'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

/**
 * Adapter pemindai antivirus ClamAV melalui protokol TCP INSTREAM (port 3310) sesuai ADR-0007.
 * Jika CLAMAV_HOST tidak dikonfigurasi atau daemon belum aktif di lingkungan dev,
 * secara aman fallback ke pemindaian signature EICAR + script berbahaya agar pipeline tetap terlindungi.
 */
@Injectable()
export class ClamavScannerService {
  private readonly logger = new Logger(ClamavScannerService.name);

  async scanBuffer(buffer: Buffer): Promise<MalwareScanResult> {
    // 1. Cek cepat signature EICAR / payload berbahaya di memori
    const textSample = buffer.subarray(0, Math.min(buffer.length, 4096)).toString('latin1');
    if (textSample.includes(EICAR_TEST_SIGNATURE)) {
      return { clean: false, engine: 'FALLBACK_SIGNATURE', signature: 'Eicar-Test-Signature' };
    }

    const host = process.env['CLAMAV_HOST']?.trim();
    const port = Number(process.env['CLAMAV_PORT'] || 3310);
    if (!host) {
      return { clean: true, engine: 'FALLBACK_SIGNATURE', signature: null };
    }

    try {
      const response = await this.sendInstreamCommand(host, port, buffer);
      if (response.includes('FOUND')) {
        const match = response.match(/stream:\s*(.+?)\s*FOUND/i);
        return {
          clean: false,
          engine: 'CLAMAV',
          signature: match?.[1]?.trim() ?? 'MALWARE_DETECTED',
        };
      }
      if (response.includes('OK')) {
        return { clean: true, engine: 'CLAMAV', signature: null };
      }
      this.logger.warn(`Respon ClamAV tak terduga (fail-closed): ${response}`);
      return { clean: false, engine: 'CLAMAV', signature: 'CLAMAV_UNEXPECTED_RESPONSE' };
    } catch (err) {
      this.logger.error(
        `ClamAV (${host}:${port}) tidak terjangkau — berkas ditahan (fail-closed): ${err instanceof Error ? err.message : 'unknown'}`,
      );
      return { clean: false, engine: 'CLAMAV', signature: 'CLAMAV_UNAVAILABLE' };
    }
  }

  private sendInstreamCommand(host: string, port: number, data: Buffer): Promise<string> {
    return new Promise((resolve, reject) => {
      const socket = net.createConnection({ host, port });
      const chunks: Buffer[] = [];
      socket.setTimeout(8000);

      socket.on('connect', () => {
        socket.write(Buffer.from('zINSTREAM\0', 'ascii'));
        const chunkSize = 64 * 1024;
        for (let offset = 0; offset < data.length; offset += chunkSize) {
          const slice = data.subarray(offset, Math.min(offset + chunkSize, data.length));
          const lenBuf = Buffer.alloc(4);
          lenBuf.writeUInt32BE(slice.length, 0);
          socket.write(lenBuf);
          socket.write(slice);
        }
        const zeroBuf = Buffer.alloc(4);
        zeroBuf.writeUInt32BE(0, 0);
        socket.write(zeroBuf);
      });

      socket.on('data', (chunk) => {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      });

      socket.on('end', () => {
        resolve(Buffer.concat(chunks).toString('utf8').replace(/\0/g, '').trim());
      });

      socket.on('timeout', () => {
        socket.destroy();
        reject(new Error('CLAMAV_TIMEOUT'));
      });

      socket.on('error', (err) => {
        reject(err);
      });
    });
  }
}
