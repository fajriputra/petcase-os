import type { SelectOption } from '@/components/ui/select.types';

export const HOSPITAL_TABS = [
  {
    id: 'ward-board',
    label: 'Papan Bangsal & Rawat Inap',
    permission: [
      'hospital.admission.read',
      'hospital.care.record',
      'hospital.facility.manage',
    ] as const,
  },
  {
    id: 'emergency',
    label: 'Gawat Darurat & Triase',
    permission: ['hospital.admission.read', 'hospital.admission.manage'] as const,
  },
] as const;

export type HospitalTabId = (typeof HOSPITAL_TABS)[number]['id'];

export const ACUITY_META: Record<
  string,
  { label: string; tone: 'neutral' | 'ok' | 'warn' | 'danger' | 'forest' | 'ochre' }
> = {
  STABLE: { label: 'Stabil', tone: 'ok' },
  GUARDED: { label: 'Terpantau', tone: 'ochre' },
  SERIOUS: { label: 'Serius', tone: 'warn' },
  CRITICAL: { label: 'Kritis', tone: 'danger' },
};

export const ACUITY_SELECT_OPTIONS: readonly SelectOption<
  'STABLE' | 'GUARDED' | 'SERIOUS' | 'CRITICAL'
>[] = [
  { value: 'STABLE', label: 'Stabil' },
  { value: 'GUARDED', label: 'Terpantau' },
  { value: 'SERIOUS', label: 'Serius' },
  { value: 'CRITICAL', label: 'Kritis' },
];

export const EMERGENCY_ACUITY_OPTIONS: readonly SelectOption<
  'STABLE' | 'GUARDED' | 'SERIOUS' | 'CRITICAL'
>[] = [
  { value: 'CRITICAL', label: 'Kritis' },
  { value: 'SERIOUS', label: 'Serius' },
  { value: 'GUARDED', label: 'Terpantau' },
  { value: 'STABLE', label: 'Stabil' },
];

export const DISCHARGE_OUTCOME_OPTIONS: readonly SelectOption<
  'DISCHARGED' | 'TRANSFERRED' | 'DECEASED'
>[] = [
  { value: 'DISCHARGED', label: 'Pulang Sehat / Rawat Jalan' },
  { value: 'TRANSFERRED', label: 'Dirujuk ke Fasilitas Lain' },
  { value: 'DECEASED', label: 'Meninggal Dunia' },
];

export const ADMISSION_STATUS_META: Record<
  string,
  { label: string; tone: 'neutral' | 'ok' | 'warn' | 'danger' | 'forest' | 'ochre' }
> = {
  ADMITTED: { label: 'Masuk Rawat', tone: 'forest' },
  IN_TREATMENT: { label: 'Dalam Perawatan', tone: 'ochre' },
  RECOVERING: { label: 'Pemulihan', tone: 'ok' },
  READY_FOR_DISCHARGE: { label: 'Siap Pulang', tone: 'ok' },
  DISCHARGED: { label: 'Pulang', tone: 'neutral' },
  TRANSFERRED: { label: 'Dirujuk', tone: 'neutral' },
  DECEASED: { label: 'Meninggal', tone: 'danger' },
};

export const EMERGENCY_STATUS_META: Record<
  string,
  { label: string; tone: 'neutral' | 'ok' | 'warn' | 'danger' | 'forest' | 'ochre' }
> = {
  ACTIVE: { label: 'Aktif IGD', tone: 'danger' },
  STABILIZED: { label: 'Stabil', tone: 'ochre' },
  ADMITTED: { label: 'Dirawat Inap', tone: 'forest' },
  DISCHARGED: { label: 'Pulang', tone: 'ok' },
  DECEASED: { label: 'Meninggal', tone: 'neutral' },
};

export const EMERGENCY_STATUS_OPTIONS: readonly SelectOption<
  'ACTIVE' | 'STABILIZED' | 'ADMITTED' | 'DISCHARGED' | 'DECEASED'
>[] = [
  { value: 'ACTIVE', label: 'Aktif IGD' },
  { value: 'STABILIZED', label: 'Stabil' },
  { value: 'ADMITTED', label: 'Dirawat Inap' },
  { value: 'DISCHARGED', label: 'Pulang' },
  { value: 'DECEASED', label: 'Meninggal' },
];
