import { HttpStatus, Injectable } from '@nestjs/common';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import { formatDateOnly } from '../../common/utils/format.util';
import { normalizeIndonesianPhone } from '../../common/utils/phone-normalize.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { BranchShowcaseService } from '../ecommerce/branch-showcase.service';
import {
  PORTAL_SELECT_ENCOUNTER_DIAGNOSES_BATCH_SQL,
  PORTAL_SELECT_FIRST_BRANCH_SQL,
  PORTAL_SELECT_LINKED_CUSTOMERS_SQL,
  PORTAL_SELECT_PET_ALLERGIES_SQL,
  PORTAL_SELECT_PET_FINALIZED_ENCOUNTERS_SQL,
  PORTAL_SELECT_PET_PRESCRIPTIONS_SQL,
  PORTAL_SELECT_PET_VACCINATIONS_SQL,
  PORTAL_SELECT_PET_WEIGHT_HISTORY_SQL,
  PORTAL_SELECT_PRESCRIPTION_ITEMS_BATCH_SQL,
  PORTAL_SELECT_USER_PROFILE_SQL,
} from './portal.queries';
import type {
  GetPetHealthPassportQueryRow,
  LoadUserProfileQueryRow,
  PortalHealthPassportView,
  PortalLinkedClinicView,
  PortalPetSummaryView,
  PortalPrescriptionItemView,
  PortalUserProfile,
} from './portal.types';
import type {
  CreatePersonalPetDto,
  CreatePersonalPetVaccineDto,
  CreatePersonalPetWeightDto,
  LinkClinicPetDto,
  UpdatePersonalPetDto,
  UploadPersonalPetPhotoDto,
} from './portal-personal-pets.dto';
import {
  PERSONAL_PETS_INSERT_SQL,
  PERSONAL_PETS_LIST_BY_OWNER_SQL,
  PERSONAL_PETS_LOCK_BY_ID_SQL,
  PERSONAL_PETS_SELECT_BY_ID_SQL,
  PERSONAL_PETS_SOFT_DELETE_SQL,
  PERSONAL_PET_CHECK_CLINIC_PET_OWNERSHIP_FOR_LINK_SQL,
  PERSONAL_PET_SELECT_CLINIC_PETS_BY_USER_PETS_SQL,
  PERSONAL_PET_SELECT_UNLINKED_CLINIC_PETS_SQL,
  PERSONAL_PET_SET_CLINIC_PET_USER_PET_SQL,
  PERSONAL_PET_UNLINK_CLINIC_PET_SQL,
  PERSONAL_PET_UPDATE_LATEST_WEIGHT_SQL,
  PERSONAL_PET_VACCINE_DELETE_SQL,
  PERSONAL_PET_VACCINE_INSERT_SQL,
  PERSONAL_PET_VACCINE_LIST_SQL,
  PERSONAL_PET_WEIGHT_DELETE_SQL,
  PERSONAL_PET_WEIGHT_INSERT_SQL,
  PERSONAL_PET_WEIGHT_LIST_SQL,
  PERSONAL_PET_WEIGHT_SELECT_LATEST_SQL,
  buildUpdatePersonalPetSql,
} from './portal-personal-pets.queries';
import type {
  PersonalPetCareKind,
  PortalLinkedClinicPetRef,
  PortalPersonalPetPhotoUploadView,
  PortalPersonalPetVaccineLogView,
  PortalPersonalPetView,
  PortalPersonalPetWeightLogView,
  PortalPetMergeSuggestionView,
  UnifiedPassportAllergyEntry,
  UnifiedPassportEncounterEntry,
  UnifiedPassportPrescriptionEntry,
  UnifiedPassportVaccinationEntry,
  UnifiedPassportWeightEntry,
  UserPetDbRow,
  UserPetVaccineLogDbRow,
  UserPetWeightLogDbRow,
} from './portal-personal-pets.types';

export interface UnifiedPetPassportView extends PortalHealthPassportView {
  personal_pet: PortalPersonalPetView | null;
  linked_clinics: PortalLinkedClinicPetRef[];
  vaccinations: UnifiedPassportVaccinationEntry[];
  weight_history: UnifiedPassportWeightEntry[];
  allergies: UnifiedPassportAllergyEntry[];
  encounters: UnifiedPassportEncounterEntry[];
  prescriptions: UnifiedPassportPrescriptionEntry[];
}

export interface ClinicPetSummaryRow {
  id: string;
  user_pet_id: string | null;
  organization_id: string;
  organization_name: string;
  organization_slug: string;
  primary_branch_name: string | null;
  customer_id: string;
  name: string;
  species_code: string;
  species_name: string;
  breed_name: string | null;
  gender: string;
  is_neutered: boolean | null;
  birth_date: string | null;
  microchip_no: string | null;
  color: string | null;
  latest_weight_kg: string | null;
  latest_weight_measured_at: string | null;
  active_allergies_count: number;
  vaccinations_count: number;
}

const DEFAULT_SPECIES_LABELS: Readonly<Record<string, string>> = {
  CAT: 'Kucing',
  DOG: 'Anjing',
  BIRD: 'Burung',
  RABBIT: 'Kelinci',
  HAMSTER: 'Hamster',
  REPTILE: 'Reptil',
  FISH: 'Ikan Hias',
  EXOTIC_OTHER: 'Hewan Eksotik Lainnya',
};

const MERGE_CONFIDENCE_PRIORITY: Readonly<Record<PortalPetMergeSuggestionView['match_confidence'], number>> = {
  MICROCHIP: 1,
  NAME_AND_SPECIES: 2,
  MANUAL_CANDIDATE: 3,
};

interface OrgCustomerGroup {
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  customerIds: string[];
}

@Injectable()
export class PortalPersonalPetsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly showcase: BranchShowcaseService,
  ) {}

  async listPersonalPets(auth: AuthContext): Promise<PortalPersonalPetView[]> {
    const profile = await this.loadUserProfile(auth.userId);
    const linkedClinics = await this.loadLinkedClinics(profile);
    const res = await this.prisma.queryGlobal<UserPetDbRow>(PERSONAL_PETS_LIST_BY_OWNER_SQL, [
      auth.userId,
    ]);
    if (res.rows.length === 0) {
      return [];
    }

    const userPetIds = res.rows.map((r) => r.id);
    const linkedMap = await this.loadLinkedClinicPetsByUserPetIds(linkedClinics, userPetIds);
    return res.rows.map((row) => this.mapPersonalPetRow(row, linkedMap.get(row.id) ?? []));
  }

  async createPersonalPet(
    auth: AuthContext,
    dto: CreatePersonalPetDto,
    correlationId?: string,
  ): Promise<PortalPersonalPetView> {
    const speciesCode = dto.species_code.trim().toUpperCase();
    const speciesLabel =
      dto.species_label?.trim() || DEFAULT_SPECIES_LABELS[speciesCode] || speciesCode;
    const validatedPhotoUrl = this.validateOptionalPetMediaUrl(dto.photo_url);

    const hasInitialWeight =
      dto.initial_weight_kg !== undefined && dto.initial_weight_kg !== null;
    const initialMeasuredAt = hasInitialWeight
      ? (dto.initial_weight_measured_at ?? new Date().toISOString())
      : null;

    const created = await this.prisma.withGlobalTransaction(async (client) => {
      const petRes = await client.query<UserPetDbRow>(PERSONAL_PETS_INSERT_SQL, [
        auth.userId,
        dto.name.trim(),
        speciesCode,
        speciesLabel,
        dto.breed_name?.trim() || null,
        dto.gender ?? 'UNKNOWN',
        dto.is_neutered ?? null,
        dto.birth_date ?? null,
        dto.color?.trim() || null,
        dto.microchip_no?.trim() || null,
        validatedPhotoUrl,
        dto.allergies_note?.trim() || null,
        dto.temperament_note?.trim() || null,
        hasInitialWeight ? dto.initial_weight_kg!.toFixed(2) : null,
        initialMeasuredAt,
      ]);
      const row = petRes.rows[0]!;

      let weightLogsCount = 0;
      if (hasInitialWeight) {
        await client.query(PERSONAL_PET_WEIGHT_INSERT_SQL, [
          row.id,
          auth.userId,
          dto.initial_weight_kg!.toFixed(2),
          initialMeasuredAt,
          dto.initial_weight_note?.trim() || 'Berat awal profil anabul',
        ]);
        weightLogsCount = 1;
      }

      return { ...row, weight_logs_count: weightLogsCount, vaccine_logs_count: 0 };
    });

    await this.audit.recordBestEffort({
      actorUserId: auth.userId,
      action: 'PORTAL_PERSONAL_PET_CREATED',
      resourceType: 'UserPet',
      resourceId: created.id,
      outcome: 'SUCCESS',
      correlationId,
      metadata: { species_code: speciesCode, has_initial_weight: hasInitialWeight },
    });

    return this.mapPersonalPetRow(created, []);
  }

  async updatePersonalPet(
    auth: AuthContext,
    petId: string,
    dto: UpdatePersonalPetDto,
    correlationId?: string,
  ): Promise<PortalPersonalPetView> {
    const sets: string[] = ['updated_at = NOW()'];
    const vals: unknown[] = [petId, auth.userId];
    let idx = 3;

    if (dto.name !== undefined) {
      sets.push(`name = $${idx++}`);
      vals.push(dto.name.trim());
    }
    if (dto.species_code !== undefined) {
      const code = dto.species_code.trim().toUpperCase();
      sets.push(`species_code = $${idx++}`);
      vals.push(code);
      if (dto.species_label === undefined) {
        sets.push(`species_label = $${idx++}`);
        vals.push(DEFAULT_SPECIES_LABELS[code] || code);
      }
    }
    if (dto.species_label !== undefined) {
      sets.push(`species_label = $${idx++}`);
      vals.push(dto.species_label.trim());
    }
    if (dto.breed_name !== undefined) {
      sets.push(`breed_name = $${idx++}`);
      vals.push(dto.breed_name?.trim() || null);
    }
    if (dto.gender !== undefined) {
      sets.push(`gender = $${idx++}`);
      vals.push(dto.gender);
    }
    if (dto.is_neutered !== undefined) {
      sets.push(`is_neutered = $${idx++}`);
      vals.push(dto.is_neutered);
    }
    if (dto.birth_date !== undefined) {
      sets.push(`birth_date = $${idx++}::date`);
      vals.push(dto.birth_date ?? null);
    }
    if (dto.color !== undefined) {
      sets.push(`color = $${idx++}`);
      vals.push(dto.color?.trim() || null);
    }
    if (dto.microchip_no !== undefined) {
      sets.push(`microchip_no = $${idx++}`);
      vals.push(dto.microchip_no?.trim() || null);
    }
    if (dto.photo_url !== undefined) {
      sets.push(`photo_url = $${idx++}`);
      vals.push(this.validateOptionalPetMediaUrl(dto.photo_url));
    }
    if (dto.allergies_note !== undefined) {
      sets.push(`allergies_note = $${idx++}`);
      vals.push(dto.allergies_note?.trim() || null);
    }
    if (dto.temperament_note !== undefined) {
      sets.push(`temperament_note = $${idx++}`);
      vals.push(dto.temperament_note?.trim() || null);
    }

    const updated = await this.prisma.queryGlobal<UserPetDbRow>(
      buildUpdatePersonalPetSql(sets.join(', ')),
      vals,
    );
    if (!updated.rows[0]) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Profil anabul pribadi tidak ditemukan.',
      });
    }

    await this.audit.recordBestEffort({
      actorUserId: auth.userId,
      action: 'PORTAL_PERSONAL_PET_UPDATED',
      resourceType: 'UserPet',
      resourceId: petId,
      outcome: 'SUCCESS',
      correlationId,
    });

    const freshRes = await this.prisma.queryGlobal<UserPetDbRow>(PERSONAL_PETS_SELECT_BY_ID_SQL, [
      petId,
      auth.userId,
    ]);
    const row = freshRes.rows[0] ?? updated.rows[0];
    const profile = await this.loadUserProfile(auth.userId);
    const linkedClinics = await this.loadLinkedClinics(profile);
    const linkedMap = await this.loadLinkedClinicPetsByUserPetIds(linkedClinics, [petId]);
    return this.mapPersonalPetRow(row, linkedMap.get(petId) ?? []);
  }

  async deletePersonalPet(
    auth: AuthContext,
    petId: string,
    correlationId?: string,
  ): Promise<{ deleted: true; id: string }> {
    const res = await this.prisma.queryGlobal<{ id: string }>(PERSONAL_PETS_SOFT_DELETE_SQL, [
      petId,
      auth.userId,
    ]);
    if (!res.rows[0]) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Profil anabul pribadi tidak ditemukan.',
      });
    }

    await this.audit.recordBestEffort({
      actorUserId: auth.userId,
      action: 'PORTAL_PERSONAL_PET_DELETED',
      resourceType: 'UserPet',
      resourceId: petId,
      outcome: 'SUCCESS',
      correlationId,
    });

    return { deleted: true, id: petId };
  }

  async uploadPersonalPetPhoto(
    auth: AuthContext,
    dto: UploadPersonalPetPhotoDto,
  ): Promise<PortalPersonalPetPhotoUploadView> {
    const rawPayload = dto.data_url?.trim() || dto.base64?.trim();
    if (!rawPayload) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Payload gambar (data_url atau base64) wajib diisi.',
      });
    }

    const uploaded = await this.showcase.uploadGlobalPublicImage({
      ownerUserId: auth.userId,
      folder: 'portal-pets',
      dataUrl: rawPayload,
    });

    return {
      asset_id: uploaded.assetId,
      url: uploaded.signedUrl,
      mime_type: uploaded.mimeType,
      size_bytes: uploaded.sizeBytes,
    };
  }

  async addWeightLog(
    auth: AuthContext,
    userPetId: string,
    dto: CreatePersonalPetWeightDto,
  ): Promise<PortalPersonalPetWeightLogView> {
    const row = await this.prisma.withGlobalTransaction(async (client) => {
      const owned = await client.query<{ id: string }>(PERSONAL_PETS_LOCK_BY_ID_SQL, [
        userPetId,
        auth.userId,
      ]);
      if (!owned.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Profil anabul pribadi tidak ditemukan.',
        });
      }

      const ins = await client.query<UserPetWeightLogDbRow>(PERSONAL_PET_WEIGHT_INSERT_SQL, [
        userPetId,
        auth.userId,
        dto.weight_kg.toFixed(2),
        dto.measured_at ?? null,
        dto.note?.trim() || null,
      ]);

      const latestRes = await client.query<{ weight_kg: string; measured_at: Date }>(
        PERSONAL_PET_WEIGHT_SELECT_LATEST_SQL,
        [userPetId],
      );
      const latest = latestRes.rows[0];
      await client.query(PERSONAL_PET_UPDATE_LATEST_WEIGHT_SQL, [
        userPetId,
        latest?.weight_kg ?? null,
        latest?.measured_at ?? null,
      ]);

      return ins.rows[0]!;
    });

    return this.mapWeightLogRow(row);
  }

  async deleteWeightLog(
    auth: AuthContext,
    userPetId: string,
    logId: string,
  ): Promise<{
    deleted: true;
    id: string;
    latest_weight_kg: string | null;
    latest_weight_measured_at: string | null;
  }> {
    return this.prisma.withGlobalTransaction(async (client) => {
      const owned = await client.query<{ id: string }>(PERSONAL_PETS_LOCK_BY_ID_SQL, [
        userPetId,
        auth.userId,
      ]);
      if (!owned.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Profil anabul pribadi tidak ditemukan.',
        });
      }

      const del = await client.query<{ id: string }>(PERSONAL_PET_WEIGHT_DELETE_SQL, [
        logId,
        userPetId,
        auth.userId,
      ]);
      if (!del.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Catatan berat badan tidak ditemukan.',
        });
      }

      const latestRes = await client.query<{ weight_kg: string; measured_at: Date }>(
        PERSONAL_PET_WEIGHT_SELECT_LATEST_SQL,
        [userPetId],
      );
      const latest = latestRes.rows[0];
      await client.query(PERSONAL_PET_UPDATE_LATEST_WEIGHT_SQL, [
        userPetId,
        latest?.weight_kg ?? null,
        latest?.measured_at ?? null,
      ]);

      return {
        deleted: true,
        id: logId,
        latest_weight_kg: latest?.weight_kg ?? null,
        latest_weight_measured_at: latest?.measured_at ? latest.measured_at.toISOString() : null,
      };
    });
  }

  async addVaccineLog(
    auth: AuthContext,
    userPetId: string,
    dto: CreatePersonalPetVaccineDto,
  ): Promise<PortalPersonalPetVaccineLogView> {
    if (dto.next_due_date) {
      const administeredDateOnly = dto.administered_at.trim().slice(0, 10);
      const nextDueDateOnly = dto.next_due_date.trim().slice(0, 10);
      if (nextDueDateOnly < administeredDateOnly) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'VALIDATION_ERROR',
          message:
            'Tanggal jadwal vaksin berikutnya (booster) tidak boleh lebih awal dari tanggal pemberian vaksin.',
        });
      }
    }

    const validatedBookPhoto = this.validateOptionalPetMediaUrl(dto.book_photo_url);

    const owned = await this.prisma.queryGlobal<{ id: string }>(PERSONAL_PETS_SELECT_BY_ID_SQL, [
      userPetId,
      auth.userId,
    ]);
    if (!owned.rows[0]) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Profil anabul pribadi tidak ditemukan.',
      });
    }

    const ins = await this.prisma.queryGlobal<UserPetVaccineLogDbRow>(
      PERSONAL_PET_VACCINE_INSERT_SQL,
      [
        userPetId,
        auth.userId,
        dto.record_kind ?? 'VACCINE',
        dto.vaccine_name.trim(),
        dto.administered_at,
        dto.next_due_date ?? null,
        dto.clinic_or_vet_note?.trim() || null,
        validatedBookPhoto,
        dto.notes?.trim() || null,
      ],
    );

    return this.mapVaccineLogRow(ins.rows[0]!);
  }

  async deleteVaccineLog(
    auth: AuthContext,
    userPetId: string,
    logId: string,
  ): Promise<{ deleted: true; id: string }> {
    const del = await this.prisma.queryGlobal<{ id: string }>(PERSONAL_PET_VACCINE_DELETE_SQL, [
      logId,
      userPetId,
      auth.userId,
    ]);
    if (!del.rows[0]) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Catatan vaksin/perawatan mandiri tidak ditemukan.',
      });
    }
    return { deleted: true, id: logId };
  }

  async getPersonalPetPassport(
    auth: AuthContext,
    userPetId: string,
  ): Promise<UnifiedPetPassportView> {
    const profile = await this.loadUserProfile(auth.userId);
    const linkedClinics = await this.loadLinkedClinics(profile);
    return this.buildUnifiedPassportForUserPet(profile, linkedClinics, userPetId);
  }

  async buildUnifiedPassportForUserPet(
    profile: PortalUserProfile,
    linkedClinics: PortalLinkedClinicView[],
    userPetId: string,
  ): Promise<UnifiedPetPassportView> {
    const petRes = await this.prisma.queryGlobal<UserPetDbRow>(PERSONAL_PETS_SELECT_BY_ID_SQL, [
      userPetId,
      profile.id,
    ]);
    const personalPetRow = petRes.rows[0];
    if (!personalPetRow) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Paspor kesehatan anabul tidak ditemukan atau tidak tertaut ke akun Anda.',
      });
    }

    const [selfWeightsRes, selfVaccinesRes, linkedMap] = await Promise.all([
      this.prisma.queryGlobal<UserPetWeightLogDbRow>(PERSONAL_PET_WEIGHT_LIST_SQL, [
        userPetId,
        profile.id,
      ]),
      this.prisma.queryGlobal<UserPetVaccineLogDbRow>(PERSONAL_PET_VACCINE_LIST_SQL, [
        userPetId,
        profile.id,
      ]),
      this.loadLinkedClinicPetsByUserPetIds(linkedClinics, [userPetId]),
    ]);

    const linkedClinicPets = linkedMap.get(userPetId) ?? [];
    const personalPetView = this.mapPersonalPetRow(personalPetRow, linkedClinicPets);

    const vaccinations: UnifiedPassportVaccinationEntry[] = selfVaccinesRes.rows.map((v) => ({
      id: v.id,
      vaccine_name: v.vaccine_name,
      manufacturer: null,
      batch_number: null,
      dose_description: null,
      administered_at: `${formatDateOnly(v.administered_at)}T00:00:00.000Z`,
      next_due_date: formatDateOnly(v.next_due_date),
      branch_name: null,
      administered_by_name: null,
      provenance: 'OWNER_REPORTED',
      notes: v.notes,
      source: 'SELF_RECORDED',
      is_official_certificate_eligible: false,
      record_kind: v.record_kind,
      clinic_name: v.clinic_or_vet_note,
      clinic_or_vet_note: v.clinic_or_vet_note,
      organization_id: null,
      book_photo_url: v.book_photo_url,
    }));

    const weightHistory: UnifiedPassportWeightEntry[] = selfWeightsRes.rows.map((w) => ({
      id: w.id,
      encounter_id: null,
      weight_kg: w.weight_kg,
      provenance: 'OWNER_REPORTED',
      measured_at: w.measured_at.toISOString(),
      source: 'SELF_RECORDED',
      clinic_name: null,
      organization_id: null,
      note: w.note,
    }));

    const allergies: UnifiedPassportAllergyEntry[] = [];
    const encounters: UnifiedPassportEncounterEntry[] = [];
    const prescriptions: UnifiedPassportPrescriptionEntry[] = [];

    for (const ref of linkedClinicPets) {
      await this.prisma.withTenantTransaction(ref.organization_id, async (client) => {
        const [vacRes, weightRes, allergyRes, encRes, rxRes] = await Promise.all([
          client.query<Record<string, unknown>>(PORTAL_SELECT_PET_VACCINATIONS_SQL, [
            ref.organization_id,
            ref.clinic_pet_id,
          ]),
          client.query<Record<string, unknown>>(PORTAL_SELECT_PET_WEIGHT_HISTORY_SQL, [
            ref.organization_id,
            ref.clinic_pet_id,
          ]),
          client.query<Record<string, unknown>>(PORTAL_SELECT_PET_ALLERGIES_SQL, [
            ref.organization_id,
            ref.clinic_pet_id,
          ]),
          client.query<Record<string, unknown>>(PORTAL_SELECT_PET_FINALIZED_ENCOUNTERS_SQL, [
            ref.organization_id,
            ref.clinic_pet_id,
          ]),
          client.query<Record<string, unknown>>(PORTAL_SELECT_PET_PRESCRIPTIONS_SQL, [
            ref.organization_id,
            ref.clinic_pet_id,
          ]),
        ]);

        const rxIds = rxRes.rows.map((r) => String(r.id));
        const rxItemsByRx = new Map<string, PortalPrescriptionItemView[]>();
        if (rxIds.length > 0) {
          const rxItemRes = await client.query<Record<string, unknown>>(
            PORTAL_SELECT_PRESCRIPTION_ITEMS_BATCH_SQL,
            [ref.organization_id, rxIds],
          );
          for (const item of rxItemRes.rows) {
            const rxId = String(item.prescription_id);
            const list = rxItemsByRx.get(rxId) ?? [];
            list.push({
              id: String(item.id),
              product_name: String(item.product_name),
              instructions: String(item.instructions),
              dosage_notes: item.dosage_notes ? String(item.dosage_notes) : null,
              quantity_prescribed: String(item.quantity_prescribed),
              quantity_dispensed: String(item.quantity_dispensed),
            });
            rxItemsByRx.set(rxId, list);
          }
        }

        const encounterIds = encRes.rows.map((e) => String(e.id));
        const diagByEncounter = new Map<
          string,
          Array<{ code: string; display_name: string; certainty: string; is_primary: boolean }>
        >();
        if (encounterIds.length > 0) {
          const diagRes = await client.query<Record<string, unknown>>(
            PORTAL_SELECT_ENCOUNTER_DIAGNOSES_BATCH_SQL,
            [ref.organization_id, encounterIds],
          );
          for (const d of diagRes.rows) {
            const encId = String(d.encounter_id);
            const list = diagByEncounter.get(encId) ?? [];
            list.push({
              code: String(d.code),
              display_name: String(d.display_name),
              certainty: String(d.certainty),
              is_primary: Boolean(d.is_primary),
            });
            diagByEncounter.set(encId, list);
          }
        }

        for (const v of vacRes.rows) {
          vaccinations.push({
            id: String(v.id),
            vaccine_name: String(v.vaccine_name),
            manufacturer: v.manufacturer ? String(v.manufacturer) : null,
            batch_number: v.batch_number ? String(v.batch_number) : null,
            dose_description: v.dose_description ? String(v.dose_description) : null,
            administered_at: new Date(String(v.administered_at)).toISOString(),
            next_due_date: v.next_due_date
              ? new Date(String(v.next_due_date)).toISOString().slice(0, 10)
              : null,
            branch_name: v.branch_name ? String(v.branch_name) : null,
            administered_by_name: v.administered_by_name ? String(v.administered_by_name) : null,
            provenance: String(v.provenance),
            notes: v.notes ? String(v.notes) : null,
            source: 'CLINIC_VERIFIED',
            is_official_certificate_eligible: true,
            record_kind: 'VACCINE',
            clinic_name: ref.organization_name,
            clinic_or_vet_note: null,
            organization_id: ref.organization_id,
            book_photo_url: null,
          });
        }

        for (const w of weightRes.rows) {
          weightHistory.push({
            id: String(w.id),
            encounter_id: w.encounter_id ? String(w.encounter_id) : null,
            weight_kg: String(w.weight_kg),
            provenance: String(w.provenance),
            measured_at: new Date(String(w.measured_at)).toISOString(),
            source: 'CLINIC_VERIFIED',
            clinic_name: ref.organization_name,
            organization_id: ref.organization_id,
            note: null,
          });
        }

        for (const a of allergyRes.rows) {
          allergies.push({
            id: String(a.id),
            allergen_name: String(a.allergen_name),
            allergen_category: a.allergen_category ? String(a.allergen_category) : null,
            reaction: a.reaction ? String(a.reaction) : null,
            severity: String(a.severity),
            provenance: String(a.provenance),
            notes: a.notes ? String(a.notes) : null,
            source: 'CLINIC_VERIFIED',
            clinic_name: ref.organization_name,
            organization_id: ref.organization_id,
          });
        }

        for (const e of encRes.rows) {
          encounters.push({
            id: String(e.id),
            organization_id: ref.organization_id,
            organization_slug: ref.organization_slug,
            clinic_name: ref.organization_name,
            branch_code: e.branch_code ? String(e.branch_code) : null,
            branch_name: e.branch_name ? String(e.branch_name) : null,
            occurred_at: new Date(String(e.occurred_at)).toISOString(),
            status: String(e.status),
            chief_complaint: e.chief_complaint ? String(e.chief_complaint) : null,
            assessment: e.assessment ? String(e.assessment) : null,
            plan: e.plan ? String(e.plan) : null,
            finalized_at: e.finalized_at ? new Date(String(e.finalized_at)).toISOString() : null,
            attending_vet_name: e.attending_vet_name ? String(e.attending_vet_name) : null,
            diagnoses: diagByEncounter.get(String(e.id)) ?? [],
          });
        }

        for (const rx of rxRes.rows) {
          prescriptions.push({
            id: String(rx.id),
            organization_id: ref.organization_id,
            clinic_name: ref.organization_name,
            encounter_id: String(rx.encounter_id),
            branch_name: rx.branch_name ? String(rx.branch_name) : null,
            prescribed_by_name: rx.prescribed_by_name ? String(rx.prescribed_by_name) : null,
            status: String(rx.status),
            authorized_at: rx.authorized_at ? new Date(String(rx.authorized_at)).toISOString() : null,
            expires_at: rx.expires_at ? new Date(String(rx.expires_at)).toISOString() : null,
            notes: rx.notes ? String(rx.notes) : null,
            created_at: new Date(String(rx.created_at)).toISOString(),
            items: rxItemsByRx.get(String(rx.id)) ?? [],
          });
        }
      });
    }

    vaccinations.sort(
      (a, b) => new Date(b.administered_at).getTime() - new Date(a.administered_at).getTime(),
    );
    weightHistory.sort(
      (a, b) => new Date(b.measured_at).getTime() - new Date(a.measured_at).getTime(),
    );
    encounters.sort(
      (a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime(),
    );
    prescriptions.sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );

    const primaryRef = linkedClinicPets[0] ?? null;
    const latestWeight = weightHistory[0] ?? null;

    const petSummary: PortalPetSummaryView = {
      id: personalPetView.id,
      organization_id: primaryRef?.organization_id ?? '',
      organization_name: primaryRef?.organization_name ?? 'Profil Mandiri',
      organization_slug: primaryRef?.organization_slug ?? '',
      primary_branch_name: primaryRef?.primary_branch_name ?? null,
      customer_id: primaryRef?.customer_id ?? '',
      name: personalPetView.name,
      species_code: personalPetView.species_code,
      species_name: personalPetView.species_label,
      species_label: personalPetView.species_label,
      breed_name: personalPetView.breed_name,
      gender: personalPetView.gender,
      is_neutered: personalPetView.is_neutered,
      birth_date: personalPetView.birth_date,
      microchip_no: personalPetView.microchip_no,
      color: personalPetView.color,
      latest_weight_kg: latestWeight?.weight_kg ?? personalPetView.latest_weight_kg,
      latest_weight_measured_at:
        latestWeight?.measured_at ?? personalPetView.latest_weight_measured_at,
      active_allergies_count: allergies.length,
      vaccinations_count: vaccinations.length,
      source: linkedClinicPets.length > 0 ? 'UNIFIED' : 'PERSONAL_ONLY',
      user_pet_id: personalPetView.id,
      primary_clinic_pet_id: primaryRef?.clinic_pet_id ?? null,
      linked_clinics: linkedClinicPets,
      photo_url: personalPetView.photo_url,
      allergies_note: personalPetView.allergies_note,
      temperament_note: personalPetView.temperament_note,
      self_weight_logs_count: personalPetView.weight_logs_count,
      self_vaccine_logs_count: personalPetView.vaccine_logs_count,
    };

    return {
      passport_code: `PCO-VP-${personalPetView.id.slice(0, 8).toUpperCase()}`,
      generated_at: new Date().toISOString(),
      pet: petSummary,
      personal_pet: personalPetView,
      linked_clinics: linkedClinicPets,
      vaccinations,
      weight_history: weightHistory,
      allergies,
      encounters,
      prescriptions,
    };
  }

  async listMergeSuggestions(auth: AuthContext): Promise<PortalPetMergeSuggestionView[]> {
    const profile = await this.loadUserProfile(auth.userId);
    const linkedClinics = await this.loadLinkedClinics(profile);
    if (linkedClinics.length === 0) {
      return [];
    }

    const userPetsRes = await this.prisma.queryGlobal<UserPetDbRow>(
      PERSONAL_PETS_LIST_BY_OWNER_SQL,
      [auth.userId],
    );
    const userPets = userPetsRes.rows;
    if (userPets.length === 0) {
      return [];
    }

    const groups = this.groupByOrganization(linkedClinics);
    const suggestions: PortalPetMergeSuggestionView[] = [];

    for (const group of groups) {
      const unlinkedRows = await this.prisma.withTenantTransaction(
        group.organizationId,
        async (client) => {
          const res = await client.query<{
            clinic_pet_id: string;
            organization_id: string;
            customer_id: string;
            clinic_pet_name: string;
            species_code: string;
            species_name: string;
            breed_name: string | null;
            microchip_no: string | null;
          }>(PERSONAL_PET_SELECT_UNLINKED_CLINIC_PETS_SQL, [
            group.organizationId,
            group.customerIds,
          ]);
          return res.rows;
        },
      );

      for (const cp of unlinkedRows) {
        const match = this.findBestPersonalPetMatch(cp, userPets);
        if (!match) {
          continue;
        }
        suggestions.push({
          user_pet_id: match.userPet.id,
          user_pet_name: match.userPet.name,
          suggested_user_pet_id: match.userPet.id,
          suggested_user_pet_name: match.userPet.name,
          organization_id: group.organizationId,
          organization_name: group.organizationName,
          organization_slug: group.organizationSlug,
          customer_id: cp.customer_id,
          clinic_pet_id: cp.clinic_pet_id,
          clinic_pet_name: cp.clinic_pet_name,
          species_code: cp.species_code,
          species_name: cp.species_name,
          species_label: cp.species_name,
          breed_name: cp.breed_name,
          microchip_no: cp.microchip_no,
          match_reason: match.confidence,
          match_confidence: match.confidence,
          match_reason_label: match.reason,
        });
      }
    }

    suggestions.sort(
      (a, b) =>
        MERGE_CONFIDENCE_PRIORITY[a.match_confidence] -
          MERGE_CONFIDENCE_PRIORITY[b.match_confidence] ||
        a.clinic_pet_name.localeCompare(b.clinic_pet_name),
    );

    return suggestions;
  }

  async linkClinicPet(
    auth: AuthContext,
    userPetId: string,
    dto: LinkClinicPetDto,
    correlationId?: string,
  ): Promise<{
    linked: true;
    user_pet_id: string;
    organization_id: string;
    clinic_pet_id: string;
  }> {
    const ownedRes = await this.prisma.queryGlobal<{ id: string }>(PERSONAL_PETS_SELECT_BY_ID_SQL, [
      userPetId,
      auth.userId,
    ]);
    if (!ownedRes.rows[0]) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Profil anabul pribadi tidak ditemukan.',
      });
    }

    const profile = await this.loadUserProfile(auth.userId);
    const linkedClinics = await this.loadLinkedClinics(profile);
    const orgCustomers = linkedClinics
      .filter((c) => c.organization_id === dto.organization_id)
      .map((c) => c.customer_id);
    if (orgCustomers.length === 0) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Anda tidak memiliki rekaman pelanggan tertaut pada klinik tersebut.',
      });
    }

    await this.prisma.withTenantTransaction(dto.organization_id, async (client) => {
      const checkRes = await client.query<{ id: string; user_pet_id: string | null }>(
        PERSONAL_PET_CHECK_CLINIC_PET_OWNERSHIP_FOR_LINK_SQL,
        [dto.organization_id, orgCustomers, dto.clinic_pet_id],
      );
      const clinicPet = checkRes.rows[0];
      if (!clinicPet) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Rekam hewan klinik tidak ditemukan atau bukan milik Anda.',
        });
      }
      if (clinicPet.user_pet_id && clinicPet.user_pet_id !== userPetId) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message:
            'Rekam hewan klinik ini sudah tertaut ke profil anabul lain. Lepaskan tautan lama terlebih dahulu.',
        });
      }

      if (clinicPet.user_pet_id !== userPetId) {
        await client.query(PERSONAL_PET_SET_CLINIC_PET_USER_PET_SQL, [
          dto.organization_id,
          dto.clinic_pet_id,
          userPetId,
        ]);
      }

      await this.audit.recordInTx(client, {
        organizationId: dto.organization_id,
        actorUserId: auth.userId,
        action: 'PORTAL_PERSONAL_PET_LINKED_CLINIC_PET',
        resourceType: 'Pet',
        resourceId: dto.clinic_pet_id,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { user_pet_id: userPetId },
      });
    });

    return {
      linked: true,
      user_pet_id: userPetId,
      organization_id: dto.organization_id,
      clinic_pet_id: dto.clinic_pet_id,
    };
  }

  async unlinkClinicPet(
    auth: AuthContext,
    userPetId: string,
    clinicPetId: string,
    correlationId?: string,
  ): Promise<{
    unlinked: true;
    user_pet_id: string;
    organization_id: string;
    clinic_pet_id: string;
  }> {
    const ownedRes = await this.prisma.queryGlobal<{ id: string }>(PERSONAL_PETS_SELECT_BY_ID_SQL, [
      userPetId,
      auth.userId,
    ]);
    if (!ownedRes.rows[0]) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Profil anabul pribadi tidak ditemukan.',
      });
    }

    const profile = await this.loadUserProfile(auth.userId);
    const linkedClinics = await this.loadLinkedClinics(profile);
    const groups = this.groupByOrganization(linkedClinics);

    for (const group of groups) {
      const unlinked = await this.prisma.withTenantTransaction(
        group.organizationId,
        async (client) => {
          const res = await client.query<{ id: string }>(PERSONAL_PET_UNLINK_CLINIC_PET_SQL, [
            group.organizationId,
            clinicPetId,
            userPetId,
            group.customerIds,
          ]);
          if (!res.rows[0]) {
            return false;
          }
          await this.audit.recordInTx(client, {
            organizationId: group.organizationId,
            actorUserId: auth.userId,
            action: 'PORTAL_PERSONAL_PET_UNLINKED_CLINIC_PET',
            resourceType: 'Pet',
            resourceId: clinicPetId,
            outcome: 'SUCCESS',
            correlationId,
            metadata: { user_pet_id: userPetId },
          });
          return true;
        },
      );

      if (unlinked) {
        return {
          unlinked: true,
          user_pet_id: userPetId,
          organization_id: group.organizationId,
          clinic_pet_id: clinicPetId,
        };
      }
    }

    throw new DomainException({
      status: HttpStatus.NOT_FOUND,
      code: 'RESOURCE_NOT_FOUND',
      message: 'Tautan rekam hewan klinik tidak ditemukan.',
    });
  }

  /**
   * Membangun daftar hewan terpadu (deduplicated) untuk `GET /portal/me/pets` & `summary.pets_count`:
   * menggabungkan profil `user_pets` (UNIFIED / PERSONAL_ONLY) dengan `pets` klinik yang belum tertaut (CLINIC_LINKED).
   */
  async buildUnifiedPetSummaries(
    ownerUserId: string,
    clinicPets: ClinicPetSummaryRow[],
  ): Promise<PortalPetSummaryView[]> {
    const userPetsRes = await this.prisma.queryGlobal<UserPetDbRow>(
      PERSONAL_PETS_LIST_BY_OWNER_SQL,
      [ownerUserId],
    );
    const activeUserPetIds = new Set(userPetsRes.rows.map((u) => u.id));

    const linkedByUserPet = new Map<string, ClinicPetSummaryRow[]>();
    const unlinkedClinicPets: ClinicPetSummaryRow[] = [];

    for (const cp of clinicPets) {
      if (cp.user_pet_id && activeUserPetIds.has(cp.user_pet_id)) {
        const list = linkedByUserPet.get(cp.user_pet_id) ?? [];
        list.push(cp);
        linkedByUserPet.set(cp.user_pet_id, list);
      } else {
        unlinkedClinicPets.push(cp);
      }
    }

    const unified: PortalPetSummaryView[] = [];

    for (const up of userPetsRes.rows) {
      const linked = linkedByUserPet.get(up.id) ?? [];
      const primary = linked[0] ?? null;

      let latestWeightKg = up.latest_weight_kg;
      let latestWeightMeasuredAt = up.latest_weight_measured_at
        ? up.latest_weight_measured_at.toISOString()
        : null;
      let latestWeightTs = latestWeightMeasuredAt ? new Date(latestWeightMeasuredAt).getTime() : 0;

      let totalAllergies = 0;
      let totalClinicVaccinations = 0;

      for (const cp of linked) {
        totalAllergies += cp.active_allergies_count;
        totalClinicVaccinations += cp.vaccinations_count;
        if (cp.latest_weight_kg && cp.latest_weight_measured_at) {
          const ts = new Date(cp.latest_weight_measured_at).getTime();
          if (!latestWeightKg || ts > latestWeightTs) {
            latestWeightKg = cp.latest_weight_kg;
            latestWeightMeasuredAt = cp.latest_weight_measured_at;
            latestWeightTs = ts;
          }
        }
      }

      const linkedRefs: PortalLinkedClinicPetRef[] = linked.map((cp) => ({
        organization_id: cp.organization_id,
        organization_name: cp.organization_name,
        organization_slug: cp.organization_slug,
        pet_id: cp.id,
        clinic_pet_id: cp.id,
        customer_id: cp.customer_id,
        clinic_pet_name: cp.name,
        primary_branch_name: cp.primary_branch_name,
        species_code: cp.species_code,
        species_name: cp.species_name,
        breed_name: cp.breed_name,
        microchip_no: cp.microchip_no,
      }));

      unified.push({
        id: up.id,
        organization_id: primary?.organization_id ?? '',
        organization_name: primary?.organization_name ?? 'Profil Mandiri',
        organization_slug: primary?.organization_slug ?? '',
        primary_branch_name: primary?.primary_branch_name ?? null,
        customer_id: primary?.customer_id ?? '',
        name: up.name,
        species_code: up.species_code,
        species_name: up.species_label,
        species_label: up.species_label,
        breed_name: up.breed_name ?? primary?.breed_name ?? null,
        gender: up.gender,
        is_neutered: up.is_neutered ?? primary?.is_neutered ?? null,
        birth_date: formatDateOnly(up.birth_date) ?? primary?.birth_date ?? null,
        microchip_no: up.microchip_no ?? primary?.microchip_no ?? null,
        color: up.color ?? primary?.color ?? null,
        latest_weight_kg: latestWeightKg,
        latest_weight_measured_at: latestWeightMeasuredAt,
        active_allergies_count: totalAllergies,
        vaccinations_count: totalClinicVaccinations + Number(up.vaccine_logs_count ?? 0),
        source: linked.length > 0 ? 'UNIFIED' : 'PERSONAL_ONLY',
        user_pet_id: up.id,
        primary_clinic_pet_id: primary?.id ?? null,
        linked_clinics: linkedRefs,
        photo_url: up.photo_url,
        allergies_note: up.allergies_note,
        temperament_note: up.temperament_note,
        self_weight_logs_count: Number(up.weight_logs_count ?? 0),
        self_vaccine_logs_count: Number(up.vaccine_logs_count ?? 0),
      });
    }

    for (const cp of unlinkedClinicPets) {
      const ref: PortalLinkedClinicPetRef = {
        organization_id: cp.organization_id,
        organization_name: cp.organization_name,
        organization_slug: cp.organization_slug,
        pet_id: cp.id,
        clinic_pet_id: cp.id,
        customer_id: cp.customer_id,
        clinic_pet_name: cp.name,
        primary_branch_name: cp.primary_branch_name,
        species_code: cp.species_code,
        species_name: cp.species_name,
        breed_name: cp.breed_name,
        microchip_no: cp.microchip_no,
      };
      unified.push({
        id: cp.id,
        organization_id: cp.organization_id,
        organization_name: cp.organization_name,
        organization_slug: cp.organization_slug,
        primary_branch_name: cp.primary_branch_name,
        customer_id: cp.customer_id,
        name: cp.name,
        species_code: cp.species_code,
        species_name: cp.species_name,
        species_label: cp.species_name,
        breed_name: cp.breed_name,
        gender: cp.gender,
        is_neutered: cp.is_neutered,
        birth_date: cp.birth_date,
        microchip_no: cp.microchip_no,
        color: cp.color,
        latest_weight_kg: cp.latest_weight_kg,
        latest_weight_measured_at: cp.latest_weight_measured_at,
        active_allergies_count: cp.active_allergies_count,
        vaccinations_count: cp.vaccinations_count,
        source: 'CLINIC_LINKED',
        user_pet_id: null,
        primary_clinic_pet_id: cp.id,
        linked_clinics: [ref],
        photo_url: null,
        allergies_note: null,
        temperament_note: null,
        self_weight_logs_count: 0,
        self_vaccine_logs_count: 0,
      });
    }

    return unified;
  }

  async hasOwnedPersonalPet(ownerUserId: string, userPetId: string): Promise<boolean> {
    const res = await this.prisma.queryGlobal<{ id: string }>(PERSONAL_PETS_SELECT_BY_ID_SQL, [
      userPetId,
      ownerUserId,
    ]);
    return Boolean(res.rows[0]);
  }

  private validateOptionalPetMediaUrl(url: string | null | undefined): string | null {
    if (url === undefined || url === null) {
      return null;
    }
    const trimmed = url.trim();
    if (!trimmed) {
      return null;
    }
    this.showcase.verifySignedPublicMediaUrl(trimmed, {
      expectedMimePrefixes: ['image/'],
      expectedObjectKeyPrefixes: ['portal-pets/', 'public/portal-pets/'],
    });
    return trimmed;
  }

  private findBestPersonalPetMatch(
    clinicPet: {
      clinic_pet_name: string;
      species_code: string;
      microchip_no: string | null;
    },
    userPets: UserPetDbRow[],
  ): {
    userPet: UserPetDbRow;
    confidence: 'MICROCHIP' | 'NAME_AND_SPECIES' | 'MANUAL_CANDIDATE';
    reason: string;
  } | null {
    const clinicChip = clinicPet.microchip_no?.trim().toLowerCase();
    if (clinicChip) {
      const chipMatch = userPets.find(
        (up) => up.microchip_no && up.microchip_no.trim().toLowerCase() === clinicChip,
      );
      if (chipMatch) {
        return {
          userPet: chipMatch,
          confidence: 'MICROCHIP',
          reason: 'Nomor microchip identik dengan profil anabul pribadi.',
        };
      }
    }

    const clinicName = clinicPet.clinic_pet_name.trim().toLowerCase();
    const clinicSpecies = clinicPet.species_code.trim().toUpperCase();
    const nameSpeciesMatch = userPets.find(
      (up) =>
        up.name.trim().toLowerCase() === clinicName &&
        up.species_code.trim().toUpperCase() === clinicSpecies,
    );
    if (nameSpeciesMatch) {
      return {
        userPet: nameSpeciesMatch,
        confidence: 'NAME_AND_SPECIES',
        reason: 'Nama dan spesies anabul cocok dengan profil anabul pribadi.',
      };
    }

    const sameSpeciesCandidate = userPets.find(
      (up) => up.species_code.trim().toUpperCase() === clinicSpecies,
    );
    if (sameSpeciesCandidate) {
      return {
        userPet: sameSpeciesCandidate,
        confidence: 'MANUAL_CANDIDATE',
        reason: 'Kandidat spesies sama; tinjau dan gabungkan secara manual bila anabul yang sama.',
      };
    }

    return null;
  }

  private async loadLinkedClinicPetsByUserPetIds(
    linkedClinics: PortalLinkedClinicView[],
    userPetIds: string[],
  ): Promise<Map<string, PortalLinkedClinicPetRef[]>> {
    const map = new Map<string, PortalLinkedClinicPetRef[]>();
    if (linkedClinics.length === 0 || userPetIds.length === 0) {
      return map;
    }

    const groups = this.groupByOrganization(linkedClinics);
    for (const group of groups) {
      const orgRefs = await this.prisma.withTenantTransaction(
        group.organizationId,
        async (client) => {
          const [branchRes, petsRes] = await Promise.all([
            client.query<GetPetHealthPassportQueryRow>(PORTAL_SELECT_FIRST_BRANCH_SQL, [
              group.organizationId,
            ]),
            client.query<{
              clinic_pet_id: string;
              user_pet_id: string;
              organization_id: string;
              customer_id: string;
              clinic_pet_name: string;
              species_code: string;
              species_name: string;
              breed_name: string | null;
              microchip_no: string | null;
            }>(PERSONAL_PET_SELECT_CLINIC_PETS_BY_USER_PETS_SQL, [
              group.organizationId,
              group.customerIds,
              userPetIds,
            ]),
          ]);
          const primaryBranchName = branchRes.rows[0]?.name ?? null;
          return petsRes.rows.map((r) => ({
            userPetId: r.user_pet_id,
            ref: {
              organization_id: group.organizationId,
              organization_name: group.organizationName,
              organization_slug: group.organizationSlug,
              pet_id: r.clinic_pet_id,
              clinic_pet_id: r.clinic_pet_id,
              customer_id: r.customer_id,
              clinic_pet_name: r.clinic_pet_name,
              primary_branch_name: primaryBranchName,
              species_code: r.species_code,
              species_name: r.species_name,
              breed_name: r.breed_name,
              microchip_no: r.microchip_no,
            } satisfies PortalLinkedClinicPetRef,
          }));
        },
      );

      for (const entry of orgRefs) {
        const list = map.get(entry.userPetId) ?? [];
        list.push(entry.ref);
        map.set(entry.userPetId, list);
      }
    }

    return map;
  }

  private async loadUserProfile(userId: string): Promise<PortalUserProfile> {
    const res = await this.prisma.queryGlobal<LoadUserProfileQueryRow>(
      PORTAL_SELECT_USER_PROFILE_SQL,
      [userId],
    );
    const u = res.rows[0];
    if (!u) {
      throw new DomainException({
        status: HttpStatus.UNAUTHORIZED,
        code: 'UNAUTHENTICATED',
        message: 'Pengguna tidak ditemukan.',
      });
    }
    return {
      id: u.id,
      email: u.email,
      full_name: u.full_name,
      phone: u.phone,
      principal_type: u.principal_type,
      email_verified_at: u.email_verified_at?.toISOString() ?? null,
      phone_verified_at: u.phone_verified_at?.toISOString() ?? null,
    };
  }

  private async loadLinkedClinics(profile: PortalUserProfile): Promise<PortalLinkedClinicView[]> {
    return this.prisma.withPortalUserTransaction(
      {
        userId: profile.id,
        email: profile.email_verified_at ? profile.email : null,
        phone: profile.phone_verified_at
          ? (normalizeIndonesianPhone(profile.phone) ?? profile.phone)
          : null,
      },
      async (client) => {
        const res = await client.query<Record<string, unknown>>(PORTAL_SELECT_LINKED_CUSTOMERS_SQL);
        return res.rows.map((row) => ({
          organization_id: String(row.organization_id),
          organization_name: String(row.organization_name),
          organization_slug: String(row.organization_slug),
          customer_id: String(row.customer_id),
          customer_code: String(row.customer_code),
          customer_name: String(row.customer_name),
          loyalty_points_balance: Number(row.loyalty_points_balance ?? 0),
          loyalty_tier: row.loyalty_tier ? String(row.loyalty_tier) : null,
          is_explicitly_linked: row.portal_user_id != null,
        }));
      },
    );
  }

  private groupByOrganization(linkedClinics: PortalLinkedClinicView[]): OrgCustomerGroup[] {
    const map = new Map<string, OrgCustomerGroup>();
    for (const clinic of linkedClinics) {
      let group = map.get(clinic.organization_id);
      if (!group) {
        group = {
          organizationId: clinic.organization_id,
          organizationName: clinic.organization_name,
          organizationSlug: clinic.organization_slug,
          customerIds: [],
        };
        map.set(clinic.organization_id, group);
      }
      if (!group.customerIds.includes(clinic.customer_id)) {
        group.customerIds.push(clinic.customer_id);
      }
    }
    return [...map.values()];
  }

  private mapPersonalPetRow(
    row: UserPetDbRow,
    linkedClinicPets: PortalLinkedClinicPetRef[],
  ): PortalPersonalPetView {
    return {
      id: row.id,
      owner_user_id: row.owner_user_id,
      name: row.name,
      species_code: row.species_code,
      species_label: row.species_label,
      breed_name: row.breed_name,
      gender: row.gender,
      is_neutered: row.is_neutered,
      birth_date: formatDateOnly(row.birth_date),
      color: row.color,
      microchip_no: row.microchip_no,
      photo_url: row.photo_url,
      allergies_note: row.allergies_note,
      temperament_note: row.temperament_note,
      latest_weight_kg: row.latest_weight_kg,
      latest_weight_measured_at: row.latest_weight_measured_at
        ? row.latest_weight_measured_at.toISOString()
        : null,
      weight_logs_count: Number(row.weight_logs_count ?? 0),
      vaccine_logs_count: Number(row.vaccine_logs_count ?? 0),
      linked_clinic_pets: linkedClinicPets,
      linked_clinics: linkedClinicPets,
      created_at: row.created_at.toISOString(),
      updated_at: row.updated_at.toISOString(),
    };
  }

  private mapWeightLogRow(row: UserPetWeightLogDbRow): PortalPersonalPetWeightLogView {
    return {
      id: row.id,
      user_pet_id: row.user_pet_id,
      weight_kg: row.weight_kg,
      measured_at: row.measured_at.toISOString(),
      note: row.note,
      source: 'SELF_RECORDED',
      created_at: row.created_at.toISOString(),
    };
  }

  private mapVaccineLogRow(row: UserPetVaccineLogDbRow): PortalPersonalPetVaccineLogView {
    return {
      id: row.id,
      user_pet_id: row.user_pet_id,
      record_kind: row.record_kind as PersonalPetCareKind,
      vaccine_name: row.vaccine_name,
      administered_at: formatDateOnly(row.administered_at),
      next_due_date: formatDateOnly(row.next_due_date),
      clinic_or_vet_note: row.clinic_or_vet_note,
      book_photo_url: row.book_photo_url,
      notes: row.notes,
      source: 'SELF_RECORDED',
      is_official_certificate_eligible: false,
      created_at: row.created_at.toISOString(),
      updated_at: row.updated_at.toISOString(),
    };
  }
}
