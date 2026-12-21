import { describe, expect, it } from 'vitest';
import {
  addObservationSchema,
  createAmendmentSchema,
  finalizeEncounterSchema,
} from '@/components/clinical/clinical.schemas';

describe('Skema Zod Milestone M3 (Klinis SOAP, Finalisasi & Amandemen)', () => {
  it('mewajibkan atestasi = true pada finalisasi encounter', () => {
    expect(finalizeEncounterSchema.safeParse({ attestation: false }).success).toBe(false);
    expect(finalizeEncounterSchema.safeParse({ attestation: true }).success).toBe(true);
  });

  it('memvalidasi alasan dan isi amandemen medis', () => {
    expect(
      createAmendmentSchema.safeParse({
        amendment_type: 'ADDENDUM',
        amended_content: 'ok',
        reason: 'ok',
      }).success,
    ).toBe(false);
    expect(
      createAmendmentSchema.safeParse({
        amendment_type: 'CORRECTION',
        target_section: 'PLAN',
        amended_content: 'Tambahan terapi cairan selama 3 hari.',
        reason: 'Hasil lab feses diterima sore hari',
      }).success,
    ).toBe(true);
  });

  it('memvalidasi nilai observasi desimal', () => {
    expect(
      addObservationSchema.safeParse({
        code: 'TEMP_C',
        display_name: 'Suhu Rektal',
        value: '38.75',
        unit: 'C',
      }).success,
    ).toBe(true);
  });
});
