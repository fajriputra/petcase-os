export const PRESCRIPTION_STATUSES = [
  'DRAFT',
  'PENDING_REVIEW',
  'AUTHORIZED',
  'PARTIALLY_DISPENSED',
  'DISPENSED',
  'CANCELLED',
] as const;

export const DOSAGE_FORMS = ['TABLET', 'CAPSULE', 'LIQUID', 'INJECTION', 'OINTMENT'] as const;
export const ADMINISTRATION_ROUTES = [
  'ORAL',
  'IV',
  'IM',
  'SC',
  'TOPICAL',
  'INHALATION',
  'OPHTHALMIC',
  'OTIC',
  'OTHER',
] as const;
export const INTERACTION_SEVERITIES = ['MILD', 'MODERATE', 'SEVERE', 'CRITICAL'] as const;
