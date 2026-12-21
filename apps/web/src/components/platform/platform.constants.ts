export const PLATFORM_SCOPE_OPTIONS = [
  { value: 'METADATA_ONLY', label: 'Metadata saja (disarankan — konten klinis diblokir)' },
  { value: 'CLINICAL_EMERGENCY_APPROVED', label: 'Darurat klinis dengan persetujuan tiket' },
] as const;

export const PLATFORM_DURATION_OPTIONS = [
  { value: '1', label: '1 jam' },
  { value: '2', label: '2 jam (standar)' },
  { value: '4', label: '4 jam' },
  { value: '8', label: '8 jam' },
  { value: '24', label: '24 jam (maksimum)' },
] as const;
