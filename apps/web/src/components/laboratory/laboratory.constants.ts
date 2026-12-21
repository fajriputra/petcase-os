import type { SelectOption } from '@/components/ui/select.types';
import type { LabOrderPriority, LabOrderStatus, LabResultFlag } from './laboratory.types';

export const LAB_PRIORITY_OPTIONS: readonly SelectOption<LabOrderPriority>[] = [
  { value: 'ROUTINE', label: 'Rutin (Normal)' },
  { value: 'URGENT', label: 'Mendesak (Urgent)' },
  { value: 'STAT', label: 'Segera (STAT / Darurat)' },
];

export const LAB_STATUS_FILTER_OPTIONS: readonly SelectOption[] = [
  { value: '', label: 'Semua status' },
  { value: 'ORDERED', label: 'Diminta' },
  { value: 'SAMPLE_COLLECTED', label: 'Sampel Diambil' },
  { value: 'IN_ANALYSIS', label: 'Sedang Dianalisis' },
  { value: 'RESULT_READY', label: 'Hasil Siap' },
  { value: 'VERIFIED', label: 'Terverifikasi (Terkunci)' },
];

export const LAB_STATUS_LABELS: Readonly<Record<LabOrderStatus, string>> = {
  ORDERED: 'Diminta',
  SAMPLE_COLLECTED: 'Sampel Diambil',
  IN_ANALYSIS: 'Sedang Dianalisis',
  RESULT_READY: 'Hasil Siap',
  VERIFIED: 'Terverifikasi (Terkunci)',
  CANCELLED: 'Dibatalkan',
};

export const LAB_RESULT_FLAG_OPTIONS: readonly SelectOption<LabResultFlag>[] = [
  { value: 'NORMAL', label: 'Normal' },
  { value: 'LOW', label: 'Rendah (Low)' },
  { value: 'HIGH', label: 'Tinggi (High)' },
  { value: 'CRITICAL', label: 'Kritis (Critical)' },
];

export const LAB_ORDER_CREATE_INITIAL = {
  pet_id: '',
  panel_name: '',
  priority: 'ROUTINE' as LabOrderPriority,
  clinical_notes: '',
};

export const LAB_SAMPLE_CREATE_INITIAL = {
  sample_type: '',
  notes: '',
};

export const LAB_RESULT_CREATE_INITIAL = {
  parameter_code: '',
  parameter_name: '',
  result_value: '',
  unit: '',
  reference_range: '',
  flag: 'NORMAL' as LabResultFlag,
  notes: '',
};
