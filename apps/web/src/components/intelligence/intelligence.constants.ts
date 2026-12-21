export const INTELLIGENCE_TABS = [
  { id: 'ai', label: 'Asisten AI Terkendali' },
  { id: 'forecast', label: 'Peramalan Stok (Demand Forecasting)' },
  { id: 'edi', label: 'EDI Pemasok' },
] as const;

export type IntelligenceTabId = (typeof INTELLIGENCE_TABS)[number]['id'];

export const AI_ASSIST_KIND_OPTIONS = [
  { value: 'SOAP_DRAFT', label: 'Draf Rekam Medis SOAP' },
  { value: 'DISCHARGE_SUMMARY', label: 'Draf Ringkasan Pulang Pasien' },
  { value: 'CLINICAL_SUMMARY', label: 'Ikhtisar Kronologis Kasus' },
  { value: 'ADMIN_REPLY', label: 'Draf Balasan Admin / Pelanggan' },
];
