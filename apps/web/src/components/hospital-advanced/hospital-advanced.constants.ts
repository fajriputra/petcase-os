export const HOSPITAL_ADVANCED_TABS = [
  { id: 'blood', label: 'Bank Darah Veteriner' },
  { id: 'icu', label: 'ICU & Ventilator' },
  { id: 'equipment', label: 'Kalibrasi Alat Medis' },
  { id: 'imaging', label: 'Radiologi DICOM/PACS' },
  { id: 'hl7', label: 'Ingesti Lab HL7/ASTM' },
] as const;

export type HospitalAdvancedTabId = (typeof HOSPITAL_ADVANCED_TABS)[number]['id'];

export const HOSPITAL_ADVANCED_SECTION_META = {
  blood: {
    title: 'Bank Darah Veteriner',
    description: 'Pantau stok kantong darah donor, golongan darah, dan kesiapan transfusi darurat.',
  },
  icu: {
    title: 'ICU & Ventilator',
    description: 'Pantau log pemantauan intensif FiO2, PEEP, SpO2, EtCO2, dan mode ventilasi.',
  },
  equipment: {
    title: 'Kalibrasi Alat Medis',
    description: 'Kelola inventaris aset medis serta jadwal dan riwayat kalibrasi berkala.',
  },
  imaging: {
    title: 'Radiologi (DICOM / PACS)',
    description: 'Catat studi pencitraan X-Ray, USG, CT, MRI, dan tautan viewer PACS pasien.',
  },
  hl7: {
    title: 'Integrasi Lab (HL7 / ASTM)',
    description: 'Ingesti dan parsing otomatis payload hasil perangkat analyzer laboratorium.',
  },
} as const;

export const IMAGING_MODALITY_OPTIONS = [
  { value: 'XRAY', label: 'X-Ray Radiografi' },
  { value: 'USG', label: 'Ultrasonografi (USG)' },
  { value: 'CT', label: 'CT Scan' },
  { value: 'MRI', label: 'MRI' },
  { value: 'ENDOSCOPY', label: 'Endoskopi' },
];

export const LAB_PROTOCOL_OPTIONS = [
  { value: 'HL7', label: 'HL7 v2.x (OBX)' },
  { value: 'ASTM', label: 'ASTM E1394 (R|)' },
];

export const CALIBRATION_RESULT_OPTIONS = [
  { value: 'PASS', label: 'Lulus (PASS)' },
  { value: 'CONDITIONAL', label: 'Lulus Bersyarat (CONDITIONAL)' },
  { value: 'FAIL', label: 'Gagal / Perlu Perbaikan (FAIL)' },
] as const;

export const BLOOD_COMPONENT_OPTIONS = [
  { value: 'Whole Blood', label: 'Whole Blood (Darah Utuh)' },
  { value: 'Packed RBC (pRBC)', label: 'Packed RBC (pRBC)' },
  { value: 'Fresh Frozen Plasma (FFP)', label: 'Fresh Frozen Plasma (FFP)' },
  { value: 'Platelet Rich Plasma (PRP)', label: 'Platelet Rich Plasma (PRP)' },
];
