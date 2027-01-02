import { HttpStatus } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { AuthContext } from '../../common/auth/auth.types';
import {
  encryptAesGcm,
  generateTotpCode,
  generateTotpSecret,
  sha256Hex,
} from '../../common/security/crypto.util';
import {
  CONFIRM_MFA_DELETE_OTHER_MFA_FACTORS_SQL,
  CONFIRM_MFA_SELECT_MFA_FACTORS_SQL,
  CONFIRM_MFA_UPDATE_MFA_FACTORS_SQL,
  ENROLL_MFA_DELETE_MFA_FACTORS_SQL,
  ENROLL_MFA_INSERT_MFA_FACTORS_SQL,
  ISSUE_SESSION_INSERT_USER_SESSIONS_SQL,
  VERIFY_MFA_LOGIN_SELECT_MFA_FACTORS_SQL,
  VERIFY_MFA_LOGIN_SELECT_USERS_SQL,
  VERIFY_MFA_LOGIN_UPDATE_MFA_FACTORS_2_SQL,
} from './auth.queries';
import { AuthService } from './auth.service';

const MASTER_KEY_B64 = Buffer.alloc(32, 0x42).toString('base64');
const USER_ID = '11111111-1111-4111-8111-111111111111';

const AUTH_CTX: AuthContext = {
  userId: USER_ID,
  sessionId: '22222222-2222-4222-8222-222222222222',
  email: 'admin@pawsnora.test',
  fullName: 'Admin SaaS',
  principalType: 'PLATFORM_ADMIN',
  mfaVerified: false,
  transport: 'BEARER',
  allowedBranchIds: [],
  effectivePermissions: [],
};

interface InMemoryMfaFactor {
  id: string;
  user_id: string;
  encrypted_secret: string;
  recovery_code_hashes: string[];
  is_verified: boolean;
  verified_at: Date | null;
  created_at: Date;
}

function createStatefulMfaHarness(initialFactors: InMemoryMfaFactor[]) {
  let factors = initialFactors.map((f) => ({ ...f }));
  let seq = 1;
  const txExecutedSqls: Array<{ sql: string; params: unknown[] }> = [];
  const ephemeralCache = new Map<string, unknown>();

  const runSql = async (sql: string, params: unknown[] = [], inTx = false) => {
    if (inTx) {
      txExecutedSqls.push({ sql, params });
    }

    if (sql === ENROLL_MFA_DELETE_MFA_FACTORS_SQL) {
      const [userId] = params as [string];
      factors = factors.filter((f) => !(f.user_id === userId && !f.is_verified));
      return { rows: [] };
    }
    if (sql === ENROLL_MFA_INSERT_MFA_FACTORS_SQL) {
      const [userId, encryptedSecret, recoveryHashesJson] = params as [string, string, string];
      factors.push({
        id: `factor-new-${seq++}`,
        user_id: userId,
        encrypted_secret: encryptedSecret,
        recovery_code_hashes: JSON.parse(recoveryHashesJson) as string[],
        is_verified: false,
        verified_at: null,
        created_at: new Date(Date.now() + seq * 1000),
      });
      return { rows: [] };
    }
    if (sql === CONFIRM_MFA_SELECT_MFA_FACTORS_SQL) {
      const [userId] = params as [string];
      const pending = factors
        .filter((f) => f.user_id === userId && !f.is_verified)
        .sort((a, b) => b.created_at.getTime() - a.created_at.getTime());
      return { rows: pending.slice(0, 1) };
    }
    if (sql === CONFIRM_MFA_DELETE_OTHER_MFA_FACTORS_SQL) {
      const [userId, keepId] = params as [string, string];
      factors = factors.filter((f) => !(f.user_id === userId && f.id !== keepId));
      return { rows: [] };
    }
    if (sql === CONFIRM_MFA_UPDATE_MFA_FACTORS_SQL) {
      const [factorId, userId] = params as [string, string];
      const target = factors.find((f) => f.id === factorId && f.user_id === userId);
      if (!target) return { rows: [] };
      target.is_verified = true;
      target.verified_at = new Date();
      return { rows: [{ id: target.id }] };
    }
    if (sql === VERIFY_MFA_LOGIN_SELECT_MFA_FACTORS_SQL) {
      const [userId] = params as [string];
      const verified = factors
        .filter((f) => f.user_id === userId && f.is_verified)
        .sort((a, b) => {
          const va = a.verified_at?.getTime() ?? 0;
          const vb = b.verified_at?.getTime() ?? 0;
          if (vb !== va) return vb - va;
          return b.created_at.getTime() - a.created_at.getTime();
        });
      return { rows: verified.slice(0, 1) };
    }
    if (sql === VERIFY_MFA_LOGIN_UPDATE_MFA_FACTORS_2_SQL) {
      return { rows: [] };
    }
    if (sql === VERIFY_MFA_LOGIN_SELECT_USERS_SQL) {
      return {
        rows: [
          {
            id: USER_ID,
            email: AUTH_CTX.email,
            full_name: AUTH_CTX.fullName,
            phone: null,
            principal_type: 'PLATFORM_ADMIN',
          },
        ],
      };
    }
    if (sql === ISSUE_SESSION_INSERT_USER_SESSIONS_SQL) {
      return { rows: [{ id: 'sess-new-1' }] };
    }
    return { rows: [] };
  };

  const prisma = {
    queryGlobal: jest.fn((sql: string, params?: unknown[]) => runSql(sql, params, false)),
    withGlobalTransaction: jest.fn(async (fn: (client: PoolClient) => Promise<unknown>) => {
      const snapshot = factors.map((f) => ({ ...f }));
      const txClient = {
        query: jest.fn((sql: string, params?: unknown[]) => runSql(sql, params, true)),
      } as unknown as PoolClient;
      try {
        return await fn(txClient);
      } catch (err) {
        factors = snapshot;
        throw err;
      }
    }),
  };

  const config = {
    get: jest.fn((key: string) => {
      if (key === 'CREDENTIAL_ENCRYPTION_KEY_BASE64') return MASTER_KEY_B64;
      if (key === 'JWT_ACCESS_SECRET') return 'test-jwt-access-secret-32-chars!!';
      return '';
    }),
  };

  const cache = {
    getJson: jest.fn(async (key: string) => ephemeralCache.get(key) ?? null),
    setJson: jest.fn(async (key: string, val: unknown) => {
      ephemeralCache.set(key, val);
    }),
    deleteKey: jest.fn(async (key: string) => {
      ephemeralCache.delete(key);
    }),
  };

  const service = new AuthService(
    prisma as never,
    config as never,
    cache as never,
    { recordBestEffort: jest.fn().mockResolvedValue(undefined) } as never,
    {} as never,
    {} as never,
  );

  return {
    service,
    prisma,
    cache,
    ephemeralCache,
    txExecutedSqls,
    getFactors: () => factors.map((f) => ({ ...f })),
  };
}

describe('AuthService MFA reset & confirmation cleanup (Temuan #1)', () => {
  it('VERIFY_MFA_LOGIN_SELECT_MFA_FACTORS_SQL orders by verified_at DESC NULLS LAST, created_at DESC LIMIT 1', () => {
    expect(VERIFY_MFA_LOGIN_SELECT_MFA_FACTORS_SQL).toMatch(
      /ORDER BY\s+verified_at\s+DESC\s+NULLS\s+LAST,\s*created_at\s+DESC\s+LIMIT\s+1/i,
    );
  });

  it('confirmMfa atomically deletes old MFA factors before activating the new factor so never 2 verified rows exist', async () => {
    const oldSecret = generateTotpSecret();
    const { service, prisma, txExecutedSqls, getFactors, ephemeralCache } =
      createStatefulMfaHarness([
        {
          id: 'factor-old-verified',
          user_id: USER_ID,
          encrypted_secret: encryptAesGcm(oldSecret, MASTER_KEY_B64),
          recovery_code_hashes: [sha256Hex('OLDRECOVERY1')],
          is_verified: true,
          verified_at: new Date('2026-01-01T00:00:00.000Z'),
          created_at: new Date('2026-01-01T00:00:00.000Z'),
        },
        {
          id: 'factor-other-user',
          user_id: '99999999-9999-4999-8999-999999999999',
          encrypted_secret: encryptAesGcm(generateTotpSecret(), MASTER_KEY_B64),
          recovery_code_hashes: [],
          is_verified: true,
          verified_at: new Date('2026-01-01T00:00:00.000Z'),
          created_at: new Date('2026-01-01T00:00:00.000Z'),
        },
      ]);

    const enrolled = await service.enrollMfa(AUTH_CTX);
    // Before confirmMfa, old verified factor is preserved alongside the new unverified enrollment
    expect(getFactors().filter((f) => f.user_id === USER_ID)).toHaveLength(2);

    const newTotpCode = generateTotpCode(enrolled.secret);
    const confirmed = await service.confirmMfa(AUTH_CTX, newTotpCode);

    expect(confirmed.mfa_enabled).toBe(true);
    expect(confirmed.mfa_verified).toBe(true);
    expect(prisma.withGlobalTransaction).toHaveBeenCalledTimes(1);

    // Must run DELETE old factors BEFORE UPDATE new factor inside one atomic transaction
    expect(txExecutedSqls).toHaveLength(2);
    expect(txExecutedSqls[0]?.sql).toBe(CONFIRM_MFA_DELETE_OTHER_MFA_FACTORS_SQL);
    expect(txExecutedSqls[0]?.params).toEqual([USER_ID, 'factor-new-1']);
    expect(txExecutedSqls[1]?.sql).toBe(CONFIRM_MFA_UPDATE_MFA_FACTORS_SQL);
    expect(txExecutedSqls[1]?.params).toEqual(['factor-new-1', USER_ID]);

    // Exactly 1 verified factor remains for USER_ID; other user's factor untouched
    const userFactors = getFactors().filter((f) => f.user_id === USER_ID);
    expect(userFactors).toHaveLength(1);
    expect(userFactors[0]?.id).toBe('factor-new-1');
    expect(userFactors[0]?.is_verified).toBe(true);
    expect(getFactors().filter((f) => f.user_id !== USER_ID)).toHaveLength(1);

    // Subsequent MFA login succeeds with new TOTP secret (and cannot be locked out by stale old secret)
    const challengeToken = 'challenge-token-after-reset';
    ephemeralCache.set(`auth:mfa:challenge:${sha256Hex(challengeToken)}`, {
      userId: USER_ID,
      transport: 'BEARER',
    });

    const tokens = await service.verifyMfaLogin(
      { mfa_challenge_token: challengeToken, code: generateTotpCode(enrolled.secret) },
      {},
    );
    expect(tokens.sessionId).toBe('sess-new-1');
  });

  it('confirmMfa rejects invalid TOTP code without deleting existing verified MFA factor', async () => {
    const oldSecret = generateTotpSecret();
    const { service, prisma, getFactors } = createStatefulMfaHarness([
      {
        id: 'factor-old-verified',
        user_id: USER_ID,
        encrypted_secret: encryptAesGcm(oldSecret, MASTER_KEY_B64),
        recovery_code_hashes: [],
        is_verified: true,
        verified_at: new Date('2026-01-01T00:00:00.000Z'),
        created_at: new Date('2026-01-01T00:00:00.000Z'),
      },
    ]);

    await service.enrollMfa(AUTH_CTX);

    await expect(service.confirmMfa(AUTH_CTX, '000000')).rejects.toMatchObject({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'BUSINESS_RULE_VIOLATION',
    });

    expect(prisma.withGlobalTransaction).not.toHaveBeenCalled();
    const verifiedFactors = getFactors().filter((f) => f.user_id === USER_ID && f.is_verified);
    expect(verifiedFactors).toHaveLength(1);
    expect(verifiedFactors[0]?.id).toBe('factor-old-verified');
  });
});
