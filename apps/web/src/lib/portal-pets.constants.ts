import type { BadgeTone } from '@/components/ui/badge.constants';
import type { SelectOption } from '@/components/ui/select.types';
import type {
  PassportRecordSource,
  PetMergeMatchReason,
  PortalPetGender,
  PortalPetSource,
  SelfCareRecordKind,
} from './portal-pets.types';

export const SELF_CARE_RECORD_KIND_LABELS: Readonly<Record<SelfCareRecordKind, string>> = {
  VACCINE: 'Vaksinasi',
  DEWORMING: 'Obat Cacing',
  FLEA_TICK: 'Obat Kutu & Parasit',
  GROOMING_CARE: 'Perawatan Rutin',
};

export const SELF_CARE_RECORD_KIND_OPTIONS: readonly SelectOption<SelfCareRecordKind>[] = [
  { value: 'VACCINE', label: SELF_CARE_RECORD_KIND_LABELS.VACCINE },
  { value: 'DEWORMING', label: SELF_CARE_RECORD_KIND_LABELS.DEWORMING },
  { value: 'FLEA_TICK', label: SELF_CARE_RECORD_KIND_LABELS.FLEA_TICK },
  { value: 'GROOMING_CARE', label: SELF_CARE_RECORD_KIND_LABELS.GROOMING_CARE },
];

export const SELF_CARE_NAME_PLACEHOLDERS: Readonly<Record<SelfCareRecordKind, string>> = {
  VACCINE: 'Contoh: Tricat / F4 / Rabies / DHPPi',
  DEWORMING: 'Contoh: Drontal Cat / Combantrin Hewan',
  FLEA_TICK: 'Contoh: Revolution Plus / Bravecto',
  GROOMING_CARE: 'Contoh: Mandi Jamur / Potong Kuku & Pembersihan Telinga',
};

export const PORTAL_PET_GENDER_LABELS: Readonly<Record<PortalPetGender, string>> = {
  MALE: 'Jantan',
  FEMALE: 'Betina',
  UNKNOWN: 'Belum diketahui',
};

export const PORTAL_PET_GENDER_OPTIONS: readonly SelectOption<PortalPetGender>[] = [
  { value: 'UNKNOWN', label: PORTAL_PET_GENDER_LABELS.UNKNOWN },
  { value: 'MALE', label: PORTAL_PET_GENDER_LABELS.MALE },
  { value: 'FEMALE', label: PORTAL_PET_GENDER_LABELS.FEMALE },
];

export const PORTAL_PET_NEUTERED_OPTIONS: readonly SelectOption<string>[] = [
  { value: 'unknown', label: 'Belum diketahui' },
  { value: 'yes', label: 'Sudah steril / kebiri' },
  { value: 'no', label: 'Belum steril' },
];

export const PORTAL_PET_SOURCE_META: Readonly<
  Record<PortalPetSource, { readonly label: string; readonly tone: BadgeTone }>
> = {
  CLINIC_LINKED: { label: '✓ Terhubung Klinik', tone: 'forest' },
  PERSONAL_ONLY: { label: 'Profil Pribadi', tone: 'neutral' },
  UNIFIED: { label: 'Terpadu Lintas Klinik', tone: 'ok' },
};

export const PASSPORT_RECORD_SOURCE_META: Readonly<
  Record<PassportRecordSource, { readonly label: string; readonly shortLabel: string; readonly tone: BadgeTone }>
> = {
  CLINIC_VERIFIED: {
    label: '✓ Terverifikasi Klinik',
    shortLabel: '✓ Terverifikasi Klinik',
    tone: 'ok',
  },
  SELF_RECORDED: {
    label: 'Catatan Mandiri · Belum Diverifikasi Klinik',
    shortLabel: 'Catatan Mandiri',
    tone: 'warn',
  },
};

export const PET_MERGE_REASON_LABELS: Readonly<Record<PetMergeMatchReason, string>> = {
  MICROCHIP: 'Nomor microchip cocok',
  NAME_AND_SPECIES: 'Nama dan spesies sama',
  MANUAL_CANDIDATE: 'Kandidat profil serupa',
};

export const DEFAULT_PERSONAL_PET_SPECIES: readonly {
  readonly code: string;
  readonly name: string;
  readonly breeds: readonly string[];
}[] = [
  {
    code: 'CAT',
    name: 'Kucing',
    breeds: ['Domestik', 'Persia', 'British Shorthair', 'Scottish Fold', 'Anggora', 'Maine Coon'],
  },
  {
    code: 'DOG',
    name: 'Anjing',
    breeds: ['Pomeranian', 'Poodle', 'Golden Retriever', 'Shih Tzu', 'Corgi', 'Husky', 'Mix'],
  },
  { code: 'RABBIT', name: 'Kelinci', breeds: ['Holland Lop', 'Netherland Dwarf', 'Rex'] },
  { code: 'BIRD', name: 'Burung', breeds: ['Lovebird', 'Parkit', 'Cockatiel'] },
  { code: 'HAMSTER', name: 'Hamster', breeds: ['Syrian', 'Winter White', 'Roborovski'] },
  { code: 'GUINEA_PIG', name: 'Marmut', breeds: ['American', 'Abyssinian', 'Peruvian'] },
  { code: 'REPTILE', name: 'Reptil', breeds: ['Kura-kura Sulcata', 'Leopard Gecko', 'Iguana'] },
  { code: 'OTHER', name: 'Lainnya', breeds: [] },
];

export const MAX_PET_PHOTO_BYTES = 5 * 1024 * 1024;
export const ALLOWED_PET_PHOTO_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
