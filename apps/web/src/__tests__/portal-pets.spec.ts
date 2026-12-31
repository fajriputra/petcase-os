import { describe, expect, it } from 'vitest';
import {
  PASSPORT_RECORD_SOURCE_META,
  PET_MERGE_REASON_LABELS,
  PORTAL_PET_GENDER_LABELS,
  PORTAL_PET_SOURCE_META,
  SELF_CARE_RECORD_KIND_LABELS,
} from '@/lib/portal-pets.constants';
import type {
  PassportRecordSource,
  PetMergeMatchReason,
  PortalPetGender,
  PortalPetSource,
  SelfCareRecordKind,
} from '@/lib/portal-pets.types';
import {
  extractCheckinQrCode,
  formatCountdownMmSs,
  formatMergeReasonLabel,
  formatPassportSourceLabel,
  formatPetGenderLabel,
  formatPortalPetSourceMeta,
  formatRecordKindLabel,
  getPassportSourceMeta,
  getRemainingSeconds,
  getUnifiedPetPassportPath,
  inferSpeciesCode,
  resolvePetSource,
} from '@/lib/portal-pets.utils';

describe('extractCheckinQrCode', () => {
  it('mengekstrak dan menormalkan kode PCO-CHK mentah maupun hasil USB scanner', () => {
    expect(extractCheckinQrCode('PCO-CHK-AB12CD34')).toBe('PCO-CHK-AB12CD34');
    expect(extractCheckinQrCode('  pco-chk-9x8y7z6w \r\n')).toBe('PCO-CHK-9X8Y7Z6W');
    expect(extractCheckinQrCode('Kode: PCO-CHK-KLINIK01!')).toBe('PCO-CHK-KLINIK01');
  });

  it('mengekstrak kode PCO-CHK dari URL query, path URL, deep-link, dan payload JSON', () => {
    expect(extractCheckinQrCode('https://pawsnora.id/checkin?code=PCO-CHK-7788AABB')).toBe(
      'PCO-CHK-7788AABB',
    );
    expect(extractCheckinQrCode('https://pawsnora.id/checkin?token=pco-chk-qrst1234')).toBe(
      'PCO-CHK-QRST1234',
    );
    expect(extractCheckinQrCode('https://pawsnora.id/checkin/PCO-CHK-PATH9988')).toBe(
      'PCO-CHK-PATH9988',
    );
    expect(extractCheckinQrCode('pawsnora://checkin/PCO-CHK-APP12345')).toBe('PCO-CHK-APP12345');
    expect(
      extractCheckinQrCode('{"token_code":"pco-chk-json9876","share_cross_clinic_summary":true}'),
    ).toBe('PCO-CHK-JSON9876');
  });

  it('mengembalikan null untuk input kosong atau kode tidak valid', () => {
    expect(extractCheckinQrCode('')).toBeNull();
    expect(extractCheckinQrCode('   ')).toBeNull();
    expect(extractCheckinQrCode(null)).toBeNull();
    expect(extractCheckinQrCode(undefined)).toBeNull();
    expect(extractCheckinQrCode('ORD-261231-AB12CD')).toBeNull();
    expect(extractCheckinQrCode('https://pawsnora.id/discover')).toBeNull();
    expect(extractCheckinQrCode('PCO-CHK-12')).toBeNull();
  });
});

describe('portal-pets Bahasa Indonesia labels (zero raw underscores)', () => {
  it('memetakan semua record_kind ke label Bahasa Indonesia tanpa underscore mentah', () => {
    const kinds: readonly SelfCareRecordKind[] = [
      'VACCINE',
      'DEWORMING',
      'FLEA_TICK',
      'GROOMING_CARE',
    ];
    for (const kind of kinds) {
      const label = formatRecordKindLabel(kind);
      expect(label).toBe(SELF_CARE_RECORD_KIND_LABELS[kind]);
      expect(label.length).toBeGreaterThan(3);
      expect(label).not.toContain('_');
    }
    expect(formatRecordKindLabel('VACCINE')).toBe('Vaksinasi');
    expect(formatRecordKindLabel('DEWORMING')).toBe('Obat Cacing');
    expect(formatRecordKindLabel('FLEA_TICK')).toBe('Obat Kutu & Parasit');
    expect(formatRecordKindLabel('GROOMING_CARE')).toBe('Perawatan Rutin');
    expect(formatRecordKindLabel('UNKNOWN_KIND')).toBe('Perawatan Rutin');
  });

  it('membedakan label sumber CLINIC_VERIFIED vs SELF_RECORDED secara jelas tanpa underscore', () => {
    const sources: readonly PassportRecordSource[] = ['CLINIC_VERIFIED', 'SELF_RECORDED'];
    for (const source of sources) {
      const meta = PASSPORT_RECORD_SOURCE_META[source];
      expect(meta.label).not.toContain('_');
      expect(meta.shortLabel).not.toContain('_');
    }

    expect(formatPassportSourceLabel('CLINIC_VERIFIED')).toBe('✓ Terverifikasi Klinik');
    expect(formatPassportSourceLabel('SELF_RECORDED')).toBe(
      'Catatan Mandiri · Belum Diverifikasi Klinik',
    );
    expect(getPassportSourceMeta('CLINIC_VERIFIED').isSelfRecorded).toBe(false);
    expect(getPassportSourceMeta('SELF_RECORDED').isSelfRecorded).toBe(true);
    expect(getPassportSourceMeta(undefined).isSelfRecorded).toBe(false);
  });

  it('memetakan sumber profil anabul, jenis kelamin, dan alasan penggabungan tanpa underscore', () => {
    const petSources: readonly PortalPetSource[] = ['CLINIC_LINKED', 'PERSONAL_ONLY', 'UNIFIED'];
    for (const src of petSources) {
      const meta = formatPortalPetSourceMeta(src);
      expect(meta).toEqual(PORTAL_PET_SOURCE_META[src]);
      expect(meta.label).not.toContain('_');
    }

    const genders: readonly PortalPetGender[] = ['MALE', 'FEMALE', 'UNKNOWN'];
    for (const g of genders) {
      const label = formatPetGenderLabel(g);
      expect(label).toBe(PORTAL_PET_GENDER_LABELS[g]);
      expect(label).not.toContain('_');
    }

    const mergeReasons: readonly PetMergeMatchReason[] = [
      'MICROCHIP',
      'NAME_AND_SPECIES',
      'MANUAL_CANDIDATE',
    ];
    for (const reason of mergeReasons) {
      const label = formatMergeReasonLabel(reason);
      expect(label).toBe(PET_MERGE_REASON_LABELS[reason]);
      expect(label).not.toContain('_');
    }
    expect(formatMergeReasonLabel('MICROCHIP')).toBe('Nomor microchip cocok');
    expect(formatMergeReasonLabel('NAME_AND_SPECIES')).toBe('Nama dan spesies sama');
    expect(formatMergeReasonLabel('MANUAL_CANDIDATE')).toBe('Kandidat profil serupa');
    expect(formatMergeReasonLabel('UNEXPECTED_REASON')).not.toContain('_');
  });
});

describe('countdown & unified passport helpers', () => {
  it('memformat hitung mundur MM:SS dengan aman termasuk batas nol dan nilai negatif', () => {
    expect(formatCountdownMmSs(600)).toBe('10:00');
    expect(formatCountdownMmSs(599)).toBe('09:59');
    expect(formatCountdownMmSs(65)).toBe('01:05');
    expect(formatCountdownMmSs(9)).toBe('00:09');
    expect(formatCountdownMmSs(0)).toBe('00:00');
    expect(formatCountdownMmSs(-42)).toBe('00:00');
    expect(formatCountdownMmSs(Number.NaN)).toBe('00:00');
  });

  it('menghitung sisa detik kedaluwarsa token QR secara akurat', () => {
    const baseMs = Date.parse('2026-12-31T05:00:00.000Z');
    expect(getRemainingSeconds('2026-12-31T05:10:00.000Z', baseMs)).toBe(600);
    expect(getRemainingSeconds('2026-12-31T05:00:00.500Z', baseMs)).toBe(1);
    expect(getRemainingSeconds('2026-12-31T04:59:59.000Z', baseMs)).toBe(0);
    expect(getRemainingSeconds(null, baseMs)).toBe(0);
  });

  it('menentukan sumber profil anabul, kode spesies, dan endpoint passport yang tepat', () => {
    expect(resolvePetSource({ user_pet_id: 'up-1', primary_clinic_pet_id: null })).toBe(
      'PERSONAL_ONLY',
    );
    expect(resolvePetSource({ user_pet_id: 'up-1', primary_clinic_pet_id: 'cp-1' })).toBe(
      'UNIFIED',
    );
    expect(resolvePetSource({ user_pet_id: null, primary_clinic_pet_id: 'cp-1' })).toBe(
      'CLINIC_LINKED',
    );

    expect(inferSpeciesCode('Kucing')).toBe('CAT');
    expect(inferSpeciesCode('Anjing')).toBe('DOG');
    expect(inferSpeciesCode('Kelinci')).toBe('RABBIT');
    expect(inferSpeciesCode('Sugar Glider')).toBe('OTHER');
    expect(inferSpeciesCode('Kura-Kura', [{ code: 'TURTLE', name: 'Kura-Kura' }])).toBe('TURTLE');

    expect(getUnifiedPetPassportPath({ id: 'p-1', user_pet_id: 'up-99' })).toBe(
      '/portal/me/personal-pets/up-99/passport',
    );
    expect(
      getUnifiedPetPassportPath({ id: 'p-1', user_pet_id: null, primary_clinic_pet_id: 'cp-77' }),
    ).toBe('/portal/me/pets/cp-77/health-passport');
  });
});
