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

export const RX_STATUS_FILTER_OPTIONS = [
  { value: '', label: 'Semua status resep' },
  { value: 'DRAFT', label: 'Draf' },
  { value: 'PENDING_REVIEW', label: 'Menunggu tinjauan' },
  { value: 'AUTHORIZED', label: 'Diotorisasi (Siap Dispense)' },
  { value: 'PARTIALLY_DISPENSED', label: 'Diserahkan sebagian' },
  { value: 'DISPENSED', label: 'Selesai diserahkan' },
  { value: 'CANCELLED', label: 'Dibatalkan' },
] as const;

export const MAR_ROUTE_OPTIONS = [
  { value: 'ORAL', label: 'Oral (Diminum)' },
  { value: 'INTRAVENOUS', label: 'Intravena (IV)' },
  { value: 'SUBCUTANEOUS', label: 'Subkutan (SC)' },
  { value: 'INTRAMUSCULAR', label: 'Intramuskular (IM)' },
  { value: 'TOPICAL', label: 'Topikal (Oles)' },
  { value: 'OPHTHALMIC', label: 'Tetes Mata' },
  { value: 'OTIC', label: 'Tetes Telinga' },
] as const;
