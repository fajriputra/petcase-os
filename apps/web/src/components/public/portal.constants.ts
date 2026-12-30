import type { SelectOption } from '@/components/ui/select.types';

export const PORTAL_TABS = [
  { id: 'overview', label: 'Ringkasan & Tautkan HP' },
  { id: 'passport', label: 'Buku Vaksin & Kunjungan Dokter' },
  { id: 'orders', label: 'Pesanan, Booking & Kasir' },
  { id: 'live', label: 'Grooming & Foto Pet Hotel Live' },
  { id: 'chat', label: 'Chat & Tele-Triage Cabang' },
  { id: 'articles', label: 'Artikel Saya' },
] as const;

export type PortalTabId = (typeof PORTAL_TABS)[number]['id'];

export const PORTAL_CHAT_TYPE_OPTIONS: readonly SelectOption<string>[] = [
  { value: 'GENERAL', label: 'Tanya Cabang / Grooming' },
  { value: 'TELE_TRIAGE', label: 'Tele-Triage Dokter Hewan' },
];
