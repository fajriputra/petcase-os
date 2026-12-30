import type { BadgeTone } from '@/components/ui/badge.constants';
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
    permission: [
      'clinical.protocol.manage',
      'clinical.encounter.read',
      'clinical.encounter.write',
    ] as const,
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

export const GOVERNANCE_SECTION_META = {
  approvals: {
    title: 'Persetujuan Berjenjang',
    description:
      'Tinjau dan proses keputusan pengajuan pembelian, penyesuaian stok, serta atur alur persetujuan berjenjang.',
    permission: [
      'governance.approval.read',
      'governance.approval.act',
      'governance.approval.configure',
    ] as const,
    entitlement: undefined,
  },
  protocols: {
    title: 'Protokol & SOP Klinis',
    description: 'Kelola standar operasional dan riwayat versi protokol yang disetujui tim dokter hewan.',
    permission: [
      'clinical.protocol.manage',
      'clinical.encounter.read',
      'clinical.encounter.write',
    ] as const,
    entitlement: 'module.clinical',
  },
  incidents: {
    title: 'Laporan Insiden',
    description: 'Catat kejadian operasional serta kelola rencana tindakan perbaikan (CAPA) di cabang.',
    permission: 'governance.incident.manage',
    entitlement: undefined,
  },
  'medical-access': {
    title: 'Riwayat Akses Medis',
    description:
      'Audit forensik otomatis setiap kali staf membuka, mengunduh, atau mengekspor rekam medis pasien.',
    permission: 'governance.medical_audit.read',
    entitlement: 'module.clinical',
  },
} as const;

export const APPROVAL_TARGET_TYPE_OPTIONS: readonly SelectOption<
  'PURCHASE_ORDER' | 'STOCK_COUNT' | 'REFUND' | 'STOCK_TRANSFER'
>[] = [
  { value: 'PURCHASE_ORDER', label: 'Purchase Order (PO)' },
  { value: 'STOCK_COUNT', label: 'Stock Opname' },
  { value: 'REFUND', label: 'Pengembalian Dana (Refund)' },
  { value: 'STOCK_TRANSFER', label: 'Transfer Stok Antar Gudang' },
];

export const APPROVAL_STATUS_FILTER_OPTIONS: readonly SelectOption<string>[] = [
  { value: '', label: 'Semua status' },
  { value: 'SUBMITTED', label: 'Menunggu Persetujuan' },
  { value: 'APPROVED', label: 'Disetujui' },
  { value: 'REJECTED', label: 'Ditolak' },
  { value: 'CANCELLED', label: 'Dibatalkan' },
];

export const SEVERITY_META: Record<string, { label: string; tone: BadgeTone }> = {
  MILD: { label: 'Ringan', tone: 'neutral' },
  MODERATE: { label: 'Sedang', tone: 'ochre' },
  SEVERE: { label: 'Berat', tone: 'warn' },
  CRITICAL: { label: 'Kritis', tone: 'danger' },
};

export const INCIDENT_STATUS_META: Record<string, { label: string; tone: BadgeTone }> = {
  REPORTED: { label: 'Dilaporkan', tone: 'ochre' },
  UNDER_INVESTIGATION: { label: 'Dalam Investigasi', tone: 'warn' },
  ACTION_REQUIRED: { label: 'Perlu Tindakan', tone: 'danger' },
  RESOLVED: { label: 'Selesai', tone: 'ok' },
  CLOSED: { label: 'Ditutup', tone: 'neutral' },
};

export const INCIDENT_NEXT_STATUS_MAP: Readonly<Record<string, readonly string[]>> = {
  REPORTED: ['UNDER_INVESTIGATION', 'ACTION_REQUIRED', 'RESOLVED'],
  UNDER_INVESTIGATION: ['ACTION_REQUIRED', 'RESOLVED', 'CLOSED'],
  ACTION_REQUIRED: ['UNDER_INVESTIGATION', 'RESOLVED'],
  RESOLVED: ['CLOSED', 'ACTION_REQUIRED'],
  CLOSED: [],
};

export const PROTOCOL_CATEGORY_META: Record<string, { label: string; tone: BadgeTone }> = {
  TRIAGE: { label: 'Triase Gawat Darurat', tone: 'danger' },
  SURGERY_CHECKLIST: { label: 'Daftar Periksa Bedah', tone: 'forest' },
  MONITORING: { label: 'Pemantauan Rawat Inap', tone: 'ok' },
  ANESTHESIA: { label: 'Panduan Anestesi', tone: 'warn' },
};

export const PROTOCOL_CATEGORY_OPTIONS: readonly SelectOption<
  'TRIAGE' | 'SURGERY_CHECKLIST' | 'MONITORING' | 'ANESTHESIA'
>[] = [
  { value: 'TRIAGE', label: 'Triase Gawat Darurat' },
  { value: 'SURGERY_CHECKLIST', label: 'Daftar Periksa Bedah' },
  { value: 'MONITORING', label: 'Pemantauan Rawat Inap' },
  { value: 'ANESTHESIA', label: 'Panduan Anestesi' },
];

export const PROTOCOL_STATUS_FILTER_OPTIONS: readonly SelectOption<string>[] = [
  { value: '', label: 'Semua status' },
  { value: 'true', label: 'Aktif' },
  { value: 'false', label: 'Nonaktif' },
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

export const INCIDENT_STATUS_FILTER_OPTIONS: readonly SelectOption<string>[] = [
  { value: '', label: 'Semua status' },
  { value: 'REPORTED', label: 'Dilaporkan' },
  { value: 'UNDER_INVESTIGATION', label: 'Dalam Investigasi' },
  { value: 'ACTION_REQUIRED', label: 'Perlu Tindakan' },
  { value: 'RESOLVED', label: 'Selesai' },
  { value: 'CLOSED', label: 'Ditutup' },
];

export const MEDICAL_RESOURCE_TYPE_OPTIONS: readonly SelectOption<string>[] = [
  { value: '', label: 'Semua jenis catatan' },
  { value: 'ENCOUNTER', label: 'Kunjungan Klinis' },
  { value: 'PRESCRIPTION', label: 'Resep Obat' },
  { value: 'MEDICAL_FILE', label: 'Berkas Medis' },
  { value: 'PATIENT_TIMELINE', label: 'Linimasa Pasien' },
  { value: 'ADMISSION', label: 'Rawat Inap' },
  { value: 'SURGERY', label: 'Pembedahan' },
];

export const MEDICAL_ACCESS_ACTION_OPTIONS: readonly SelectOption<string>[] = [
  { value: '', label: 'Semua aktivitas' },
  { value: 'VIEW', label: 'Lihat' },
  { value: 'DOWNLOAD_SIGNED_URL', label: 'Unduh Berkas' },
  { value: 'EXPORT', label: 'Ekspor' },
];
