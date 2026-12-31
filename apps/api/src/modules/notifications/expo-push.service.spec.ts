import type { AppConfigService } from '../../config/app-config.service';
import type { PrismaService } from '../../database/prisma.service';
import { ExpoPushService, isValidExpoPushToken } from './expo-push.service';

function makeMocks(nodeEnv = 'production') {
  const queryGlobal = jest.fn();
  const prisma = { queryGlobal } as unknown as PrismaService;
  const config = {
    get: jest.fn((key: string) => {
      if (key === 'NODE_ENV') return nodeEnv;
      return '';
    }),
  } as unknown as AppConfigService;
  return { prisma, queryGlobal, config };
}

describe('ExpoPushService', () => {
  const originalFetch = global.fetch;
  const originalDisabled = process.env['EXPO_PUSH_DISABLED'];
  const originalAccessToken = process.env['EXPO_ACCESS_TOKEN'];

  beforeEach(() => {
    delete process.env['EXPO_PUSH_DISABLED'];
    delete process.env['EXPO_ACCESS_TOKEN'];
  });

  afterEach(() => {
    global.fetch = originalFetch;
    if (originalDisabled === undefined) delete process.env['EXPO_PUSH_DISABLED'];
    else process.env['EXPO_PUSH_DISABLED'] = originalDisabled;
    if (originalAccessToken === undefined) delete process.env['EXPO_ACCESS_TOKEN'];
    else process.env['EXPO_ACCESS_TOKEN'] = originalAccessToken;
    jest.restoreAllMocks();
  });

  describe('isValidExpoPushToken', () => {
    it('accepts valid ExpoPushToken and ExponentPushToken formats and rejects invalid strings', () => {
      expect(isValidExpoPushToken('ExponentPushToken[abc123XYZ_-]')).toBe(true);
      expect(isValidExpoPushToken('ExpoPushToken[device-token-999]')).toBe(true);
      expect(isValidExpoPushToken('ExponentPushToken[]')).toBe(false);
      expect(isValidExpoPushToken('fcm-raw-token-12345')).toBe(false);
      expect(isValidExpoPushToken('ExpoPushToken[bad]extra')).toBe(false);
      expect(isValidExpoPushToken('')).toBe(false);
    });
  });

  it('returns zero counts without querying DB when userIds is empty', async () => {
    const { prisma, queryGlobal, config } = makeMocks('production');
    const service = new ExpoPushService(prisma, config);

    const res = await service.sendToUsers({
      userIds: [],
      title: 'Test',
      body: 'Body',
      category: 'transactional',
    });

    expect(res).toEqual({ attempted: 0, sent: 0, deactivated: 0 });
    expect(queryGlobal).not.toHaveBeenCalled();
  });

  it('skips HTTP fetch safely when NODE_ENV is test or EXPO_PUSH_DISABLED is true', async () => {
    const fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;

    const { prisma, queryGlobal, config } = makeMocks('test');
    queryGlobal.mockResolvedValueOnce({
      rows: [{ push_token: 'ExponentPushToken[validToken1]' }],
    });
    const testEnvService = new ExpoPushService(prisma, config);

    const res1 = await testEnvService.sendToUsers({
      userIds: ['u-1', 'u-1'],
      title: 'Judul',
      body: 'Isi pesan',
      category: 'mentions_replies',
    });
    expect(res1).toEqual({ attempted: 1, sent: 0, deactivated: 0 });
    expect(fetchMock).not.toHaveBeenCalled();
    // Deduplicated userIds passed to SQL
    expect(queryGlobal.mock.calls[0]?.[1]).toEqual([['u-1']]);

    process.env['EXPO_PUSH_DISABLED'] = 'true';
    const prodMocks = makeMocks('production');
    prodMocks.queryGlobal.mockResolvedValueOnce({
      rows: [{ push_token: 'ExpoPushToken[validToken2]' }],
    });
    const disabledService = new ExpoPushService(prodMocks.prisma, prodMocks.config);
    const res2 = await disabledService.sendToUsers({
      userIds: ['u-2'],
      title: 'Judul',
      body: 'Isi pesan',
      category: 'lost_pet',
    });
    expect(res2).toEqual({ attempted: 1, sent: 0, deactivated: 0 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('filters invalid tokens, sends chunks of 100, and deactivates DeviceNotRegistered tokens', async () => {
    process.env['EXPO_ACCESS_TOKEN'] = 'expo-secret-token';
    const { prisma, queryGlobal, config } = makeMocks('production');

    // 105 valid tokens + 2 invalid tokens
    const validTokens = Array.from({ length: 105 }, (_, i) => `ExponentPushToken[tok-${i}]`);
    queryGlobal
      .mockResolvedValueOnce({
        rows: [
          ...validTokens.map((t) => ({ push_token: t })),
          { push_token: 'invalid-fcm-token' },
          { push_token: '' },
        ],
      })
      .mockResolvedValueOnce({ rowCount: 2, rows: [] });

    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: Array.from({ length: 100 }, (_, i) =>
            i === 0
              ? { status: 'error', details: { error: 'DeviceNotRegistered' } }
              : { status: 'ok', id: `ticket-${i}` },
          ),
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: [
            { status: 'ok', id: 'ticket-100' },
            { status: 'error', details: { error: 'DeviceNotRegistered' } },
            { status: 'ok', id: 'ticket-102' },
            { status: 'ok', id: 'ticket-103' },
            { status: 'error', details: { error: 'MessageRateExceeded' } },
          ],
        }),
      });
    global.fetch = fetchMock as unknown as typeof fetch;

    const service = new ExpoPushService(prisma, config);
    const result = await service.sendToUsers({
      userIds: ['u-1', 'u-2'],
      title: '🚨 Hewan Hilang di Bandung',
      body: 'Kucing Persia putih hilang di Dago',
      category: 'lost_pet',
      data: { target_href: '/community/post/p-1' },
    });

    expect(result).toEqual({ attempted: 105, sent: 102, deactivated: 2 });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Verify chunk 1 = 100, chunk 2 = 5, with Bearer header
    const [url1, init1] = fetchMock.mock.calls[0] as [string, RequestInit];
    const [url2, init2] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(url1).toBe('https://exp.host/--/api/v2/push/send');
    expect(url2).toBe('https://exp.host/--/api/v2/push/send');
    expect((init1.headers as Record<string, string>)['Authorization']).toBe(
      'Bearer expo-secret-token',
    );
    expect(JSON.parse(init1.body as string)).toHaveLength(100);
    expect(JSON.parse(init2.body as string)).toHaveLength(5);

    // Verify preference SQL checked lost_pet_alerts_enabled AND lost_pet_push_enabled
    expect(String(queryGlobal.mock.calls[0]?.[0])).toContain('lost_pet_alerts_enabled');
    expect(String(queryGlobal.mock.calls[0]?.[0])).toContain('lost_pet_push_enabled');

    // Verify DeviceNotRegistered deactivation UPDATE
    expect(queryGlobal).toHaveBeenCalledTimes(2);
    expect(String(queryGlobal.mock.calls[1]?.[0])).toContain(
      'UPDATE user_device_tokens',
    );
    expect(queryGlobal.mock.calls[1]?.[1]).toEqual([
      ['ExponentPushToken[tok-0]', 'ExponentPushToken[tok-101]'],
    ]);
  });

  it('fails open when fetch throws a network error or DB query fails', async () => {
    const { prisma, queryGlobal, config } = makeMocks('production');
    queryGlobal.mockResolvedValueOnce({
      rows: [{ push_token: 'ExponentPushToken[tok-err]' }],
    });
    global.fetch = jest.fn().mockRejectedValueOnce(new Error('network timeout')) as unknown as typeof fetch;

    const service = new ExpoPushService(prisma, config);
    await expect(
      service.sendToUsers({
        userIds: ['u-1'],
        title: 'Halo',
        body: 'Pesan',
        category: 'transactional',
      }),
    ).resolves.toEqual({ attempted: 1, sent: 0, deactivated: 0 });

    queryGlobal.mockRejectedValueOnce(new Error('db unavailable'));
    await expect(
      service.sendToUsers({
        userIds: ['u-1'],
        title: 'Halo',
        body: 'Pesan',
        category: 'articles',
      }),
    ).resolves.toEqual({ attempted: 0, sent: 0, deactivated: 0 });
  });
});
