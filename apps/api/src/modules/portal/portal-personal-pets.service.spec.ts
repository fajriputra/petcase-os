import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import type { PrismaService } from '../../database/prisma.service';
import type { AuditService } from '../audit/audit.service';
import type { BranchShowcaseService } from '../ecommerce/branch-showcase.service';
import {
  PortalPersonalPetsService,
  type ClinicPetSummaryRow,
} from './portal-personal-pets.service';
import type { UserPetDbRow } from './portal-personal-pets.types';

const mockAuth: AuthContext = {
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

const now = new Date('2026-12-30T10:00:00.000Z');

function makeUserPetRow(overrides: Partial<UserPetDbRow> = {}): UserPetDbRow {
  return {
    id: 'aaaa1111-1111-4111-8111-111111111111',
    owner_user_id: mockAuth.userId,
    name: 'Mochi',
    species_code: 'CAT',
    species_label: 'Kucing',
    breed_name: 'British Shorthair',
    gender: 'FEMALE',
    is_neutered: true,
    birth_date: new Date('2024-05-01T00:00:00.000Z'),
    color: 'Abu-abu',
    microchip_no: '900118001234567',
    photo_url: '/api/v1/public/media/valid.sig',
    allergies_note: 'Sensitif ayam',
    temperament_note: 'Jinak',
    latest_weight_kg: '4.20',
    latest_weight_measured_at: now,
    weight_logs_count: 1,
    vaccine_logs_count: 1,
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}

function makeDeps() {
  const queryGlobal = jest.fn();
  const txQuery = jest.fn();
  const portalQuery = jest.fn();
  const tenantQuery = jest.fn();

  const prisma = {
    queryGlobal,
    withGlobalTransaction: jest.fn(
      async (fn: (client: { query: typeof txQuery }) => Promise<unknown>) =>
        fn({ query: txQuery }),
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

  const audit = {
    recordBestEffort: jest.fn().mockResolvedValue(undefined),
    recordInTx: jest.fn().mockResolvedValue(undefined),
  } as unknown as AuditService;

  const showcase = {
    uploadGlobalPublicImage: jest.fn().mockResolvedValue({
      assetId: 'asset-1',
      objectKey: `portal-pets/${mockAuth.userId}/asset-1.jpg`,
      signedUrl: '/api/v1/public/media/signed-token.sig',
      mimeType: 'image/jpeg',
      sizeBytes: 12345,
    }),
    verifySignedPublicMediaUrl: jest.fn().mockReturnValue({
      objectKey: `portal-pets/${mockAuth.userId}/asset-1.jpg`,
      mimeType: 'image/jpeg',
    }),
  } as unknown as BranchShowcaseService;

  const service = new PortalPersonalPetsService(prisma, audit, showcase);
  return { service, prisma, queryGlobal, txQuery, portalQuery, tenantQuery, audit, showcase };
}

describe('PortalPersonalPetsService', () => {
  it('creates personal pet with default species label and initial weight log', async () => {
    const { service, txQuery, audit } = makeDeps();
    const row = makeUserPetRow({ photo_url: null });
    txQuery
      .mockResolvedValueOnce({ rows: [row] }) // INSERT user_pets
      .mockResolvedValueOnce({ rows: [{ id: 'w-1' }] }); // INSERT initial weight log

    const result = await service.createPersonalPet(mockAuth, {
      name: 'Mochi',
      species_code: 'cat',
      initial_weight_kg: 4.2,
    });

    expect(result.name).toBe('Mochi');
    expect(result.species_code).toBe('CAT');
    expect(result.species_label).toBe('Kucing');
    expect(result.weight_logs_count).toBe(1);
    expect(txQuery).toHaveBeenCalledTimes(2);
    expect(txQuery.mock.calls[0]?.[1]?.[2]).toBe('CAT');
    expect(txQuery.mock.calls[0]?.[1]?.[3]).toBe('Kucing');
    expect(audit.recordBestEffort).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'PORTAL_PERSONAL_PET_CREATED' }),
    );
  });

  it('uploads pet photo under portal-pets folder and rejects empty payload', async () => {
    const { service, showcase } = makeDeps();

    const uploaded = await service.uploadPersonalPetPhoto(mockAuth, {
      base64: 'iVBORw0KGgo=',
      mime_type: 'image/png',
    });

    expect(uploaded.url).toBe('/api/v1/public/media/signed-token.sig');
    expect(showcase.uploadGlobalPublicImage).toHaveBeenCalledWith({
      ownerUserId: mockAuth.userId,
      folder: 'portal-pets',
      dataUrl: 'iVBORw0KGgo=',
    });

    await expect(service.uploadPersonalPetPhoto(mockAuth, {})).rejects.toBeInstanceOf(
      DomainException,
    );
  });

  it('adds and deletes self weight logs while recalculating latest_weight_kg on user_pets', async () => {
    const { service, txQuery } = makeDeps();
    const petId = 'aaaa1111-1111-4111-8111-111111111111';
    const logId = 'bbbb1111-1111-4111-8111-111111111111';

    // Add weight log
    txQuery
      .mockResolvedValueOnce({ rows: [{ id: petId }] }) // lock user_pet
      .mockResolvedValueOnce({
        rows: [
          {
            id: logId,
            user_pet_id: petId,
            owner_user_id: mockAuth.userId,
            weight_kg: '4.50',
            measured_at: now,
            note: 'Timbang rumah',
            created_at: now,
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [{ weight_kg: '4.50', measured_at: now }] }) // latest weight
      .mockResolvedValueOnce({ rows: [] }); // update user_pets

    const added = await service.addWeightLog(mockAuth, petId, {
      weight_kg: 4.5,
      note: 'Timbang rumah',
    });
    expect(added.source).toBe('SELF_RECORDED');
    expect(added.weight_kg).toBe('4.50');
    expect(txQuery.mock.calls[3]?.[1]).toEqual([petId, '4.50', now]);

    // Delete last weight log -> resets latest_weight_kg to null
    txQuery.mockReset();
    txQuery
      .mockResolvedValueOnce({ rows: [{ id: petId }] })
      .mockResolvedValueOnce({ rows: [{ id: logId }] })
      .mockResolvedValueOnce({ rows: [] }) // no remaining weight logs
      .mockResolvedValueOnce({ rows: [] });

    const deleted = await service.deleteWeightLog(mockAuth, petId, logId);
    expect(deleted).toEqual({
      deleted: true,
      id: logId,
      latest_weight_kg: null,
      latest_weight_measured_at: null,
    });
    expect(txQuery.mock.calls[3]?.[1]).toEqual([petId, null, null]);
  });

  it('adds self-recorded vaccine logs with is_official_certificate_eligible = false', async () => {
    const { service, queryGlobal } = makeDeps();
    const petId = 'aaaa1111-1111-4111-8111-111111111111';

    queryGlobal
      .mockResolvedValueOnce({ rows: [{ id: petId }] })
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'vac-1',
            user_pet_id: petId,
            owner_user_id: mockAuth.userId,
            record_kind: 'VACCINE',
            vaccine_name: 'Tricat Trio',
            administered_at: new Date('2026-10-01T00:00:00.000Z'),
            next_due_date: new Date('2027-10-01T00:00:00.000Z'),
            clinic_or_vet_note: 'Klinik Hewan Lama',
            book_photo_url: null,
            notes: 'Dari buku vaksin lama',
            created_at: now,
            updated_at: now,
          },
        ],
      });

    const vac = await service.addVaccineLog(mockAuth, petId, {
      vaccine_name: 'Tricat Trio',
      administered_at: '2026-10-01',
      next_due_date: '2027-10-01',
      clinic_or_vet_note: 'Klinik Hewan Lama',
    });

    expect(vac.source).toBe('SELF_RECORDED');
    expect(vac.is_official_certificate_eligible).toBe(false);
    expect(vac.administered_at).toBe('2026-10-01');
  });

  it('ranks merge suggestions by MICROCHIP, then NAME_AND_SPECIES, then MANUAL_CANDIDATE', async () => {
    const { service, queryGlobal, portalQuery, tenantQuery } = makeDeps();

    queryGlobal
      .mockResolvedValueOnce({
        rows: [
          {
            id: mockAuth.userId,
            email: mockAuth.email,
            full_name: mockAuth.fullName,
            phone: '+6281284112233',
            principal_type: 'PORTAL_CUSTOMER',
            email_verified_at: now,
            phone_verified_at: now,
          },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          makeUserPetRow({
            id: 'up-mochi',
            name: 'Mochi',
            species_code: 'CAT',
            microchip_no: 'CHIP-999',
          }),
          makeUserPetRow({
            id: 'up-bruno',
            name: 'Bruno',
            species_code: 'DOG',
            microchip_no: null,
          }),
        ],
      });

    portalQuery.mockResolvedValueOnce({
      rows: [
        {
          organization_id: 'org-1',
          organization_name: 'Klinik A',
          organization_slug: 'klinik-a',
          customer_id: 'cust-1',
          customer_code: 'CUST-1',
          customer_name: 'Budi',
          loyalty_points_balance: 0,
          loyalty_tier: null,
          portal_user_id: mockAuth.userId,
        },
      ],
    });

    tenantQuery.mockResolvedValueOnce({
      rows: [
        {
          clinic_pet_id: 'cp-manual',
          organization_id: 'org-1',
          customer_id: 'cust-1',
          clinic_pet_name: 'Oren',
          species_code: 'CAT',
          species_name: 'Kucing',
          breed_name: null,
          microchip_no: null,
        },
        {
          clinic_pet_id: 'cp-name',
          organization_id: 'org-1',
          customer_id: 'cust-1',
          clinic_pet_name: 'bruno',
          species_code: 'DOG',
          species_name: 'Anjing',
          breed_name: 'Poodle',
          microchip_no: null,
        },
        {
          clinic_pet_id: 'cp-chip',
          organization_id: 'org-1',
          customer_id: 'cust-1',
          clinic_pet_name: 'Mochi II',
          species_code: 'CAT',
          species_name: 'Kucing',
          breed_name: null,
          microchip_no: 'chip-999',
        },
      ],
    });

    const suggestions = await service.listMergeSuggestions(mockAuth);
    expect(suggestions.map((s) => s.match_confidence)).toEqual([
      'MICROCHIP',
      'NAME_AND_SPECIES',
      'MANUAL_CANDIDATE',
    ]);
    expect(suggestions.map((s) => s.match_reason)).toEqual([
      'MICROCHIP',
      'NAME_AND_SPECIES',
      'MANUAL_CANDIDATE',
    ]);
    expect(suggestions[0]?.user_pet_id).toBe('up-mochi');
    expect(suggestions[1]?.user_pet_id).toBe('up-bruno');
    expect(suggestions[2]?.user_pet_id).toBe('up-mochi');
    expect(suggestions[2]?.species_label).toBe('Kucing');
  });

  it('deduplicates unified personal pets and unlinked clinic pets with zero duplicates', async () => {
    const { service, queryGlobal } = makeDeps();
    const userPet = makeUserPetRow({
      id: 'up-1',
      name: 'Mochi',
      latest_weight_kg: '4.10',
      latest_weight_measured_at: new Date('2026-12-01T00:00:00.000Z'),
      vaccine_logs_count: 1,
    });
    const standaloneUserPet = makeUserPetRow({
      id: 'up-2',
      name: 'Boba',
      species_code: 'DOG',
      species_label: 'Anjing',
      vaccine_logs_count: 0,
    });
    queryGlobal.mockResolvedValueOnce({ rows: [userPet, standaloneUserPet] });

    const clinicPets: ClinicPetSummaryRow[] = [
      {
        id: 'cp-linked-1',
        user_pet_id: 'up-1',
        organization_id: 'org-1',
        organization_name: 'Klinik A',
        organization_slug: 'klinik-a',
        primary_branch_name: 'Cabang A',
        customer_id: 'cust-1',
        name: 'Mochi',
        species_code: 'CAT',
        species_name: 'Kucing',
        breed_name: 'British Shorthair',
        gender: 'FEMALE',
        is_neutered: true,
        birth_date: '2024-05-01',
        microchip_no: '900118001234567',
        color: 'Abu-abu',
        latest_weight_kg: '4.60',
        latest_weight_measured_at: '2026-12-20T00:00:00.000Z',
        active_allergies_count: 1,
        vaccinations_count: 2,
      },
      {
        id: 'cp-linked-2',
        user_pet_id: 'up-1',
        organization_id: 'org-2',
        organization_name: 'Klinik B',
        organization_slug: 'klinik-b',
        primary_branch_name: 'Cabang B',
        customer_id: 'cust-2',
        name: 'Mochi',
        species_code: 'CAT',
        species_name: 'Kucing',
        breed_name: 'British Shorthair',
        gender: 'FEMALE',
        is_neutered: true,
        birth_date: '2024-05-01',
        microchip_no: '900118001234567',
        color: 'Abu-abu',
        latest_weight_kg: '4.40',
        latest_weight_measured_at: '2026-12-10T00:00:00.000Z',
        active_allergies_count: 0,
        vaccinations_count: 1,
      },
      {
        id: 'cp-unlinked',
        user_pet_id: null,
        organization_id: 'org-1',
        organization_name: 'Klinik A',
        organization_slug: 'klinik-a',
        primary_branch_name: 'Cabang A',
        customer_id: 'cust-1',
        name: 'Ciko',
        species_code: 'BIRD',
        species_name: 'Burung',
        breed_name: 'Lovebird',
        gender: 'MALE',
        is_neutered: null,
        birth_date: null,
        microchip_no: null,
        color: 'Hijau',
        latest_weight_kg: '0.05',
        latest_weight_measured_at: '2026-12-15T00:00:00.000Z',
        active_allergies_count: 0,
        vaccinations_count: 0,
      },
    ];

    const list = await service.buildUnifiedPetSummaries(mockAuth.userId, clinicPets);
    expect(list).toHaveLength(3);

    const unifiedMochi = list.find((p) => p.id === 'up-1');
    expect(unifiedMochi?.source).toBe('UNIFIED');
    expect(unifiedMochi?.linked_clinics).toHaveLength(2);
    expect(unifiedMochi?.latest_weight_kg).toBe('4.60');
    expect(unifiedMochi?.vaccinations_count).toBe(4); // 2 + 1 clinic + 1 self
    expect(unifiedMochi?.active_allergies_count).toBe(1);

    const personalBoba = list.find((p) => p.id === 'up-2');
    expect(personalBoba?.source).toBe('PERSONAL_ONLY');
    expect(personalBoba?.linked_clinics).toHaveLength(0);

    const clinicCiko = list.find((p) => p.id === 'cp-unlinked');
    expect(clinicCiko?.source).toBe('CLINIC_LINKED');
    expect(clinicCiko?.user_pet_id).toBeNull();
    expect(clinicCiko?.primary_clinic_pet_id).toBe('cp-unlinked');
  });

  it('merges self-recorded and clinic-verified records in UnifiedPetPassportView', async () => {
    const { service, queryGlobal, tenantQuery } = makeDeps();
    const userPet = makeUserPetRow({ id: 'up-1' });

    queryGlobal
      .mockResolvedValueOnce({ rows: [userPet] }) // PERSONAL_PETS_SELECT_BY_ID_SQL
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'sw-1',
            user_pet_id: 'up-1',
            owner_user_id: mockAuth.userId,
            weight_kg: '4.10',
            measured_at: new Date('2026-12-01T00:00:00.000Z'),
            note: 'Timbang mandiri',
            created_at: now,
          },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'sv-1',
            user_pet_id: 'up-1',
            owner_user_id: mockAuth.userId,
            record_kind: 'DEWORMING',
            vaccine_name: 'Drontal Cat',
            administered_at: new Date('2026-11-01T00:00:00.000Z'),
            next_due_date: null,
            clinic_or_vet_note: 'Beli sendiri',
            book_photo_url: null,
            notes: null,
            created_at: now,
            updated_at: now,
          },
        ],
      });

    // 1st tenant tx: loadLinkedClinicPetsByUserPetIds
    tenantQuery
      .mockResolvedValueOnce({ rows: [{ name: 'Cabang Kemang' }] })
      .mockResolvedValueOnce({
        rows: [
          {
            clinic_pet_id: 'cp-1',
            user_pet_id: 'up-1',
            organization_id: 'org-1',
            customer_id: 'cust-1',
            clinic_pet_name: 'Mochi',
            species_code: 'CAT',
            species_name: 'Kucing',
            breed_name: 'British Shorthair',
            microchip_no: '900118001234567',
          },
        ],
      })
      // 2nd tenant tx: clinic passport records
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'cv-1',
            vaccine_name: 'Rabies',
            manufacturer: 'Zoetis',
            batch_number: 'RB-22',
            dose_description: '1 ml',
            administered_at: '2026-12-15T08:00:00.000Z',
            next_due_date: '2027-12-15',
            provenance: 'CLINICIAN_VERIFIED',
            notes: null,
            branch_name: 'Cabang Kemang',
            administered_by_name: 'Drh. Rani',
          },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'cw-1',
            encounter_id: 'enc-1',
            weight_kg: '4.35',
            provenance: 'CLINICIAN_VERIFIED',
            measured_at: '2026-12-15T08:00:00.000Z',
          },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'al-1',
            allergen_name: 'Penicillin',
            allergen_category: 'DRUG',
            reaction: 'Ruam',
            severity: 'MODERATE',
            provenance: 'CLINICIAN_VERIFIED',
            notes: null,
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] }) // encounters
      .mockResolvedValueOnce({ rows: [] }); // prescriptions

    const passport = await service.buildUnifiedPassportForUserPet(
      {
        id: mockAuth.userId,
        email: mockAuth.email,
        full_name: mockAuth.fullName,
        phone: '+6281284112233',
        principal_type: 'PORTAL_CUSTOMER',
        email_verified_at: now.toISOString(),
        phone_verified_at: now.toISOString(),
      },
      [
        {
          organization_id: 'org-1',
          organization_name: 'Klinik Satwa Kemang',
          organization_slug: 'klinik-satwa-kemang',
          customer_id: 'cust-1',
          customer_code: 'CUST-001',
          customer_name: 'Budi Pemilik',
          loyalty_points_balance: 100,
          loyalty_tier: 'SILVER',
          is_explicitly_linked: true,
        },
      ],
      'up-1',
    );

    expect(passport.linked_clinics).toHaveLength(1);
    expect(passport.vaccinations).toHaveLength(2);
    expect(passport.vaccinations[0]).toMatchObject({
      vaccine_name: 'Rabies',
      source: 'CLINIC_VERIFIED',
      is_official_certificate_eligible: true,
      clinic_name: 'Klinik Satwa Kemang',
    });
    expect(passport.vaccinations[1]).toMatchObject({
      vaccine_name: 'Drontal Cat',
      source: 'SELF_RECORDED',
      is_official_certificate_eligible: false,
      record_kind: 'DEWORMING',
    });
    expect(passport.weight_history).toHaveLength(2);
    expect(passport.weight_history[0]?.source).toBe('CLINIC_VERIFIED');
    expect(passport.weight_history[1]?.source).toBe('SELF_RECORDED');
    expect(passport.allergies[0]).toMatchObject({
      allergen_name: 'Penicillin',
      clinic_name: 'Klinik Satwa Kemang',
      source: 'CLINIC_VERIFIED',
    });
  });

  it('rejects linkClinicPet with 409 if clinic pet is already linked to a different user_pet', async () => {
    const { service, queryGlobal, portalQuery, tenantQuery } = makeDeps();
    queryGlobal
      .mockResolvedValueOnce({ rows: [{ id: 'up-1' }] })
      .mockResolvedValueOnce({
        rows: [
          {
            id: mockAuth.userId,
            email: mockAuth.email,
            full_name: mockAuth.fullName,
            phone: null,
            principal_type: 'PORTAL_CUSTOMER',
            email_verified_at: now,
            phone_verified_at: null,
          },
        ],
      });
    portalQuery.mockResolvedValueOnce({
      rows: [
        {
          organization_id: 'org-1',
          organization_name: 'Klinik A',
          organization_slug: 'klinik-a',
          customer_id: 'cust-1',
          customer_code: 'CUST-1',
          customer_name: 'Budi',
          loyalty_points_balance: 0,
          loyalty_tier: null,
          portal_user_id: mockAuth.userId,
        },
      ],
    });
    tenantQuery.mockResolvedValueOnce({
      rows: [{ id: 'cp-1', user_pet_id: 'up-other' }],
    });

    await expect(
      service.linkClinicPet(mockAuth, 'up-1', {
        organization_id: 'org-1',
        clinic_pet_id: 'cp-1',
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('rejects addVaccineLog with 422 VALIDATION_ERROR when next_due_date is earlier than administered_at', async () => {
    const { service, queryGlobal } = makeDeps();
    const petId = 'aaaa1111-1111-4111-8111-111111111111';

    await expect(
      service.addVaccineLog(mockAuth, petId, {
        vaccine_name: 'Rabies',
        administered_at: '2026-10-15',
        next_due_date: '2026-10-14',
      }),
    ).rejects.toMatchObject({
      status: 422,
      code: 'VALIDATION_ERROR',
      message:
        'Tanggal jadwal vaksin berikutnya (booster) tidak boleh lebih awal dari tanggal pemberian vaksin.',
    });
    expect(queryGlobal).not.toHaveBeenCalled();
  });

  it('allows addVaccineLog when next_due_date equals administered_at', async () => {
    const { service, queryGlobal } = makeDeps();
    const petId = 'aaaa1111-1111-4111-8111-111111111111';

    queryGlobal
      .mockResolvedValueOnce({ rows: [{ id: petId }] })
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'vac-same-day',
            user_pet_id: petId,
            owner_user_id: mockAuth.userId,
            record_kind: 'VACCINE',
            vaccine_name: 'Rabies',
            administered_at: new Date('2026-10-15T00:00:00.000Z'),
            next_due_date: new Date('2026-10-15T00:00:00.000Z'),
            clinic_or_vet_note: null,
            book_photo_url: null,
            notes: null,
            created_at: now,
            updated_at: now,
          },
        ],
      });

    const vac = await service.addVaccineLog(mockAuth, petId, {
      vaccine_name: 'Rabies',
      administered_at: '2026-10-15',
      next_due_date: '2026-10-15',
    });

    expect(vac.administered_at).toBe('2026-10-15');
    expect(vac.next_due_date).toBe('2026-10-15');
  });
});
