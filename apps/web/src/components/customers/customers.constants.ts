import type { CustomerFormValues } from './customers.schemas';

export const CUSTOMER_STATUS_OPTIONS = [
  { value: 'all', label: 'Semua status' },
  { value: 'true', label: 'Aktif' },
  { value: 'false', label: 'Nonaktif' },
] as const;

export const CUSTOMER_SORT_OPTIONS = [
  { value: 'created_at', label: 'Terbaru' },
  { value: 'full_name', label: 'Nama (A-Z)' },
] as const;

export const CUSTOMER_FORM_INITIAL: CustomerFormValues = {
  full_name: '',
  email: '',
  phone: '',
  notes: '',
  address_line1: '',
  address_city: '',
};
