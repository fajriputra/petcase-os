import { HttpStatus } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { AuthContext } from '../../common/auth/auth.types';
import {
  CREATE_BLOOD_UNIT_INSERT_BLOOD_BANK_UNITS_SQL,
  EXISTS_BLOOD_UNIT_CODE_SQL,
  FIND_DUPLICATE_BLOOD_UNIT_SQL,
  LOCK_BLOOD_UNIT_FOR_MUTATION_SQL,
} from './hospital-advanced.queries';
import { HospitalAdvancedService } from './hospital-advanced.service';

const ORG_ID = '11111111-1111-4111-8111-111111111111';
const BRANCH_ID = '22222222-2222-4222-8222-222222222222';
const USER_ID = '33333333-3333-4333-8333-333333333333';
const UNIT_ID = '44444444-4444-4444-8444-444444444444';

const AUTH_CTX: AuthContext = {
  userId: USER_ID,
  sessionId: 'sess-1',
  email: 'vet@rshewan.id',
  fullName: 'drh. Bima',
  principalType: 'TENANT_STAFF',
  organizationId: ORG_ID,
  activeBranchId: BRANCH_ID,
  mfaVerified: false,
  transport: 'BEARER',
  allowedBranchIds: [BRANCH_ID],
  effectivePermissions: ['hospital.advanced.manage'],
};

function createHarness(queryImpl?: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }>) {
  const clientQuery = jest.fn(queryImpl ?? (async () => ({ rows: [] })));
  const fakeClient = { query: clientQuery } as unknown as PoolClient;
  const prisma = {
    withTenantTransaction: jest.fn(async (_orgId: string, fn: (c: PoolClient) => Promise<unknown>) =>
      fn(fakeClient),
    ),
  };
  const service = new HospitalAdvancedService(
    prisma as never,
    { recordInTx: jest.fn().mockResolvedValue(undefined) } as never,
  );
  return { service, prisma, clientQuery };
}

describe('HospitalAdvancedService blood unit expiry validation (Temuan #12)', () => {
  it('createBloodUnit rejects past expires_at with 422 VALIDATION_ERROR', async () => {
    const { service, prisma } = createHarness();
    const pastIso = new Date(Date.now() - 60_000).toISOString();

    await expect(
      service.createBloodUnit(
        AUTH_CTX,
        {
          species_code: 'DOG',
          blood_type: 'DEA 1.1-',
          component_type: 'WHOLE_BLOOD',
          volume_ml: 250,
          expires_at: pastIso,
        },
        'corr-1',
      ),
    ).rejects.toMatchObject({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'VALIDATION_ERROR',
      message: 'Tanggal kedaluwarsa kantong darah harus di masa mendatang.',
    });
    expect(prisma.withTenantTransaction).not.toHaveBeenCalled();
  });

  it('createBloodUnit accepts future expires_at and inserts blood unit', async () => {
    const futureIso = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    const { service } = createHarness(async (sql) => {
      if (sql === FIND_DUPLICATE_BLOOD_UNIT_SQL || sql === EXISTS_BLOOD_UNIT_CODE_SQL) {
        return { rows: [] };
      }
      if (sql === CREATE_BLOOD_UNIT_INSERT_BLOOD_BANK_UNITS_SQL) {
        return {
          rows: [
            {
              id: UNIT_ID,
              branch_id: BRANCH_ID,
              unit_code: 'BB-DOG-001',
              species_code: 'DOG',
              blood_type: 'DEA 1.1-',
              component_type: 'WHOLE_BLOOD',
              volume_ml: 250,
              donor_pet_name: 'Bruno',
              collected_at: new Date().toISOString(),
              expires_at: futureIso,
              status: 'AVAILABLE',
              notes: null,
              created_at: new Date().toISOString(),
            },
          ],
        };
      }
      return { rows: [] };
    });

    const created = await service.createBloodUnit(
      AUTH_CTX,
      {
        unit_code: 'BB-DOG-001',
        species_code: 'DOG',
        blood_type: 'DEA 1.1-',
        component_type: 'WHOLE_BLOOD',
        volume_ml: 250,
        donor_pet_name: 'Bruno',
        expires_at: futureIso,
      },
      'corr-2',
    );

    expect(created.id).toBe(UNIT_ID);
    expect(created.expires_at).toBe(futureIso);
  });

  it('updateBloodUnit rejects past expires_at with 422 VALIDATION_ERROR', async () => {
    const { service, prisma } = createHarness();
    const pastIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    await expect(
      service.updateBloodUnit(AUTH_CTX, UNIT_ID, { expires_at: pastIso }, 'corr-3'),
    ).rejects.toMatchObject({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'VALIDATION_ERROR',
      message: 'Tanggal kedaluwarsa kantong darah harus di masa mendatang.',
    });
    expect(prisma.withTenantTransaction).not.toHaveBeenCalled();
  });

  it('updateBloodUnit allows updating notes without passing expires_at', async () => {
    const futureIso = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString();
    const row = {
      id: UNIT_ID,
      branch_id: BRANCH_ID,
      unit_code: 'BB-DOG-001',
      species_code: 'DOG',
      blood_type: 'DEA 1.1-',
      component_type: 'WHOLE_BLOOD',
      volume_ml: 250,
      donor_pet_name: null,
      collected_at: new Date().toISOString(),
      expires_at: futureIso,
      status: 'AVAILABLE',
      has_transfusion: false,
      notes: 'Simpan di chiller #2',
      created_at: new Date().toISOString(),
    };
    const { service } = createHarness(async (sql) => {
      if (sql === LOCK_BLOOD_UNIT_FOR_MUTATION_SQL) return { rows: [row] };
      return { rows: [row] };
    });

    const updated = await service.updateBloodUnit(
      AUTH_CTX,
      UNIT_ID,
      { notes: 'Simpan di chiller #2' },
      'corr-4',
    );
    expect(updated.notes).toBe('Simpan di chiller #2');
  });
});
