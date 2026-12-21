export const PORTAL_TABS = [
  { id: 'overview', label: 'Ringkasan & Tautkan HP' },
  { id: 'passport', label: 'Buku Vaksin & Kunjungan Dokter' },
  { id: 'orders', label: 'Pesanan & Booking Saya' },
  { id: 'live', label: 'Grooming & Foto Pet Hotel Live' },
  { id: 'chat', label: 'Chat & Tele-Triage Cabang' },
] as const;

export type PortalTabId = (typeof PORTAL_TABS)[number]['id'];
