export const PHARMACY_TABS = [
  { id: 'prescriptions', label: 'Resep & Label Obat', permission: 'pharmacy.prescription.read' },
  { id: 'mar', label: 'MAR Pemberian Obat', permission: 'clinical.medication.administer' },
  { id: 'drug-catalog', label: 'Profil & Interaksi Obat', permission: 'pharmacy.catalog.manage' },
  {
    id: 'expiry-controlled',
    label: 'FEFO Kedaluwarsa & Obat Terkontrol',
    permission: ['pharmacy.controlled.read', 'pharmacy.dispensing.confirm'] as const,
  },
] as const;

export type PharmacyTabId = (typeof PHARMACY_TABS)[number]['id'];

export const RX_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Draf',
  PENDING_REVIEW: 'Menunggu tinjauan',
  AUTHORIZED: 'Diotorisasi (Siap Dispense)',
  PARTIALLY_DISPENSED: 'Diserahkan sebagian',
  DISPENSED: 'Selesai diserahkan',
  CANCELLED: 'Dibatalkan',
};
