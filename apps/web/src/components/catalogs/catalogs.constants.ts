import type { BadgeTone } from '@/components/ui/badge.constants';
import type { CatalogTabId } from './catalogs.types';

export interface CatalogTabMeta {
  readonly id: CatalogTabId;
  readonly label: string;
  readonly permission: string;
  readonly entitlement?: string;
}

export const CATALOG_TABS: readonly CatalogTabMeta[] = [
  { id: 'services', label: 'Layanan', permission: 'scheduling.catalog.read' },
  { id: 'categories', label: 'Kategori Produk', permission: 'inventory.catalog.read' },
  { id: 'units', label: 'Satuan Ukuran', permission: 'inventory.catalog.read' },
  { id: 'tax-rates', label: 'Tarif Pajak', permission: 'finance.tax.read' },
  { id: 'resources', label: 'Sumber Daya Cabang', permission: 'scheduling.resource.read' },
  {
    id: 'diagnoses',
    label: 'Katalog Diagnosis',
    permission: 'clinical.catalog.read',
    entitlement: 'module.clinical',
  },
  {
    id: 'procedures',
    label: 'Katalog Prosedur',
    permission: 'clinical.catalog.read',
    entitlement: 'module.clinical',
  },
  { id: 'species', label: 'Spesies & Ras', permission: 'org.branch.read' },
];

export const SERVICE_CATEGORY_OPTIONS = [
  { value: 'CONSULTATION', label: 'Konsultasi' },
  { value: 'VACCINATION', label: 'Vaksinasi' },
  { value: 'GROOMING', label: 'Grooming' },
  { value: 'BOARDING', label: 'Boarding' },
  { value: 'SURGERY', label: 'Bedah' },
  { value: 'DIAGNOSTIC', label: 'Diagnostik' },
  { value: 'OTHER', label: 'Lainnya' },
] as const;

export const SERVICE_CATEGORY_LABELS: Readonly<Record<string, string>> = Object.fromEntries(
  SERVICE_CATEGORY_OPTIONS.map((o) => [o.value, o.label]),
);

export const SERVICE_CATEGORY_TONES: Readonly<Record<string, BadgeTone>> = {
  CONSULTATION: 'forest',
  VACCINATION: 'ok',
  GROOMING: 'ochre',
  BOARDING: 'warn',
  SURGERY: 'danger',
  DIAGNOSTIC: 'forest',
  OTHER: 'neutral',
};

export const RESOURCE_TYPE_OPTIONS = [
  { value: 'STAFF', label: 'Tenaga / Dokter / Groomer' },
  { value: 'EXAM_ROOM', label: 'Ruang Periksa' },
  { value: 'OPERATING_ROOM', label: 'Ruang Operasi' },
  { value: 'GROOMING_STATION', label: 'Meja Grooming' },
  { value: 'EQUIPMENT', label: 'Peralatan Medis' },
] as const;

export const RESOURCE_TYPE_LABELS: Readonly<Record<string, string>> = Object.fromEntries(
  RESOURCE_TYPE_OPTIONS.map((o) => [o.value, o.label]),
);

export const RESOURCE_TYPE_CODE_PREFIX: Readonly<Record<string, string>> = {
  STAFF: 'STF',
  EXAM_ROOM: 'EXM',
  OPERATING_ROOM: 'OPR',
  GROOMING_STATION: 'GRM',
  EQUIPMENT: 'EQP',
};

export const DIAGNOSIS_CODE_SYSTEM_OPTIONS = [
  { value: 'LOCAL', label: 'LOCAL — Kode Internal Klinik' },
  { value: 'VENOM', label: 'VENOM — Veterinary Nomenclature' },
  { value: 'SNOMED_VET', label: 'SNOMED_VET — SNOMED CT Veteriner' },
  { value: 'ICD10_VET', label: 'ICD10_VET — ICD-10 Veteriner' },
] as const;

export const OBSERVATION_VALUE_KIND_OPTIONS = [
  { value: 'NUMERIC', label: 'Numerik (angka & satuan)' },
  { value: 'TEXT', label: 'Teks bebas' },
  { value: 'BOOLEAN', label: 'Ya / Tidak' },
] as const;

export const OBSERVATION_VALUE_KIND_LABELS: Readonly<Record<string, string>> = {
  NUMERIC: 'Numerik',
  TEXT: 'Teks',
  BOOLEAN: 'Ya / Tidak',
};

export const PROCEDURE_CATEGORY_PRESETS = [
  'Dental',
  'Bedah Minor',
  'Bedah Mayor',
  'Diagnostik',
  'Perawatan Luka',
  'Rawat Inap',
  'Lainnya',
] as const;

export const UOM_STANDARD_PRESETS: ReadonlyArray<{
  code: string;
  name: string;
  is_fractional: boolean;
}> = [
  { code: 'PCS', name: 'Buah / Pieces', is_fractional: false },
  { code: 'TAB', name: 'Tablet', is_fractional: true },
  { code: 'CAP', name: 'Kapsul', is_fractional: false },
  { code: 'ML', name: 'Mililiter', is_fractional: true },
  { code: 'VIAL', name: 'Vial', is_fractional: false },
  { code: 'AMP', name: 'Ampul', is_fractional: false },
  { code: 'BOX', name: 'Kotak / Box', is_fractional: false },
  { code: 'KG', name: 'Kilogram', is_fractional: true },
  { code: 'GR', name: 'Gram', is_fractional: true },
  { code: 'BOTOL', name: 'Botol', is_fractional: false },
];

export const WEEKDAY_OPTIONS: ReadonlyArray<{ dayOfWeek: number; label: string; short: string }> = [
  { dayOfWeek: 1, label: 'Senin', short: 'Sen' },
  { dayOfWeek: 2, label: 'Selasa', short: 'Sel' },
  { dayOfWeek: 3, label: 'Rabu', short: 'Rab' },
  { dayOfWeek: 4, label: 'Kamis', short: 'Kam' },
  { dayOfWeek: 5, label: 'Jumat', short: 'Jum' },
  { dayOfWeek: 6, label: 'Sabtu', short: 'Sab' },
  { dayOfWeek: 0, label: 'Minggu', short: 'Min' },
];

export const CATALOG_CREATE_META: Record<string, { title: string; permission: string }> = {
  service: { title: 'Tambah layanan', permission: 'scheduling.catalog.manage' },
  category: { title: 'Tambah kategori produk', permission: 'inventory.catalog.manage' },
  uom: { title: 'Tambah satuan ukuran', permission: 'inventory.catalog.manage' },
  'tax-rate': { title: 'Tambah tarif pajak', permission: 'finance.tax.manage' },
  resource: { title: 'Tambah sumber daya', permission: 'scheduling.resource.manage' },
  diagnosis: { title: 'Tambah diagnosis', permission: 'clinical.catalog.manage' },
  procedure: { title: 'Tambah prosedur', permission: 'clinical.catalog.manage' },
};

export const CATALOG_EDIT_POLICY_NOTICE = {
  pricing:
    'Perubahan tarif/harga hanya berlaku untuk transaksi baru; faktur & transaksi sebelumnya tetap menjaga nilai historis (snapshot).',
  diagnosis:
    'Perubahan berlaku untuk rekam medis baru/draf; rekam medis yang sudah difinalisasi tetap menjaga catatan historis.',
  reference:
    'Perubahan nama/kode otomatis tersinkronisasi pada produk atau jadwal terkait yang merujuk data master ini.',
} as const;

export function formatDecimalForEdit(value: string): string {
  const trimmed = value.trim();
  if (!trimmed.includes('.')) return trimmed;
  const normalized = trimmed.replace(/\.?0+$/, '');
  return normalized === '' ? '0' : normalized;
}

export function resolveTaxRateComputedStatus(row: {
  is_active: boolean;
  effective_from: string;
  effective_until: string | null;
}): { label: string; tone: BadgeTone } {
  if (!row.is_active) return { label: 'Nonaktif', tone: 'neutral' };
  const today = new Date().toISOString().slice(0, 10);
  if (today < row.effective_from) return { label: 'Terjadwal', tone: 'warn' };
  if (row.effective_until && today > row.effective_until) {
    return { label: 'Kedaluwarsa', tone: 'danger' };
  }
  return { label: 'Berlaku', tone: 'ok' };
}
