import { HttpStatus } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { AuthContext } from '../../common/auth/auth.types';
import {
  CREATE_ENCOUNTER_SELECT_PETS_SQL,
  CREATE_VACCINATION_INSERT_VACCINATION_RECORDS_SQL,
  GET_VACCINATION_BY_ID_SQL,
  SELECT_VACCINATION_FOR_UPDATE_SQL,
} from './clinical.queries';
import { ClinicalService } from './clinical.service';

const ORG_ID = '11111111-1111-4111-8111-111111111111';
const BRANCH_ID = '22222222-2222-4222-8222-222222222222';
const USER_ID = '33333333-3333-4333-8333-333333333333';
const PET_ID = '44444444-4444-4444-8444-444444444444';
const VAC_ID = '55555555-5555-4555-8555-555555555555';

const AUTH_CTX: AuthContext = {
  userId: USER_ID,
  sessionId: 'sess-1',
  email: 'vet@klinik.id',
  fullName: 'drh. Rina',
  principalType: 'TENANT_STAFF',
  organizationId: ORG_ID,
  activeBranchId: BRANCH_ID,
  mfaVerified: false,
  transport: 'BEARER',
  allowedBranchIds: [BRANCH_ID],
  effectivePermissions: ['clinical.vaccination.write'],
};

function makeVaccinationRow(overrides: Record<string, unknown> = {}) {
  return {
    id: VAC_ID,
    organization_id: ORG_ID,
    branch_id: BRANCH_ID,
    branch_name: 'Cabang Kemang',
    pet_id: PET_ID,
    pet_name: 'Mochi',
    species_name: 'Kucing',
    owner_name: 'Andi',
    encounter_id: null,
    vaccine_name: 'Tricat Trio',
    manufacturer: 'MSD',
    batch_number: 'LOT-01',
    dose_description: '1 ml',
    administered_at: new Date('2026-10-10T15:30:00.000Z'),
    next_due_date: new Date('2027-10-10T00:00:00.000Z'),
    administered_by_user_id: USER_ID,
    administered_by_name: 'drh. Rina',
    provenance: 'CLINICIAN_VERIFIED',
    is_shared_with_customer: true,
    notes: null,
    ...overrides,
  };
}

function createHarness(queryImpl?: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }>) {
  const clientQuery = jest.fn(queryImpl ?? (async () => ({ rows: [] })));
  const fakeClient = { query: clientQuery } as unknown as PoolClient;
  const prisma = {
    withTenantTransaction: jest.fn(async (_orgId: string, fn: (c: PoolClient) => Promise<unknown>) =>
      fn(fakeClient),
    ),
  };
  const service = new ClinicalService(
    prisma as never,
    {} as never,
    {} as never,
    { recordInTx: jest.fn().mockResolvedValue(undefined) } as never,
    {} as never,
    { dispatchVaccinationBestEffort: jest.fn() } as never,
  );
  return { service, prisma, clientQuery };
}

describe('ClinicalService vaccination date range validation (Temuan #12)', () => {
  it('SELECT_VACCINATION_FOR_UPDATE_SQL selects administered_at for update range checks', () => {
    expect(SELECT_VACCINATION_FOR_UPDATE_SQL).toContain('administered_at');
  });

  it('createVaccination rejects next_due_date earlier than administered_at with 422 VALIDATION_ERROR', async () => {
    const { service, prisma } = createHarness();

    await expect(
      service.createVaccination(AUTH_CTX, {
        pet_id: PET_ID,
        vaccine_name: 'Tricat Trio',
        administered_at: '2026-10-15T10:00:00.000Z',
        next_due_date: '2026-10-14',
      }),
    ).rejects.toMatchObject({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'VALIDATION_ERROR',
      message:
        'Tanggal jadwal vaksin berikutnya (booster) tidak boleh lebih awal dari tanggal pemberian vaksin.',
    });
    expect(prisma.withTenantTransaction).not.toHaveBeenCalled();
  });

  it('createVaccination rejects past next_due_date when administered_at is omitted (defaults to NOW)', async () => {
    const { service, prisma } = createHarness();

    await expect(
      service.createVaccination(AUTH_CTX, {
        pet_id: PET_ID,
        vaccine_name: 'Rabies',
        next_due_date: '2020-01-01',
      }),
    ).rejects.toMatchObject({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'VALIDATION_ERROR',
    });
    expect(prisma.withTenantTransaction).not.toHaveBeenCalled();
  });

  it('createVaccination allows next_due_date on the same calendar day as administered_at timestamp', async () => {
    const row = makeVaccinationRow({
      administered_at: new Date('2026-10-10T15:30:00.000Z'),
      next_due_date: new Date('2026-10-10T00:00:00.000Z'),
    });
    const { service } = createHarness(async (sql) => {
      if (sql === CREATE_ENCOUNTER_SELECT_PETS_SQL) return { rows: [{ id: PET_ID }] };
      if (sql === CREATE_VACCINATION_INSERT_VACCINATION_RECORDS_SQL) return { rows: [row] };
      if (sql === GET_VACCINATION_BY_ID_SQL) return { rows: [row] };
      return { rows: [] };
    });

    const created = await service.createVaccination(AUTH_CTX, {
      pet_id: PET_ID,
      vaccine_name: 'Tricat Trio',
      administered_at: '2026-10-10T15:30:00.000Z',
      next_due_date: '2026-10-10',
    });

    expect(created.next_due_date).toBe('2026-10-10');
  });

  it('updateVaccination rejects next_due_date earlier than existing administered_at', async () => {
    const { service } = createHarness(async (sql) => {
      if (sql === SELECT_VACCINATION_FOR_UPDATE_SQL) {
        return {
          rows: [
            {
              id: VAC_ID,
              branch_id: BRANCH_ID,
              pet_id: PET_ID,
              vaccine_name: 'Tricat Trio',
              administered_at: new Date('2026-10-10T09:00:00.000Z'),
              next_due_date: new Date('2027-10-10T00:00:00.000Z'),
            },
          ],
        };
      }
      return { rows: [] };
    });

    await expect(
      service.updateVaccination(AUTH_CTX, VAC_ID, {
        next_due_date: '2026-10-09',
      }),
    ).rejects.toMatchObject({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'VALIDATION_ERROR',
      message:
        'Tanggal jadwal vaksin berikutnya (booster) tidak boleh lebih awal dari tanggal pemberian vaksin.',
    });
  });

  it('updateVaccination rejects administered_at moved after existing next_due_date', async () => {
    const { service } = createHarness(async (sql) => {
      if (sql === SELECT_VACCINATION_FOR_UPDATE_SQL) {
        return {
          rows: [
            {
              id: VAC_ID,
              branch_id: BRANCH_ID,
              pet_id: PET_ID,
              vaccine_name: 'Tricat Trio',
              administered_at: new Date('2026-10-10T09:00:00.000Z'),
              next_due_date: new Date('2026-11-10T00:00:00.000Z'),
            },
          ],
        };
      }
      return { rows: [] };
    });

    await expect(
      service.updateVaccination(AUTH_CTX, VAC_ID, {
        administered_at: '2026-12-01T09:00:00.000Z',
      }),
    ).rejects.toMatchObject({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'VALIDATION_ERROR',
    });
  });

  it('updateVaccination allows clearing next_due_date to null', async () => {
    const updatedRow = makeVaccinationRow({ next_due_date: null });
    const { service } = createHarness(async (sql) => {
      if (sql === SELECT_VACCINATION_FOR_UPDATE_SQL) {
        return {
          rows: [
            {
              id: VAC_ID,
              branch_id: BRANCH_ID,
              pet_id: PET_ID,
              vaccine_name: 'Tricat Trio',
              administered_at: new Date('2026-10-10T09:00:00.000Z'),
              next_due_date: new Date('2027-10-10T00:00:00.000Z'),
            },
          ],
        };
      }
      if (sql === GET_VACCINATION_BY_ID_SQL) {
        return { rows: [updatedRow] };
      }
      return { rows: [{ id: VAC_ID }] };
    });

    const result = await service.updateVaccination(AUTH_CTX, VAC_ID, { next_due_date: null });
    expect(result.next_due_date).toBeNull();
  });
});
