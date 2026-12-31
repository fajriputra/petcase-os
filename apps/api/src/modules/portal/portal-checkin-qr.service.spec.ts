import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import type { DocumentSequenceService } from '../../common/sequences/document-sequence.service';
import type { AppConfigService } from '../../config/app-config.service';
import type { PrismaService } from '../../database/prisma.service';
import type { AuditService } from '../audit/audit.service';
import {
  PortalCheckinQrService,
  extractCheckinTokenCode,
  generateCheckinTokenCode,
} from './portal-checkin-qr.service';

const parentAuth: AuthContext = {
  userId: '11111111-1111-4111-8111-111111111111',
  sessionId: '22222222-2222-4222-8222-222222222222',
  email: 'parent@pawsnora.test',
  fullName: 'Budi Pemilik',
  principalType: 'PORTAL_CUSTOMER',
  mfaVerified: false,
  transport: 'BEARER',
  allowedBranchIds: [],
  effectivePermissions: [],
};

const staffAuth: AuthContext = {
  userId: '33333333-3333-4333-8333-333333333333',
  sessionId: '44444444-4444-4444-8444-444444444444',
  email: 'frontdesk@klinik-baru.test',
  fullName: 'Siti Resepsionis',
  principalType: 'TENANT_STAFF',
  mfaVerified: false,
  transport: 'COOKIE',
  organizationId: '55555555-5555-4555-8555-555555555555',
  activeBranchId: '66666666-6666-4666-8666-666666666666',
  allowedBranchIds: ['66666666-6666-4666-8666-666666666666'],
  effectivePermissions: ['customer.read', 'customer.manage'],
};

function makeDeps(ttlSeconds = 600) {
  const queryGlobal = jest.fn();
  const globalTxQuery = jest.fn();
  const portalQuery = jest.fn();
  const tenantQuery = jest.fn();

  const prisma = {
    queryGlobal,
    withGlobalTransaction: jest.fn(
      async (fn: (client: { query: typeof globalTxQuery }) => Promise<unknown>) =>
        fn({ query: globalTxQuery }),
    ),
    withPortalUserTransaction: jest.fn(
      async (
        _ctx: unknown,
        fn: (client: { query: typeof portalQuery }) => Promise<unknown>,
      ) => fn({ query: portalQuery }),
    ),
    withTenantTransaction: jest.fn(
      async (
        _orgId: string,
        fn: (client: { query: typeof tenantQuery }) => Promise<unknown>,
      ) => fn({ query: tenantQuery }),
    ),
  } as unknown as PrismaService;

  const config = {
    get: jest.fn((key: string) => {
      if (key === 'QR_CHECKIN_TOKEN_TTL_SECONDS') return ttlSeconds;
      return '';
    }),
  } as unknown as AppConfigService;

  const sequences = {
    nextInTx: jest.fn().mockResolvedValue({ sequenceNumber: 7, formattedCode: 'CUST-202612-0007' }),
    currentYearMonthPeriod: jest.fn().mockReturnValue('202612'),
  } as unknown as DocumentSequenceService;

  const audit = {
    recordBestEffort: jest.fn().mockResolvedValue(undefined),
    recordInTx: jest.fn().mockResolvedValue(undefined),
  } as unknown as AuditService;

  const service = new PortalCheckinQrService(prisma, config, sequences, audit);
  return {
    service,
    prisma,
    queryGlobal,
    globalTxQuery,
    portalQuery,
    tenantQuery,
    sequences,
    audit,
  };
}

describe('PortalCheckinQrService', () => {
  it('generates and extracts PCO-CHK- tokens cleanly', () => {
    const code = generateCheckinTokenCode();
    expect(code).toMatch(/^PCO-CHK-[A-Z0-9]{10}$/);
    expect(extractCheckinTokenCode(`pawsnora:checkin:${code}`)).toBe(code);
    expect(extractCheckinTokenCode(`  ${code.toLowerCase()}  `)).toBe(code);
  });

  it('creates a 10-min token after revoking prior active tokens for the user', async () => {
    const { service, globalTxQuery, audit } = makeDeps(600);
    const expiresAt = new Date(Date.now() + 600_000);

    globalTxQuery
      .mockResolvedValueOnce({ rowCount: 1, rows: [] }) // revoke old tokens
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'tok-1',
            token_code: 'PCO-CHK-ABC1234567',
            selected_user_pet_id: null,
            share_cross_clinic_summary: true,
            expires_at: expiresAt,
          },
        ],
      });

    const created = await service.createToken(parentAuth, {
      share_cross_clinic_summary: true,
    });

    expect(created.token_code).toBe('PCO-CHK-ABC1234567');
    expect(created.ttl_seconds).toBe(600);
    expect(created.share_cross_clinic_summary).toBe(true);
    expect(created.qr_payload).toBe('pawsnora:checkin:PCO-CHK-ABC1234567');
    expect(globalTxQuery).toHaveBeenCalledTimes(2);
    expect(String(globalTxQuery.mock.calls[0]?.[0])).toContain('SET revoked_at = NOW()');
    expect(audit.recordBestEffort).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'PORTAL_CHECKIN_QR_GENERATED' }),
    );
  });

  it('rejects expired and revoked tokens on resolve', async () => {
    const { service, queryGlobal } = makeDeps();

    // Expired
    queryGlobal.mockResolvedValueOnce({
      rows: [
        {
          id: 'tok-exp',
          token_code: 'PCO-CHK-EXPIRED123',
          owner_user_id: parentAuth.userId,
          selected_user_pet_id: null,
          share_cross_clinic_summary: false,
          expires_at: new Date(Date.now() - 5_000),
          revoked_at: null,
          owner_full_name: 'Budi',
          owner_email: 'budi@test.id',
          owner_phone: '+6281284112233',
          owner_phone_normalized: '+6281284112233',
          email_verified_at: new Date(),
          phone_verified_at: new Date(),
          owner_is_active: true,
        },
      ],
    });

    await expect(
      service.resolveForClinicStaff(staffAuth, { token_code: 'PCO-CHK-EXPIRED123' }),
    ).rejects.toMatchObject({
      status: 422,
      details: [{ field: 'token_code', code: 'QR_TOKEN_EXPIRED' }],
    });

    // Revoked
    queryGlobal.mockResolvedValueOnce({
      rows: [
        {
          id: 'tok-rev',
          token_code: 'PCO-CHK-REVOKED123',
          owner_user_id: parentAuth.userId,
          selected_user_pet_id: null,
          share_cross_clinic_summary: false,
          expires_at: new Date(Date.now() + 60_000),
          revoked_at: new Date(),
          owner_full_name: 'Budi',
          owner_email: 'budi@test.id',
          owner_phone: '+6281284112233',
          owner_phone_normalized: '+6281284112233',
          email_verified_at: new Date(),
          phone_verified_at: new Date(),
          owner_is_active: true,
        },
      ],
    });

    await expect(
      service.resolveForClinicStaff(staffAuth, { token_code: 'PCO-CHK-REVOKED123' }),
    ).rejects.toMatchObject({
      status: 422,
      details: [{ field: 'token_code', code: 'QR_TOKEN_REVOKED' }],
    });
  });

  it('enforces UU PDP opt-in: never loads cross-clinic data when share_cross_clinic_summary is false', async () => {
    const { service, prisma, queryGlobal, tenantQuery, audit } = makeDeps();
    const future = new Date(Date.now() + 300_000);
    const now = new Date();

    queryGlobal
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'tok-priv',
            token_code: 'PCO-CHK-PRIVATE123',
            owner_user_id: parentAuth.userId,
            selected_user_pet_id: 'up-1',
            share_cross_clinic_summary: false,
            expires_at: future,
            revoked_at: null,
            owner_full_name: 'Budi Pemilik',
            owner_email: 'parent@pawsnora.test',
            owner_phone: '0812-8411-2233',
            owner_phone_normalized: '+6281284112233',
            email_verified_at: now,
            phone_verified_at: now,
            owner_is_active: true,
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] }) // touch last_scanned_at
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'up-1',
            owner_user_id: parentAuth.userId,
            name: 'Mochi',
            species_code: 'CAT',
            species_label: 'Kucing',
            breed_name: 'Persia',
            gender: 'FEMALE',
            is_neutered: true,
            birth_date: null,
            color: 'Putih',
            microchip_no: null,
            photo_url: null,
            allergies_note: 'Alergi ayam',
            temperament_note: null,
            latest_weight_kg: '4.20',
            latest_weight_measured_at: now,
            created_at: now,
            updated_at: now,
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] }); // self vaccines

    tenantQuery
      .mockResolvedValueOnce({ rows: [] }) // existing customer in current org
      .mockResolvedValueOnce({ rows: [] }); // existing clinic pets in current org

    const resolved = await service.resolveForClinicStaff(staffAuth, {
      token_code: 'pawsnora:checkin:PCO-CHK-PRIVATE123',
    });

    expect(resolved.cross_clinic_summary).toEqual({
      shared: false,
      verified_allergies: [],
      verified_vaccinations: [],
    });
    expect(resolved.pets).toHaveLength(1);
    expect(resolved.pets[0]).toMatchObject({
      user_pet_id: 'up-1',
      already_registered: false,
      cross_clinic_summary: null,
    });
    expect(prisma.withPortalUserTransaction).not.toHaveBeenCalled();
    expect(audit.recordBestEffort).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'PORTAL_CHECKIN_QR_SCANNED',
        organizationId: staffAuth.organizationId,
        branchId: staffAuth.activeBranchId,
      }),
    );
  });

  it('loads ONLY verified allergies & vaccinations from OTHER clinics when share_cross_clinic_summary is true', async () => {
    const { service, queryGlobal, portalQuery, tenantQuery } = makeDeps();
    const future = new Date(Date.now() + 300_000);
    const now = new Date();

    queryGlobal
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'tok-optin',
            token_code: 'PCO-CHK-OPTIN12345',
            owner_user_id: parentAuth.userId,
            selected_user_pet_id: null,
            share_cross_clinic_summary: true,
            expires_at: future,
            revoked_at: null,
            owner_full_name: 'Budi Pemilik',
            owner_email: 'parent@pawsnora.test',
            owner_phone: '+6281284112233',
            owner_phone_normalized: '+6281284112233',
            email_verified_at: now,
            phone_verified_at: now,
            owner_is_active: true,
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] }) // touch
      .mockResolvedValueOnce({ rows: [] }); // user_pets

    // Current org lookup
    tenantQuery.mockResolvedValueOnce({ rows: [] });

    // Cross-clinic linked customers: includes current org (must be skipped) + other org
    portalQuery.mockResolvedValueOnce({
      rows: [
        {
          organization_id: staffAuth.organizationId,
          organization_name: 'Klinik Baru',
          customer_id: 'cust-current',
        },
        {
          organization_id: 'org-other',
          organization_name: 'Klinik Lama Sehat',
          customer_id: 'cust-other',
        },
      ],
    });

    // Other org queries: allergies & vaccinations ONLY
    tenantQuery
      .mockResolvedValueOnce({
        rows: [
          {
            clinic_pet_id: 'cp-old',
            user_pet_id: 'up-1',
            pet_name: 'Mochi',
            allergen_name: 'Amoxicillin',
            allergen_category: 'DRUG',
            reaction: 'Bengkak',
            severity: 'SEVERE',
            notes: null,
          },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          {
            clinic_pet_id: 'cp-old',
            user_pet_id: 'up-1',
            pet_name: 'Mochi',
            vaccine_name: 'FVRCP',
            manufacturer: 'MSD',
            batch_number: 'B-99',
            administered_at: now,
            next_due_date: null,
          },
        ],
      });

    const resolved = await service.resolveForClinicStaff(staffAuth, {
      token_code: 'PCO-CHK-OPTIN12345',
    });

    expect(resolved.cross_clinic_summary.shared).toBe(true);
    expect(resolved.cross_clinic_summary.verified_allergies).toHaveLength(1);
    expect(resolved.cross_clinic_summary.verified_allergies[0]?.clinic_name).toBe(
      'Klinik Lama Sehat',
    );
    expect(resolved.cross_clinic_summary.verified_vaccinations).toHaveLength(1);
    expect(resolved.cross_clinic_summary.verified_vaccinations[0]?.vaccine_name).toBe('FVRCP');
    // Ensure no SOAP/encounters/invoices queries were executed
    for (const call of tenantQuery.mock.calls) {
      const sql = String(call[0]).toLowerCase();
      expect(sql).not.toContain('encounters');
      expect(sql).not.toContain('invoices');
      expect(sql).not.toContain('prescriptions');
    }
  });

  it('registers customer, pet with copied weight, and live WAITING queue ticket in one tenant transaction', async () => {
    const { service, queryGlobal, tenantQuery, sequences } = makeDeps();
    const future = new Date(Date.now() + 300_000);
    const now = new Date('2026-12-30T10:00:00.000Z');
    const petUuid = 'aaaa1111-1111-4111-8111-111111111111';

    queryGlobal
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'tok-reg',
            token_code: 'PCO-CHK-REG1234567',
            owner_user_id: parentAuth.userId,
            selected_user_pet_id: petUuid,
            share_cross_clinic_summary: false,
            expires_at: future,
            revoked_at: null,
            owner_full_name: 'Budi Pemilik',
            owner_email: 'parent@pawsnora.test',
            owner_phone: '0812-8411-2233',
            owner_phone_normalized: '+6281284112233',
            email_verified_at: now,
            phone_verified_at: now,
            owner_is_active: true,
          },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          {
            id: petUuid,
            owner_user_id: parentAuth.userId,
            name: 'Mochi',
            species_code: 'CAT',
            species_label: 'Kucing',
            breed_name: 'Persia',
            gender: 'FEMALE',
            is_neutered: true,
            birth_date: new Date('2024-01-01T00:00:00.000Z'),
            color: 'Putih',
            microchip_no: 'CHIP-100',
            photo_url: null,
            allergies_note: null,
            temperament_note: null,
            latest_weight_kg: '4.35',
            latest_weight_measured_at: now,
            created_at: now,
            updated_at: now,
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] }); // touch last_scanned_at after tx

    tenantQuery
      .mockResolvedValueOnce({ rows: [] }) // no existing customer
      .mockResolvedValueOnce({ rows: [{ id: 'cust-new', code: 'CUST-202612-0007' }] }) // insert customer
      .mockResolvedValueOnce({ rows: [] }) // no existing clinic pet
      .mockResolvedValueOnce({ rows: [{ id: 'sp-cat' }] }) // species CAT
      .mockResolvedValueOnce({ rows: [{ id: 'br-persia' }] }) // breed Persia
      .mockResolvedValueOnce({ rows: [] }) // microchip available
      .mockResolvedValueOnce({ rows: [{ id: 'cp-new', name: 'Mochi' }] }) // insert pet
      .mockResolvedValueOnce({ rows: [] }) // insert pet_owner
      .mockResolvedValueOnce({ rows: [] }) // insert owner-reported weight
      .mockResolvedValueOnce({ rows: [{ timezone: 'Asia/Jakarta' }] }) // branch timezone
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'qt-1',
            branch_id: staffAuth.activeBranchId,
            pet_id: 'cp-new',
            queue_date: new Date('2026-12-30T00:00:00.000Z'),
            ticket_number: 'WLK-007',
            service_type: 'WALK_IN',
            status: 'WAITING',
            created_at: now,
          },
        ],
      }); // insert queue_ticket

    const res = await service.registerAtClinic(staffAuth, {
      token_code: 'PCO-CHK-REG1234567',
      create_queue_ticket: true,
      queue_notes: 'Cek rutin walk-in',
    });

    expect(res.customer_id).toBe('cust-new');
    expect(res.customer_code).toBe('CUST-202612-0007');
    expect(res.customer_created).toBe(true);
    expect(res.pets).toEqual([
      {
        user_pet_id: petUuid,
        clinic_pet_id: 'cp-new',
        pet_id: 'cp-new',
        name: 'Mochi',
        created: true,
        weight_copied: true,
      },
    ]);
    expect(res.queue_ticket).toMatchObject({
      id: 'qt-1',
      ticket_number: 'WLK-007',
      service_type: 'WALK_IN',
      status: 'WAITING',
    });
    expect(sequences.nextInTx).toHaveBeenCalledTimes(2);
    // Verify weight record used OWNER_REPORTED provenance
    const weightInsertCall = tenantQuery.mock.calls.find((c) =>
      String(c[0]).includes('pet_weight_records'),
    );
    expect(String(weightInsertCall?.[0])).toContain("'OWNER_REPORTED'");
  });

  it('throws 404 when revoking a token that does not belong to the caller', async () => {
    const { service, queryGlobal } = makeDeps();
    queryGlobal.mockResolvedValueOnce({ rows: [] });

    await expect(service.revokeToken(parentAuth, 'missing-id')).rejects.toBeInstanceOf(
      DomainException,
    );
  });
});
