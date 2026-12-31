import { HttpStatus } from '@nestjs/common';
import { AuthService } from './auth.service';

function createAuthHarness(queryResults: Array<{ rows: unknown[] }>) {
  const queryGlobal = jest.fn();
  for (const res of queryResults) {
    queryGlobal.mockResolvedValueOnce(res);
  }
  const sendPasswordReset = jest.fn().mockResolvedValue(undefined);
  const sendVerification = jest.fn().mockResolvedValue({ sent: true, cooldown: false });
  const service = new AuthService(
    { queryGlobal } as never,
    { get: jest.fn() } as never,
    {} as never,
    { recordBestEffort: jest.fn().mockResolvedValue(undefined) } as never,
    { sendPasswordReset, sendVerification } as never,
    { claimCustomersForVerifiedUserBestEffort: jest.fn().mockResolvedValue(undefined) } as never,
  );
  return { service, queryGlobal, sendPasswordReset, sendVerification };
}

describe('AuthService registered-email validation (forgotPassword & resendVerificationPublic)', () => {
  it('forgotPassword rejects unregistered email with 404 EMAIL_NOT_REGISTERED', async () => {
    const { service, sendPasswordReset } = createAuthHarness([{ rows: [] }]);

    await expect(
      service.forgotPassword({ email: 'tidak.ada@example.com' }),
    ).rejects.toMatchObject({
      status: HttpStatus.NOT_FOUND,
      subCode: 'EMAIL_NOT_REGISTERED',
    });
    expect(sendPasswordReset).not.toHaveBeenCalled();
  });

  it('forgotPassword rejects inactive user with 403 FORBIDDEN', async () => {
    const { service, sendPasswordReset } = createAuthHarness([
      { rows: [{ id: 'u-1', email: 'nonaktif@example.com', is_active: false }] },
    ]);

    await expect(service.forgotPassword({ email: 'nonaktif@example.com' })).rejects.toMatchObject({
      status: HttpStatus.FORBIDDEN,
    });
    expect(sendPasswordReset).not.toHaveBeenCalled();
  });

  it('forgotPassword sends reset email for active registered user', async () => {
    const { service, sendPasswordReset } = createAuthHarness([
      { rows: [{ id: 'u-2', email: 'aktif@example.com', is_active: true }] },
    ]);

    const res = await service.forgotPassword({ email: 'AKTIF@example.com ' });
    expect(res.accepted).toBe(true);
    expect(sendPasswordReset).toHaveBeenCalledWith('u-2', 'aktif@example.com');
  });

  it('resendVerificationPublic rejects unregistered email with 404 EMAIL_NOT_REGISTERED', async () => {
    const { service, sendVerification } = createAuthHarness([{ rows: [] }]);

    await expect(
      service.resendVerificationPublic({ email: 'belum.daftar@example.com' }),
    ).rejects.toMatchObject({
      status: HttpStatus.NOT_FOUND,
      subCode: 'EMAIL_NOT_REGISTERED',
    });
    expect(sendVerification).not.toHaveBeenCalled();
  });

  it('resendVerificationPublic returns already_verified=true when user already verified', async () => {
    const { service, sendVerification } = createAuthHarness([
      {
        rows: [
          {
            id: 'u-3',
            email: 'verif@example.com',
            full_name: 'Ayu',
            principal_type: 'PORTAL_CUSTOMER',
            is_active: true,
            email_verified_at: new Date(),
          },
        ],
      },
    ]);

    const res = await service.resendVerificationPublic({ email: 'verif@example.com' });
    expect(res.already_verified).toBe(true);
    expect(res.sent).toBe(false);
    expect(sendVerification).not.toHaveBeenCalled();
  });

  it('resendVerificationPublic sends verification email for unverified active user', async () => {
    const { service, sendVerification } = createAuthHarness([
      {
        rows: [
          {
            id: 'u-4',
            email: 'baru@example.com',
            full_name: 'Budi',
            principal_type: 'PORTAL_CUSTOMER',
            is_active: true,
            email_verified_at: null,
          },
        ],
      },
    ]);

    const res = await service.resendVerificationPublic({ email: 'baru@example.com' });
    expect(res.already_verified).toBe(false);
    expect(res.sent).toBe(true);
    expect(sendVerification).toHaveBeenCalledTimes(1);
  });
});
