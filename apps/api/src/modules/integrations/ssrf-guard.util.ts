import { HttpStatus } from '@nestjs/common';
import dns from 'node:dns/promises';
import https from 'node:https';
import net from 'node:net';
import { DomainException } from '../../common/exceptions/domain.exception';

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) {
    return true;
  }
  const [a, b, c] = parts as [number, number, number, number];
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24 IETF protocol assignments
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmarking
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function expandIpv6ToHextets(rawIp: string): number[] | null {
  const cleaned = rawIp
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .split('%')[0]!;

  if (!cleaned) return null;

  let normalized = cleaned;
  const lastColon = cleaned.lastIndexOf(':');
  if (lastColon !== -1) {
    const tail = cleaned.slice(lastColon + 1);
    if (tail.includes('.')) {
      if (!net.isIPv4(tail)) return null;
      const octets = tail.split('.').map(Number);
      const hi = ((octets[0]! << 8) | octets[1]!).toString(16);
      const lo = ((octets[2]! << 8) | octets[3]!).toString(16);
      normalized = `${cleaned.slice(0, lastColon + 1)}${hi}:${lo}`;
    }
  }

  const halves = normalized.split('::');
  if (halves.length > 2) return null;

  const parsePart = (part: string): number[] | null => {
    if (!part) return [];
    const segs = part.split(':');
    const nums: number[] = [];
    for (const seg of segs) {
      if (!/^[0-9a-f]{1,4}$/.test(seg)) return null;
      nums.push(parseInt(seg, 16));
    }
    return nums;
  };

  if (halves.length === 1) {
    const full = parsePart(halves[0]!);
    return full && full.length === 8 ? full : null;
  }

  const left = parsePart(halves[0]!);
  const right = parsePart(halves[1]!);
  if (!left || !right) return null;
  const missing = 8 - (left.length + right.length);
  if (missing < 1) return null;

  return [...left, ...Array<number>(missing).fill(0), ...right];
}

function isPrivateOrReservedIpv6(rawIp: string): boolean {
  const hextets = expandIpv6ToHextets(rawIp);
  if (!hextets) return true; // Fail-closed on unparseable IPv6

  const [h0, h1, h2, h3, h4, h5, h6, h7] = hextets as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];

  // Unspecified :: and loopback ::1
  if (h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0) {
    if (h6 === 0 && (h7 === 0 || h7 === 1)) return true;
    // Deprecated IPv4-compatible ::/96
    return true;
  }

  // IPv4-mapped ::ffff:0:0/96 (termasuk bentuk terurai 0:0:0:0:0:ffff:...)
  if (h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0xffff) {
    return true;
  }

  // IPv4-translated RFC 2765 SIIT ::ffff:0:0:0/96 (0:0:0:0:ffff:0:...)
  if (h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0xffff && h5 === 0) {
    return true;
  }

  // ULA fc00::/7
  if ((h0 & 0xfe00) === 0xfc00) return true;

  // Link-local fe80::/10 & deprecated site-local fec0::/10
  if ((h0 & 0xffc0) === 0xfe80 || (h0 & 0xffc0) === 0xfec0) return true;

  // Multicast ff00::/8
  if ((h0 & 0xff00) === 0xff00) return true;

  // NAT64 well-known 64:ff9b::/96 & local-use 64:ff9b:1::/48
  if (h0 === 0x0064 && h1 === 0xff9b) {
    if (h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0) return true;
    if (h2 === 0x0001) return true;
  }

  // Discard-Only 100::/64
  if (h0 === 0x0100 && h1 === 0 && h2 === 0 && h3 === 0) return true;

  // 6to4 2002::/16
  if (h0 === 0x2002) return true;

  // Teredo 2001::/32
  if (h0 === 0x2001 && h1 === 0x0000) return true;

  return false;
}

/**
 * Validasi ketat anti-SSRF untuk URL Webhook Keluar (ADR-0013):
 * - Wajib skema `https:` (menolak http:, file:, ftp:, dll)
 * - Menolak kredensial tertanam (user:pass@host)
 * - Menolak localhost, *.local, *.internal, IP privat/loopback/metadata/NAT64/6to4/discard IPv4 & IPv6
 */
export function assertSafeWebhookUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'BUSINESS_RULE_VIOLATION',
      subCode: 'WEBHOOK_URL_BLOCKED_SSRF',
      message: 'URL webhook tidak valid.',
    });
  }

  if (parsed.protocol !== 'https:') {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'BUSINESS_RULE_VIOLATION',
      subCode: 'WEBHOOK_URL_BLOCKED_SSRF',
      message: 'URL webhook wajib menggunakan protokol HTTPS (ADR-0013).',
    });
  }

  if (parsed.username || parsed.password) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'BUSINESS_RULE_VIOLATION',
      subCode: 'WEBHOOK_URL_BLOCKED_SSRF',
      message: 'URL webhook tidak boleh memuat kredensial autentikasi.',
    });
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'BUSINESS_RULE_VIOLATION',
      subCode: 'WEBHOOK_URL_BLOCKED_SSRF',
      message: 'Host lokal atau internal diblokir oleh kebijakan anti-SSRF (ADR-0013).',
    });
  }

  const ipVersion = net.isIP(host);
  if (ipVersion === 4 && isPrivateOrReservedIpv4(host)) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'BUSINESS_RULE_VIOLATION',
      subCode: 'WEBHOOK_URL_BLOCKED_SSRF',
      message: 'Alamat IPv4 privat, loopback, atau metadata diblokir oleh kebijakan anti-SSRF.',
    });
  }
  if (ipVersion === 6 && isPrivateOrReservedIpv6(host)) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'BUSINESS_RULE_VIOLATION',
      subCode: 'WEBHOOK_URL_BLOCKED_SSRF',
      message: 'Alamat IPv6 privat, tercadang, atau loopback diblokir oleh kebijakan anti-SSRF.',
    });
  }

  return parsed.toString();
}

export interface PinnedSafeFetchInit {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
}

export interface PinnedSafeFetchResponse {
  ok: boolean;
  status: number;
  statusText: string;
}

interface ResolvedSafeWebhookTarget {
  safeUrl: string;
  parsed: URL;
  host: string;
  pinned: {
    address: string;
    family: 4 | 6;
  };
}

async function resolveAndValidateWebhookTarget(rawUrl: string): Promise<ResolvedSafeWebhookTarget> {
  const safeUrl = assertSafeWebhookUrl(rawUrl);
  const parsed = new URL(safeUrl);
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');

  const literalIpVersion = net.isIP(host);
  if (literalIpVersion === 4 || literalIpVersion === 6) {
    return {
      safeUrl,
      parsed,
      host,
      pinned: { address: host, family: literalIpVersion },
    };
  }

  let resolved: { address: string; family: number }[];
  try {
    resolved = await dns.lookup(host, { all: true, verbatim: true });
  } catch {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'BUSINESS_RULE_VIOLATION',
      subCode: 'WEBHOOK_URL_BLOCKED_SSRF',
      message: 'Host tujuan webhook gagal diresolusi DNS.',
    });
  }

  if (resolved.length === 0) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'BUSINESS_RULE_VIOLATION',
      subCode: 'WEBHOOK_URL_BLOCKED_SSRF',
      message: 'Host tujuan webhook tidak memiliki alamat IP publik.',
    });
  }

  for (const record of resolved) {
    const ip = record.address;
    const ipVer = net.isIP(ip);
    if (
      ipVer === 0 ||
      (ipVer === 4 && isPrivateOrReservedIpv4(ip)) ||
      (ipVer === 6 && isPrivateOrReservedIpv6(ip))
    ) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'WEBHOOK_URL_BLOCKED_SSRF',
        message:
          'Host tujuan webhook mengarah ke alamat IP internal/privat dan diblokir oleh kebijakan anti-SSRF.',
      });
    }
  }

  const first = resolved[0]!;
  const family: 4 | 6 = net.isIPv6(first.address) ? 6 : 4;
  return {
    safeUrl,
    parsed,
    host,
    pinned: { address: first.address, family },
  };
}

/**
 * Validasi anti-SSRF lengkap dengan resolusi DNS (mencegah DNS rebinding / nip.io ke IP privat / EC2 IMDS 169.254.169.254).
 * Wajib dipanggil pada registrasi/pembaruan URL webhook.
 */
export async function assertSafeWebhookUrlWithDns(rawUrl: string): Promise<string> {
  const { safeUrl } = await resolveAndValidateWebhookTarget(rawUrl);
  return safeUrl;
}

/**
 * Mengirim permintaan HTTPS keluar dengan DNS tersemat (pinned DNS):
 * - Resolusi DNS dilakukan tepat sekali & seluruh alamat IP hasil resolusi divalidasi anti-SSRF
 * - Koneksi TLS langsung ke IP terverifikasi dengan SNI & verifikasi sertifikat ke hostname asli (menutup celah TOCTOU DNS rebinding)
 * - Redirect 3xx ditolak keras (setara `redirect: 'error'`)
 */
export async function safeFetchWithPinnedDns(
  urlStr: string,
  init: PinnedSafeFetchInit = {},
): Promise<PinnedSafeFetchResponse> {
  const { parsed, host, pinned } = await resolveAndValidateWebhookTarget(urlStr);
  const bodyBuf = init.body !== undefined ? Buffer.from(init.body, 'utf8') : null;
  const headers: Record<string, string | number> = { ...(init.headers ?? {}) };
  if (
    bodyBuf !== null &&
    !Object.keys(headers).some((key) => key.toLowerCase() === 'content-length')
  ) {
    headers['Content-Length'] = bodyBuf.byteLength;
  }

  const isIpHost = net.isIP(host) !== 0;
  const pinnedLookup: NonNullable<https.RequestOptions['lookup']> = (
    _hostname,
    options,
    callback,
  ) => {
    if (typeof options === 'object' && options?.all) {
      (
        callback as (
          err: NodeJS.ErrnoException | null,
          addresses: Array<{ address: string; family: number }>,
        ) => void
      )(null, [{ address: pinned.address, family: pinned.family }]);
      return;
    }
    (
      callback as (err: NodeJS.ErrnoException | null, address: string, family: number) => void
    )(null, pinned.address, pinned.family);
  };

  return new Promise<PinnedSafeFetchResponse>((resolve, reject) => {
    let settled = false;
    const finishResolve = (value: PinnedSafeFetchResponse) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const finishReject = (err: Error) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    const req = https.request(
      {
        protocol: 'https:',
        hostname: host,
        port: parsed.port ? Number(parsed.port) : 443,
        path: `${parsed.pathname}${parsed.search}`,
        method: init.method ?? 'POST',
        headers,
        agent: false,
        servername: isIpHost ? undefined : host,
        lookup: pinnedLookup,
        signal: init.timeoutMs ? AbortSignal.timeout(init.timeoutMs) : undefined,
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const statusText = res.statusMessage ?? '';
        res.destroy();
        if (status >= 300 && status < 400) {
          finishReject(new Error(`Redirect HTTP ${status} diblokir oleh kebijakan anti-SSRF.`));
          return;
        }
        finishResolve({
          ok: status >= 200 && status < 300,
          status,
          statusText,
        });
      },
    );

    req.on('error', (err) => {
      finishReject(err instanceof Error ? err : new Error(String(err)));
    });

    if (bodyBuf !== null) {
      req.end(bodyBuf);
    } else {
      req.end();
    }
  });
}
