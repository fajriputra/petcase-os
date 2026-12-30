export const SURGERY_STATUSES = [
  'REQUESTED',
  'SCHEDULED',
  'PREPARATION',
  'IN_PROGRESS',
  'RECOVERY',
  'COMPLETED',
  'CANCELLED',
] as const;

export const SURGERY_ROLES = [
  'LEAD_SURGEON',
  'ASSISTANT_SURGEON',
  'ANESTHETIST',
  'SCRUB_NURSE',
] as const;

export const SURGERY_CHECKLIST_PHASES = ['PRE_OP', 'SIGN_IN', 'TIME_OUT', 'SIGN_OUT'] as const;

export const ANESTHESIA_METRIC_CODES = [
  'HR',
  'RR',
  'SPO2',
  'ETCO2',
  'BP',
  'TEMP',
  'OTHER',
] as const;
