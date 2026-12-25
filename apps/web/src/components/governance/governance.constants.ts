import type { SelectOption } from '@/components/ui/select.types';

export const GOVERNANCE_TABS = [
  {
    id: 'approvals',
    label: 'Persetujuan',
    permission: [
      'governance.approval.read',
      'governance.approval.act',
      'governance.approval.configure',
    ] as const,
  },
  {
    id: 'protocols',
    label: 'Protokol & SOP',
    permission: 'clinical.protocol.manage',
    entitlement: 'module.clinical',
  },
  { id: 'incidents', label: 'Laporan Insiden', permission: 'governance.incident.manage' },
  {
    id: 'medical-access',
    label: 'Riwayat Akses Medis',
    permission: 'governance.medical_audit.read',
    entitlement: 'module.clinical',
  },
] as const;

export type GovernanceTabId = (typeof GOVERNANCE_TABS)[number]['id'];

export const SEVERITY_META: Record<
  string,
  { label: string; tone: 'neutral' | 'ok' | 'warn' | 'danger' | 'forest' | 'ochre' }
> = {
  MILD: { label: 'Ringan', tone: 'neutral' },
  MODERATE: { label: 'Sedang', tone: 'ochre' },
  SEVERE: { label: 'Berat', tone: 'warn' },
  CRITICAL: { label: 'Kritis', tone: 'danger' },
};

export const PROTOCOL_CATEGORY_OPTIONS: readonly SelectOption<
  'TRIAGE' | 'SURGERY_CHECKLIST' | 'MONITORING' | 'ANESTHESIA'
>[] = [
  { value: 'TRIAGE', label: 'Triase Gawat Darurat' },
  { value: 'SURGERY_CHECKLIST', label: 'Daftar Periksa Bedah' },
  { value: 'MONITORING', label: 'Pemantauan Rawat Inap' },
  { value: 'ANESTHESIA', label: 'Panduan Anestesi' },
];

export const INCIDENT_TYPE_OPTIONS: readonly SelectOption<
  'MEDICATION_ERROR' | 'SURGERY_COMPLICATION' | 'BOARDING_INCIDENT' | 'SAFETY'
>[] = [
  { value: 'SAFETY', label: 'Keselamatan Fasilitas' },
  { value: 'MEDICATION_ERROR', label: 'Kesalahan Pemberian Obat' },
  { value: 'SURGERY_COMPLICATION', label: 'Komplikasi Tindakan Bedah' },
  { value: 'BOARDING_INCIDENT', label: 'Kejadian Penitipan Hewan' },
];

export const SEVERITY_OPTIONS: readonly SelectOption<
  'MILD' | 'MODERATE' | 'SEVERE' | 'CRITICAL'
>[] = [
  { value: 'MILD', label: 'Ringan' },
  { value: 'MODERATE', label: 'Sedang' },
  { value: 'SEVERE', label: 'Berat' },
  { value: 'CRITICAL', label: 'Kritis' },
];
