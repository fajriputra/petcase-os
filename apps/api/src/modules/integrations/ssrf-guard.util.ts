import { HttpStatus } from '@nestjs/common';
import dns from 'node:dns/promises';
import net from 'node:net';
import { DomainException } from '../../common/exceptions/domain.exception';

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) {
    return true;
  }
  const [a, b] = parts as [number, number, number, number];
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function isPrivateOrReservedIpv6(rawIp: string): boolean {
  const ip = rawIp.toLowerCase().replace(/^\[|\]$/g, '');
  if (ip === '::1' || ip === '::' || ip === '0:0:0:0:0:0:0:1') return true;
  if (ip.startsWith('fc') || ip.startsWith('fd')) return true; // fc00::/7 ULA
  if (
    ip.startsWith('fe8') ||
    ip.startsWith('fe9') ||
    ip.startsWith('fea') ||
    ip.startsWith('feb')
  ) {
    return true; // fe80::/10 link-local
  }
  if (ip.startsWith('::ffff:')) {
    const mapped = ip.slice('::ffff:'.length);
    if (net.isIPv4(mapped)) return isPrivateOrReservedIpv4(mapped);
    return true;
  }
  return false;
}

/**
 * Validasi ketat anti-SSRF untuk URL Webhook Keluar (ADR-0013):
 * - Wajib skema `https:` (menolak http:, file:, ftp:, dll)
 * - Menolak kredensial tertanam (user:pass@host)
 * - Menolak localhost, *.local, *.internal, IP privat/loopback/metadata IPv4 & IPv6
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
      message: 'Alamat IPv6 privat atau loopback diblokir oleh kebijakan anti-SSRF.',
    });
  }

  return parsed.toString();
}

/**
 * Validasi anti-SSRF lengkap dengan resolusi DNS (mencegah DNS rebinding / nip.io ke IP privat / EC2 IMDS 169.254.169.254).
 * Wajib dipanggil tepat sebelum eksekusi HTTP outbound pada worker webhook.
 */
export async function assertSafeWebhookUrlWithDns(rawUrl: string): Promise<string> {
  const safeUrl = assertSafeWebhookUrl(rawUrl);
  const parsed = new URL(safeUrl);
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');

  if (net.isIP(host)) {
    return safeUrl;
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
    if (
      (net.isIPv4(ip) && isPrivateOrReservedIpv4(ip)) ||
      (net.isIPv6(ip) && isPrivateOrReservedIpv6(ip))
    ) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'WEBHOOK_URL_BLOCKED_SSRF',
        message: 'Host tujuan webhook mengarah ke alamat IP internal/privat dan diblokir oleh kebijakan anti-SSRF.',
      });
    }
  }

  return safeUrl;
}
