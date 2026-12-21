export const HOSPITAL_ADVANCED_TABS = [
  { id: 'blood', label: 'Bank Darah Veteriner' },
  { id: 'icu', label: 'ICU & Ventilator' },
  { id: 'equipment', label: 'Kalibrasi Alat Medis' },
  { id: 'imaging', label: 'Radiologi DICOM/PACS' },
  { id: 'hl7', label: 'Ingesti Lab HL7/ASTM' },
] as const;

export type HospitalAdvancedTabId = (typeof HOSPITAL_ADVANCED_TABS)[number]['id'];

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
