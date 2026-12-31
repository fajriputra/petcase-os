import { HttpStatus } from '@nestjs/common';
import { DomainException } from '../../common/exceptions/domain.exception';
import { PrivacyAccountService } from './privacy.service';

function createServiceHarness(queryResults: Array<{ rows: unknown[] }>) {
  const queryGlobal = jest.fn();
  for (const res of queryResults) {
    queryGlobal.mockResolvedValueOnce(res);
  }
  const sendActionEmail = jest.fn().mockResolvedValue(undefined);
  const service = new PrivacyAccountService(
    { queryGlobal } as never,
    { sendActionEmail } as never,
    { get: jest.fn().mockReturnValue('test') } as never,
    { recordBestEffort: jest.fn().mockResolvedValue(undefined) } as never,
    {} as never,
    {} as never,
  );
  return { service, queryGlobal, sendActionEmail };
}

describe('PrivacyAccountService.requestEmailOtp (registered-email validation)', () => {
  it('rejects unregistered email with 404 EMAIL_NOT_REGISTERED', async () => {
    const { service, sendActionEmail } = createServiceHarness([{ rows: [] }]);

    await expect(
      service.requestEmailOtp({ email: 'tidak.terdaftar@example.com' }),
    ).rejects.toMatchObject({
      status: HttpStatus.NOT_FOUND,
      subCode: 'EMAIL_NOT_REGISTERED',
    });
    expect(sendActionEmail).not.toHaveBeenCalled();
  });

  it('rejects inactive user with 403 FORBIDDEN', async () => {
    const { service, sendActionEmail } = createServiceHarness([
      {
        rows: [
          {
            id: 'u-1',
            email: 'nonaktif@example.com',
            full_name: 'Akun Nonaktif',
            principal_type: 'PORTAL_CUSTOMER',
            is_active: false,
            email_verified_at: new Date(),
          },
        ],
      },
    ]);

    await expect(service.requestEmailOtp({ email: 'nonaktif@example.com' })).rejects.toMatchObject({
      status: HttpStatus.FORBIDDEN,
    });
    expect(sendActionEmail).not.toHaveBeenCalled();
  });

  it('rejects unverified email with 403 EMAIL_VERIFICATION_REQUIRED', async () => {
    const { service, sendActionEmail } = createServiceHarness([
      {
        rows: [
          {
            id: 'u-2',
            email: 'belum.verif@example.com',
            full_name: 'Belum Verif',
            principal_type: 'PORTAL_CUSTOMER',
            is_active: true,
            email_verified_at: null,
          },
        ],
      },
    ]);

    await expect(
      service.requestEmailOtp({ email: 'belum.verif@example.com' }),
    ).rejects.toMatchObject({
      status: HttpStatus.FORBIDDEN,
      subCode: 'EMAIL_VERIFICATION_REQUIRED',
    });
    expect(sendActionEmail).not.toHaveBeenCalled();
  });

  it('rejects MFA-protected / PLATFORM_ADMIN accounts with 403 MFA_REQUIRED', async () => {
    const { service, sendActionEmail } = createServiceHarness([
      {
        rows: [
          {
            id: 'u-3',
            email: 'admin@pawsnora.com',
            full_name: 'Admin',
            principal_type: 'PLATFORM_ADMIN',
            is_active: true,
            email_verified_at: new Date(),
          },
        ],
      },
      { rows: [] },
    ]);

    await expect(service.requestEmailOtp({ email: 'admin@pawsnora.com' })).rejects.toBeInstanceOf(
      DomainException,
    );
    expect(sendActionEmail).not.toHaveBeenCalled();
  });

  it('issues 6-digit OTP and sends email for registered active verified user without MFA', async () => {
    const { service, sendActionEmail } = createServiceHarness([
      {
        rows: [
          {
            id: 'u-4',
            email: 'ayu@example.com',
            full_name: 'Ayu Pramesti',
            principal_type: 'PORTAL_CUSTOMER',
            is_active: true,
            email_verified_at: new Date(),
          },
        ],
      },
      { rows: [] }, // mfa_factors check
      { rows: [] }, // insert challenge
    ]);

    const res = await service.requestEmailOtp({ email: 'AYU@example.com ' });
    expect(res.sent).toBe(true);
    expect(res.expires_in_seconds).toBe(600);
    expect(res.dev_otp_code).toMatch(/^\d{6}$/);
    expect(sendActionEmail).toHaveBeenCalledTimes(1);
  });
});
