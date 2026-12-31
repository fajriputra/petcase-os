import type { BadgeTone } from '@/components/ui/badge.constants';
import {
  DEFAULT_PERSONAL_PET_SPECIES,
  PASSPORT_RECORD_SOURCE_META,
  PET_MERGE_REASON_LABELS,
  PORTAL_PET_GENDER_LABELS,
  PORTAL_PET_SOURCE_META,
  SELF_CARE_RECORD_KIND_LABELS,
} from './portal-pets.constants';
import type {
  LinkedClinicPetRef,
  PassportRecordSource,
  PetMergeMatchReason,
  PortalPetGender,
  PortalPetSource,
  SelfCareRecordKind,
} from './portal-pets.types';

const CHECKIN_QR_CODE_RE = /PCO-CHK-[A-Z0-9]{4,32}/i;

/**
 * Mengekstrak & menormalkan kode check-in QR `PCO-CHK-...` dari input mentah,
 * URL QR (`https://.../checkin?code=...` atau path), skema deep-link (`pawsnora://...`),
 * maupun payload JSON.
 */
export function extractCheckinQrCode(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // 1. Cek payload JSON jika kamera/scanner membaca string JSON
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      for (const key of ['token_code', 'code', 'token', 'qr_code']) {
        const candidate = parsed[key];
        if (typeof candidate === 'string') {
          const match = candidate.trim().match(CHECKIN_QR_CODE_RE);
          if (match) return match[0].toUpperCase();
        }
      }
    } catch {
      // Lanjut ke pencocokan URL / regex langsung
    }
  }

  // 2. Cek URL atau query string (?code= / ?token= / path segment)
  if (/^https?:\/\//i.test(trimmed) || /^pawsnora:\/\//i.test(trimmed)) {
    try {
      const parsedUrl = new URL(trimmed);
      for (const paramKey of ['code', 'token', 'token_code', 'qr']) {
        const val = parsedUrl.searchParams.get(paramKey);
        if (val) {
          const match = val.trim().match(CHECKIN_QR_CODE_RE);
          if (match) return match[0].toUpperCase();
        }
      }
      const pathMatch = decodeURIComponent(parsedUrl.pathname).match(CHECKIN_QR_CODE_RE);
      if (pathMatch) return pathMatch[0].toUpperCase();
    } catch {
      // Fallback ke regex mentah
    }
  }

  // 3. Pencocokan langsung kode PCO-CHK-... (termasuk spasi/tanda baca berlebih dari USB scanner)
  const directMatch = trimmed.match(CHECKIN_QR_CODE_RE);
  return directMatch ? directMatch[0].toUpperCase() : null;
}

export function formatRecordKindLabel(kind: string | null | undefined): string {
  if (!kind) return SELF_CARE_RECORD_KIND_LABELS.VACCINE;
  const key = kind.trim().toUpperCase() as SelfCareRecordKind;
  if (key in SELF_CARE_RECORD_KIND_LABELS) {
    return SELF_CARE_RECORD_KIND_LABELS[key];
  }
  return 'Perawatan Rutin';
}

export function formatPetGenderLabel(gender: string | null | undefined): string {
  if (!gender) return PORTAL_PET_GENDER_LABELS.UNKNOWN;
  const key = gender.trim().toUpperCase() as PortalPetGender;
  if (key in PORTAL_PET_GENDER_LABELS) {
    return PORTAL_PET_GENDER_LABELS[key];
  }
  return PORTAL_PET_GENDER_LABELS.UNKNOWN;
}

export function formatPassportSourceLabel(
  source: string | null | undefined,
  variant: 'full' | 'short' = 'full',
): string {
  const key: PassportRecordSource =
    source?.trim().toUpperCase() === 'SELF_RECORDED' ? 'SELF_RECORDED' : 'CLINIC_VERIFIED';
  const meta = PASSPORT_RECORD_SOURCE_META[key];
  return variant === 'short' ? meta.shortLabel : meta.label;
}

export function getPassportSourceMeta(source: string | null | undefined): {
  label: string;
  shortLabel: string;
  tone: BadgeTone;
  isSelfRecorded: boolean;
} {
  const isSelfRecorded = source?.trim().toUpperCase() === 'SELF_RECORDED';
  const meta = PASSPORT_RECORD_SOURCE_META[isSelfRecorded ? 'SELF_RECORDED' : 'CLINIC_VERIFIED'];
  return { ...meta, isSelfRecorded };
}

export function formatPortalPetSourceMeta(source: string | null | undefined): {
  label: string;
  tone: BadgeTone;
} {
  const key = (source?.trim().toUpperCase() ?? 'CLINIC_LINKED') as PortalPetSource;
  if (key in PORTAL_PET_SOURCE_META) {
    return PORTAL_PET_SOURCE_META[key];
  }
  return PORTAL_PET_SOURCE_META.CLINIC_LINKED;
}

export function resolvePetSource(pet: {
  source?: PortalPetSource | null;
  user_pet_id?: string | null;
  primary_clinic_pet_id?: string | null;
  linked_clinics?: LinkedClinicPetRef[] | null;
}): PortalPetSource {
  if (pet.source && pet.source in PORTAL_PET_SOURCE_META) {
    return pet.source;
  }
  const hasPersonal = Boolean(pet.user_pet_id);
  const hasClinic = Boolean(pet.primary_clinic_pet_id) || (pet.linked_clinics?.length ?? 0) > 0;
  if (hasPersonal && hasClinic) return 'UNIFIED';
  if (hasPersonal) return 'PERSONAL_ONLY';
  return 'CLINIC_LINKED';
}

export function formatMergeReasonLabel(reason: string | null | undefined): string {
  if (!reason) return PET_MERGE_REASON_LABELS.MANUAL_CANDIDATE;
  const key = reason.trim().toUpperCase() as PetMergeMatchReason;
  if (key in PET_MERGE_REASON_LABELS) {
    return PET_MERGE_REASON_LABELS[key];
  }
  return PET_MERGE_REASON_LABELS.MANUAL_CANDIDATE;
}

export function formatCountdownMmSs(remainingSeconds: number): string {
  if (!Number.isFinite(remainingSeconds) || remainingSeconds <= 0) {
    return '00:00';
  }
  const safe = Math.floor(remainingSeconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getRemainingSeconds(
  expiresAt: string | null | undefined,
  nowMs: number = Date.now(),
): number {
  if (!expiresAt) return 0;
  const targetMs = new Date(expiresAt).getTime();
  if (!Number.isFinite(targetMs)) return 0;
  return Math.max(0, Math.ceil((targetMs - nowMs) / 1000));
}

export function inferSpeciesCode(
  speciesLabel: string,
  knownSpecies?: ReadonlyArray<{ code: string; name: string }>,
): string {
  const clean = speciesLabel.trim().toLowerCase();
  if (!clean) return 'OTHER';

  const fromApi = knownSpecies?.find(
    (s) => s.name.trim().toLowerCase() === clean || s.code.trim().toLowerCase() === clean,
  );
  if (fromApi) return fromApi.code;

  const fromDefault = DEFAULT_PERSONAL_PET_SPECIES.find(
    (s) => s.name.toLowerCase() === clean || s.code.toLowerCase() === clean,
  );
  if (fromDefault) return fromDefault.code;

  if (clean.includes('kucing') || clean.includes('cat')) return 'CAT';
  if (clean.includes('anjing') || clean.includes('dog')) return 'DOG';
  if (clean.includes('kelinci') || clean.includes('rabbit')) return 'RABBIT';
  if (clean.includes('burung') || clean.includes('bird')) return 'BIRD';
  if (clean.includes('hamster')) return 'HAMSTER';
  if (clean.includes('marmut') || clean.includes('guinea')) return 'GUINEA_PIG';
  if (clean.includes('reptil') || clean.includes('kura') || clean.includes('gecko')) {
    return 'REPTILE';
  }
  return 'OTHER';
}

export function getUnifiedPetPassportPath(pet: {
  id: string;
  user_pet_id?: string | null;
  primary_clinic_pet_id?: string | null;
}): string {
  if (pet.user_pet_id) {
    return `/portal/me/personal-pets/${encodeURIComponent(pet.user_pet_id)}/passport`;
  }
  const clinicPetId = pet.primary_clinic_pet_id || pet.id;
  return `/portal/me/pets/${encodeURIComponent(clinicPetId)}/health-passport`;
}

export function formatDateOnlyId(isoOrDate: string | null | undefined): string {
  if (!isoOrDate) return '—';
  const parsed = new Date(isoOrDate);
  if (!Number.isFinite(parsed.getTime())) return isoOrDate;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

export function getTodayDateInputValue(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
