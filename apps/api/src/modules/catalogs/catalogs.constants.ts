export const SERVICE_CATEGORIES = [
  'CONSULTATION',
  'VACCINATION',
  'GROOMING',
  'SURGERY',
  'DIAGNOSTIC',
  'BOARDING',
  'OTHER',
] as const;

export const RESOURCE_TYPES = [
  'STAFF',
  'EXAM_ROOM',
  'OPERATING_ROOM',
  'GROOMING_STATION',
  'EQUIPMENT',
] as const;

export const RESOURCE_TYPE_CODE_PREFIX: Readonly<Record<(typeof RESOURCE_TYPES)[number], string>> = {
  STAFF: 'STF',
  EXAM_ROOM: 'EXM',
  OPERATING_ROOM: 'OPR',
  GROOMING_STATION: 'GRM',
  EQUIPMENT: 'EQP',
};

export const OBSERVATION_VALUE_KINDS = ['NUMERIC', 'TEXT', 'BOOLEAN'] as const;

export const DECIMAL_STR_REGEX = /^\d+(\.\d{1,4})?$/;
export const SIGNED_DECIMAL_STR_REGEX = /^-?\d+(\.\d{1,4})?$/;
export const DIAGNOSIS_CODE_REGEX = /^[A-Z0-9._-]{2,64}$/;
export const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const MAX_CATALOG_DECIMAL_PRICE = 999_999_999_999;
