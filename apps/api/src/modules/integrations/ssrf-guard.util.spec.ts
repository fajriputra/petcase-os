import dns from 'node:dns/promises';
import { EventEmitter } from 'node:events';
import https from 'node:https';
import type { ClientRequest, IncomingMessage } from 'node:http';
import { DomainException } from '../../common/exceptions/domain.exception';
import { assertSafeWebhookUrl, safeFetchWithPinnedDns } from './ssrf-guard.util';

describe('ssrf-guard.util', () => {
  it('menerima URL HTTPS publik yang valid', () => {
    expect(assertSafeWebhookUrl('https://hooks.pawsnora.com/v1/events')).toBe(
      'https://hooks.pawsnora.com/v1/events',
    );
    expect(assertSafeWebhookUrl('https://[2606:4700:4700::1111]/webhook')).toBe(
      'https://[2606:4700:4700::1111]/webhook',
    );
  });

  it('menolak skema non-HTTPS di luar localhost/dev', () => {
    expect(() => assertSafeWebhookUrl('http://example.com/hook')).toThrow(DomainException);
    expect(() => assertSafeWebhookUrl('file:///etc/passwd')).toThrow(DomainException);
  });

  it('menolak IP privat, loopback, benchmarking, IETF reserved, dan AWS IMDS metadata endpoint', () => {
    const blocked = [
      'https://127.0.0.1/hook',
      'https://169.254.169.254/latest/meta-data/',
      'https://10.0.0.1/internal',
      'https://172.16.0.5/internal',
      'https://192.168.1.1/admin',
      'https://198.18.0.1/bench',
      'https://198.19.255.10/bench',
      'https://192.0.0.1/ietf',
      'https://[::1]/hook',
      'https://localhost/hook',
      'https://api.internal/hook',
      'https://user:pass@hooks.pawsnora.com/hook',
    ];
    for (const url of blocked) {
      expect(() => assertSafeWebhookUrl(url)).toThrow(DomainException);
    }
  });

  it('menolak IPv6 NAT64, discard-only, 6to4, ULA, IPv4-mapped terurai, dan RFC 2765 SIIT', () => {
    const blockedIpv6 = [
      'https://[64:ff9b::127.0.0.1]/hook',
      'https://[64:ff9b::a9fe:a9fe]/hook',
      'https://[64:ff9b:1::1]/hook',
      'https://[100::1]/hook',
      'https://[2002:7f00:0001::]/hook',
      'https://[0:0:0:0:0:ffff:127.0.0.1]/hook',
      'https://[0:0:0:0:0:ffff:169.254.169.254]/hook',
      'https://[::ffff:10.0.0.1]/hook',
      'https://[::ffff:0:127.0.0.1]/hook',
      'https://[::ffff:0:169.254.169.254]/hook',
      'https://[0:0:0:0:ffff:0:7f00:1]/hook',
      'https://[fd00::1]/hook',
      'https://[fe80::1]/hook',
    ];
    for (const url of blockedIpv6) {
      expect(() => assertSafeWebhookUrl(url)).toThrow(DomainException);
    }
  });

  describe('safeFetchWithPinnedDns', () => {
    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('menolak hasil resolusi DNS ke IP privat atau RFC 2765 SIIT tanpa membuka soket HTTPS', async () => {
      const lookupSpy = jest.spyOn(dns, 'lookup').mockResolvedValueOnce([
        { address: '93.184.216.34', family: 4 },
        { address: '::ffff:0:127.0.0.1', family: 6 },
      ] as never);
      const reqSpy = jest.spyOn(https, 'request');

      await expect(
        safeFetchWithPinnedDns('https://rebind.pawsnora.com/webhook', {
          method: 'POST',
          body: '{"ping":true}',
          timeoutMs: 2000,
        }),
      ).rejects.toThrow(DomainException);

      expect(lookupSpy).toHaveBeenCalledTimes(1);
      expect(reqSpy).not.toHaveBeenCalled();
    });

    it('menyematkan IP hasil resolusi DNS tunggal beserta SNI ke https.request dan menolak redirect 3xx', async () => {
      jest
        .spyOn(dns, 'lookup')
        .mockResolvedValue([{ address: '93.184.216.34', family: 4 }] as never);

      let capturedOptions: https.RequestOptions | undefined;
      jest.spyOn(https, 'request').mockImplementation(((
        options: https.RequestOptions,
        cb?: (res: IncomingMessage) => void,
      ) => {
        capturedOptions = options;
        const req = new EventEmitter() as ClientRequest;
        req.end = (() => {
          const res = new EventEmitter() as IncomingMessage;
          res.statusCode = 200;
          res.statusMessage = 'OK';
          res.destroy = jest.fn().mockReturnValue(res);
          cb?.(res);
          return req;
        }) as ClientRequest['end'];
        return req;
      }) as typeof https.request);

      const okResp = await safeFetchWithPinnedDns('https://hooks.pawsnora.com/v1/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{"ping":true}',
        timeoutMs: 3000,
      });

      expect(okResp).toEqual({ ok: true, status: 200, statusText: 'OK' });
      expect(capturedOptions?.hostname).toBe('hooks.pawsnora.com');
      expect(capturedOptions?.servername).toBe('hooks.pawsnora.com');
      expect(capturedOptions?.agent).toBe(false);
      expect(typeof capturedOptions?.lookup).toBe('function');

      const pinnedSingle = await new Promise<{ address: string; family: number | undefined }>(
        (resolve, reject) => {
          capturedOptions!.lookup!('hooks.pawsnora.com', {}, (err, address, family) => {
            if (err) reject(err);
            else resolve({ address: String(address), family });
          });
        },
      );
      expect(pinnedSingle).toEqual({ address: '93.184.216.34', family: 4 });

      const pinnedAll = await new Promise<unknown>((resolve, reject) => {
        capturedOptions!.lookup!(
          'hooks.pawsnora.com',
          { all: true },
          (err, addresses) => {
            if (err) reject(err);
            else resolve(addresses);
          },
        );
      });
      expect(pinnedAll).toEqual([{ address: '93.184.216.34', family: 4 }]);

      jest.spyOn(https, 'request').mockImplementation(((
        _options: https.RequestOptions,
        cb?: (res: IncomingMessage) => void,
      ) => {
        const req = new EventEmitter() as ClientRequest;
        req.end = (() => {
          const res = new EventEmitter() as IncomingMessage;
          res.statusCode = 302;
          res.statusMessage = 'Found';
          res.destroy = jest.fn().mockReturnValue(res);
          cb?.(res);
          return req;
        }) as ClientRequest['end'];
        return req;
      }) as typeof https.request);

      await expect(
        safeFetchWithPinnedDns('https://hooks.pawsnora.com/v1/redirect', {
          method: 'POST',
          body: '{}',
        }),
      ).rejects.toThrow(/anti-SSRF/);
    });
  });
});
