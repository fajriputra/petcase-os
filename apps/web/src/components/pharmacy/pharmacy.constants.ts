import type { PharmacySectionId } from './pharmacy.types';

export interface PharmacySectionConfig {
  readonly id: PharmacySectionId;
  readonly label: string;
  readonly title: string;
  readonly description: string;
  readonly permission: string | readonly string[];
}

export const PHARMACY_SECTIONS: readonly PharmacySectionConfig[] = [
  {
    id: 'profiles',
    label: 'Profil Obat & Narkotika',
    title: 'Profil Obat & Narkotika',
    description:
      'Kelola profil obat generik, bentuk sediaan standar, dan penanda obat terkontrol/psikotropika.',
    permission: 'pharmacy.catalog.manage',
  },
  {
    id: 'interactions',
    label: 'Aturan Interaksi Obat',
    title: 'Aturan Interaksi Obat',
    description:
      'Atur pasangan obat berisiko interaksi klinis agar sistem memberi peringatan otomatis saat peresepan.',
    permission: 'pharmacy.catalog.manage',
  },
  {
    id: 'prescriptions',
    label: 'Resep & Label Obat',
    title: 'Resep & Label Obat',
    description:
      'Buat resep dokter hewan, otorisasi antrean resep, serta cetak surat resep A4 dan etiket obat 60×40mm.',
    permission: 'pharmacy.prescription.read',
  },
  {
    id: 'formulas',
    label: 'Formula Obat Racikan',
    title: 'Formula Obat Racikan',
    description:
      'Kelola master formula obat racikan veteriner, komposisi bahan aktif, masa BUD, dan instruksi peracikan.',
    permission: 'pharmacy.prescription.read',
  },
  {
    id: 'compounding',
    label: 'Batch Racikan & BUD',
    title: 'Batch Racikan & BUD',
    description:
      'Catat batch hasil peracikan obat pada cabang aktif, pantau Beyond-Use Date (BUD), dan cetak etiket BUD.',
    permission: 'pharmacy.prescription.read',
  },
  {
    id: 'mar',
    label: 'MAR Pemberian Obat',
    title: 'MAR Pemberian Obat',
    description:
      'Catat pemberian obat kepada pasien (Medication Administration Record) beserta pemilihan batch FEFO dan pemotongan stok.',
    permission: 'clinical.medication.administer',
  },
  {
    id: 'fefo',
    label: 'Antrean Batch (FEFO)',
    title: 'Antrean Batch (FEFO)',
    description:
      'Pantau prioritas pengeluaran stok obat berdasarkan tanggal kedaluwarsa terdekat (First-Expired, First-Out).',
    permission: ['pharmacy.dispensing.confirm', 'pharmacy.dispensing.create'] as const,
  },
  {
    id: 'controlled',
    label: 'Mutasi Obat Terkontrol',
    title: 'Mutasi Obat Terkontrol',
    description:
      'Pantau buku besar mutasi obat narkotika/psikotropika/OOT dan cetak laporan audit resmi kertas A4.',
    permission: 'pharmacy.controlled.read',
  },
] as const;

export const PHARMACY_SECTION_MAP: Readonly<Record<PharmacySectionId, PharmacySectionConfig>> = {
  profiles: PHARMACY_SECTIONS[0]!,
  interactions: PHARMACY_SECTIONS[1]!,
  prescriptions: PHARMACY_SECTIONS[2]!,
  formulas: PHARMACY_SECTIONS[3]!,
  compounding: PHARMACY_SECTIONS[4]!,
  mar: PHARMACY_SECTIONS[5]!,
  fefo: PHARMACY_SECTIONS[6]!,
  controlled: PHARMACY_SECTIONS[7]!,
};

export function isPharmacySectionId(value: string): value is PharmacySectionId {
  return value in PHARMACY_SECTION_MAP;
}

export const DOSAGE_FORM_OPTIONS = [
  { value: 'TABLET', label: 'Tablet' },
  { value: 'CAPSULE', label: 'Kapsul' },
  { value: 'LIQUID', label: 'Cairan / Sirup' },
  { value: 'INJECTION', label: 'Injeksi / Suntik' },
  { value: 'OINTMENT', label: 'Salep / Krim Topikal' },
] as const;

export const DOSAGE_FORM_LABELS: Readonly<Record<string, string>> = {
  TABLET: 'Tablet',
  CAPSULE: 'Kapsul',
  LIQUID: 'Cairan / Sirup',
  INJECTION: 'Injeksi / Suntik',
  OINTMENT: 'Salep / Krim Topikal',
};

export const INTERACTION_SEVERITY_OPTIONS = [
  { value: 'MILD', label: 'Ringan' },
  { value: 'MODERATE', label: 'Sedang' },
  { value: 'SEVERE', label: 'Berat' },
  { value: 'CRITICAL', label: 'Kritis / Kontraindikasi' },
] as const;

export const INTERACTION_SEVERITY_LABELS: Readonly<Record<string, string>> = {
  MILD: 'Ringan',
  MODERATE: 'Sedang',
  SEVERE: 'Berat',
  CRITICAL: 'Kritis / Kontraindikasi',
};

export const RX_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Draf',
  PENDING_REVIEW: 'Menunggu tinjauan',
  AUTHORIZED: 'Diotorisasi (Siap Dispense)',
  PARTIALLY_DISPENSED: 'Diserahkan sebagian',
  DISPENSED: 'Selesai diserahkan',
  CANCELLED: 'Dibatalkan',
};

export const RX_STATUS_FILTER_OPTIONS = [
  { value: '', label: 'Semua status resep' },
  { value: 'DRAFT', label: 'Draf' },
  { value: 'PENDING_REVIEW', label: 'Menunggu tinjauan' },
  { value: 'AUTHORIZED', label: 'Diotorisasi (Siap Dispense)' },
  { value: 'PARTIALLY_DISPENSED', label: 'Diserahkan sebagian' },
  { value: 'DISPENSED', label: 'Selesai diserahkan' },
  { value: 'CANCELLED', label: 'Dibatalkan' },
] as const;

export const MAR_ROUTE_OPTIONS = [
  { value: 'ORAL', label: 'Oral (Diminum)' },
  { value: 'IV', label: 'Intravena (IV)' },
  { value: 'IM', label: 'Intramuskular (IM)' },
  { value: 'SC', label: 'Subkutan (SC)' },
  { value: 'TOPICAL', label: 'Topikal (Oles)' },
  { value: 'INHALATION', label: 'Inhalasi (Hirup / Nebulizer)' },
  { value: 'OPHTHALMIC', label: 'Oftalmik (Tetes / Salep Mata)' },
  { value: 'OTIC', label: 'Otik (Tetes Telinga)' },
  { value: 'OTHER', label: 'Lainnya' },
] as const;

export const MAR_ROUTE_LABELS: Readonly<Record<string, string>> = {
  ORAL: 'Oral',
  IV: 'Intravena (IV)',
  IM: 'Intramuskular (IM)',
  SC: 'Subkutan (SC)',
  TOPICAL: 'Topikal',
  INHALATION: 'Inhalasi',
  OPHTHALMIC: 'Oftalmik',
  OTIC: 'Otik',
  OTHER: 'Lainnya',
};
