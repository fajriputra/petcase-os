export const PET_GENDERS = ['MALE', 'FEMALE', 'UNKNOWN'] as const;
export const PET_OWNER_RELATIONSHIPS = ['OWNER', 'CAREGIVER', 'PAYER'] as const;
export const DATA_PROVENANCES = ['CLINICIAN_VERIFIED', 'OWNER_REPORTED', 'IMPORTED'] as const;
export const SEVERITY_LEVELS = ['MILD', 'MODERATE', 'SEVERE', 'CRITICAL'] as const;
export const ALLERGEN_CATEGORIES = ['DRUG', 'FOOD', 'ENVIRONMENT', 'VACCINE'] as const;
export const PET_CONDITION_STATUSES = ['ACTIVE', 'RESOLVED', 'IN_REMISSION'] as const;
export const PET_ID_TYPES = ['MICROCHIP', 'TATTOO', 'PASSPORT', 'LICENSE_TAG'] as const;
export const TIMELINE_EVENT_TYPES = [
  'APPOINTMENT',
  'ENCOUNTER',
  'VACCINATION',
  'ADMISSION',
  'SURGERY',
  'GROOMING',
] as const;
