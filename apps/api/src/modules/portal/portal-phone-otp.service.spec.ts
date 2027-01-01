import { HttpStatus } from '@nestjs/common';
import type { AuthContext } from '../../common/auth/auth.types';
import { PortalService } from './portal.service';

const DEMO_AUTH: AuthContext = {
  userId: '11111111-1111-4111-8111-111111111111',
  sessionId: '22222222-2222-4222-8222-222222222222',
  email: 'ayu.pramesti@gmail.com',
  fullName: 'Ayu Pramesti',
  principalType: 'PORTAL_CUSTOMER',
  mfaVerified: false,
  transport: 'COOKIE',
  allowedBranchIds: [],
  effectivePermissions: [],
};

function createPortalOtpHarness(options?: {
  nodeEnv?: string;
  emailSent?: boolean;
  waToken?: string;
  waPhoneNumberId?: string;
}) {
  const queryGlobal = jest
    .fn()
    .mockResolvedValueOnce({
      rows: [
        {
          id: DEMO_AUTH.userId,
          email: DEMO_AUTH.email,
          full_name: 'Ayu Pramesti',
          phone: null,
          principal_type: 'PORTAL_CUSTOMER',
          email_verified_at: new Date('2026-12-01T00:00:00Z'),
          phone_verified_at: null,
        },
      ],
    })
    .mockResolvedValueOnce({ rows: [] }); // no conflicting phone owner

  const setJson = jest.fn().mockResolvedValue(true);
  const consumeJson = jest.fn().mockResolvedValue(null);
  const deleteKey = jest.fn().mockResolvedValue(undefined);
  const getJson = jest.fn().mockResolvedValue(null);
  const sendActionEmail = jest.fn().mockResolvedValue(options?.emailSent ?? true);
  const recordBestEffort = jest.fn().mockResolvedValue(undefined);

  const configMap: Record<string, string | undefined> = {
    NODE_ENV: options?.nodeEnv ?? 'development',
    WHATSAPP_CLOUD_ACCESS_TOKEN: options?.waToken,
    WHATSAPP_PHONE_NUMBER_ID: options?.waPhoneNumberId,
  };

  const service = new PortalService(
    { queryGlobal } as never,
    { recordBestEffort } as never,
    {} as never,
    { setJson, consumeJson, deleteKey, getJson } as never,
    { get: jest.fn((key: string) => configMap[key]) } as never,
    {} as never,
    { sendActionEmail } as never,
  );

  return { service, sendActionEmail, setJson, consumeJson, deleteKey };
}

describe('PortalService.requestPhoneLinkOtp (Email & WhatsApp delivery)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('sends 6-digit OTP email to verified account email and returns EMAIL channel', async () => {
    const { service, sendActionEmail, setJson } = createPortalOtpHarness({
      nodeEnv: 'development',
      emailSent: true,
    });

    const res = await service.requestPhoneLinkOtp(DEMO_AUTH, { phone: '0812-8411-2233' });

    expect(res.sent).toBe(true);
    expect(res.channels).toEqual(['EMAIL']);
    expect(res.delivery_target_label).toBe('email ayu.pramesti@gmail.com');
    expect(setJson).toHaveBeenCalledTimes(1);
    expect(sendActionEmail).toHaveBeenCalledTimes(1);
    const emailArg = sendActionEmail.mock.calls[0]?.[0] as {
      to: string;
      subject: string;
      highlightBox?: { value: string };
    };
    expect(emailArg.to).toBe('ayu.pramesti@gmail.com');
    expect(emailArg.highlightBox?.value).toMatch(/^\d{6}$/);
    expect(emailArg.subject).toContain(emailArg.highlightBox?.value);
  });

  it('delivers via both WhatsApp Cloud API and Email when WA credentials are configured', async () => {
    const fetchSpy = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue({ ok: true, status: 200 } as Response);

    const { service, sendActionEmail } = createPortalOtpHarness({
      nodeEnv: 'production',
      emailSent: true,
      waToken: 'meta-token-test',
      waPhoneNumberId: '10987654321',
    });

    const res = await service.requestPhoneLinkOtp(DEMO_AUTH, { phone: '0812-8411-2233' });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(String(url)).toContain('/v21.0/10987654321/messages');
    expect(String(init?.body)).toContain('"to":"6281284112233"');
    expect(sendActionEmail).toHaveBeenCalledTimes(1);
    expect(res.channels).toEqual(['WHATSAPP', 'EMAIL']);
    expect(res.delivery_target_label).toBe(
      'WhatsApp 0812-8411-2233 & email ayu.pramesti@gmail.com',
    );
  });

  it('fails closed with 503 DEPENDENCY_UNAVAILABLE if all delivery channels fail', async () => {
    const { service, consumeJson } = createPortalOtpHarness({
      nodeEnv: 'production',
      emailSent: false,
    });

    await expect(
      service.requestPhoneLinkOtp(DEMO_AUTH, { phone: '0812-8411-2233' }),
    ).rejects.toMatchObject({
      status: HttpStatus.SERVICE_UNAVAILABLE,
      code: 'DEPENDENCY_UNAVAILABLE',
    });
    expect(consumeJson).toHaveBeenCalled();
  });

  it('rejects requestPhoneLinkOtp with 409 CONFLICT when the exact phone is already OTP-verified', async () => {
    const queryGlobal = jest
      .fn()
      .mockResolvedValueOnce({
        rows: [
          {
            id: DEMO_AUTH.userId,
            email: DEMO_AUTH.email,
            full_name: 'Ayu Pramesti',
            phone: '087770121814',
            principal_type: 'PORTAL_CUSTOMER',
            email_verified_at: new Date('2026-12-01T00:00:00Z'),
            phone_verified_at: new Date('2026-12-20T00:00:00Z'),
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] });

    const service = new PortalService(
      { queryGlobal } as never,
      { recordBestEffort: jest.fn() } as never,
      {} as never,
      { setJson: jest.fn(), consumeJson: jest.fn(), deleteKey: jest.fn(), getJson: jest.fn() } as never,
      { get: jest.fn(() => 'production') } as never,
      {} as never,
      { sendActionEmail: jest.fn() } as never,
    );

    await expect(
      service.requestPhoneLinkOtp(DEMO_AUTH, { phone: '+62 877-7012-1814' }),
    ).rejects.toMatchObject({
      status: HttpStatus.CONFLICT,
      code: 'CONFLICT',
    });
  });
});

describe('PortalService.linkPhone (preserve verified status on re-sync)', () => {
  it('preserves phone_verified_at without wiping it when re-syncing the same already-verified phone without OTP', async () => {
    const queryGlobal = jest
      .fn()
      .mockResolvedValueOnce({
        rows: [
          {
            id: DEMO_AUTH.userId,
            email: DEMO_AUTH.email,
            full_name: 'Ayu Pramesti',
            phone: '087770121814',
            principal_type: 'PORTAL_CUSTOMER',
            email_verified_at: new Date('2026-12-01T00:00:00Z'),
            phone_verified_at: new Date('2026-12-20T00:00:00Z'),
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] });

    const clientQuery = jest
      .fn()
      .mockResolvedValueOnce({ rows: [{ id: 'cust-1', organization_id: 'org-1', full_name: 'Ayu' }] })
      .mockResolvedValueOnce({ rows: [{ cnt: 2 }] });

    const withPortalUserTransaction = jest.fn(async (_ctx, fn) => fn({ query: clientQuery }));
    const recordBestEffort = jest.fn().mockResolvedValue(undefined);

    const service = new PortalService(
      { queryGlobal, withPortalUserTransaction } as never,
      { recordBestEffort } as never,
      {} as never,
      { setJson: jest.fn(), consumeJson: jest.fn(), deleteKey: jest.fn(), getJson: jest.fn() } as never,
      { get: jest.fn(() => 'production') } as never,
      {} as never,
      { sendActionEmail: jest.fn() } as never,
    );

    const result = await service.linkPhone(DEMO_AUTH, { phone: '+6287770121814' });

    expect(result.phone_verified).toBe(true);
    expect(result.newly_linked_count).toBe(1);
    expect(result.total_linked_customers).toBe(2);
    // Must ONLY call SELECT profile + SELECT otherOwner, NEVER UPDATE phone_verified_at = NULL
    expect(queryGlobal).toHaveBeenCalledTimes(2);
    expect(withPortalUserTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ phone: '+6287770121814' }),
      expect.any(Function),
    );
  });

  it('resets phone_verified_at to NULL when switching to a different phone number without OTP', async () => {
    const queryGlobal = jest
      .fn()
      .mockResolvedValueOnce({
        rows: [
          {
            id: DEMO_AUTH.userId,
            email: DEMO_AUTH.email,
            full_name: 'Ayu Pramesti',
            phone: '087770121814',
            principal_type: 'PORTAL_CUSTOMER',
            email_verified_at: new Date('2026-12-01T00:00:00Z'),
            phone_verified_at: new Date('2026-12-20T00:00:00Z'),
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: DEMO_AUTH.userId }] });

    const clientQuery = jest
      .fn()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ cnt: 1 }] });

    const withPortalUserTransaction = jest.fn(async (_ctx, fn) => fn({ query: clientQuery }));

    const service = new PortalService(
      { queryGlobal, withPortalUserTransaction } as never,
      { recordBestEffort: jest.fn().mockResolvedValue(undefined) } as never,
      {} as never,
      { setJson: jest.fn(), consumeJson: jest.fn(), deleteKey: jest.fn(), getJson: jest.fn() } as never,
      { get: jest.fn(() => 'production') } as never,
      {} as never,
      { sendActionEmail: jest.fn() } as never,
    );

    const result = await service.linkPhone(DEMO_AUTH, { phone: '081299998888' });

    expect(result.phone_verified).toBe(false);
    expect(queryGlobal).toHaveBeenCalledTimes(3);
    expect(String(queryGlobal.mock.calls[2]?.[0])).toContain('phone_verified_at = NULL');
  });
});
