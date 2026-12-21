import { describe, expect, it } from 'vitest';
import {
  customerFormSchema,
  pseudonymizeCustomerSchema,
} from '@/components/customers/customers.schemas';
import { createAllergySchema, createWeightSchema } from '@/components/patients/patients.schemas';
import { createAppointmentSchema } from '@/components/scheduling/scheduling.schemas';

describe('Skema Zod Milestone M2 (CRM, Pasien 360, Penjadwalan)', () => {
  it('memvalidasi form pelanggan & pseudonimisasi', () => {
    expect(customerFormSchema.safeParse({ full_name: 'A' }).success).toBe(false);
    expect(
      customerFormSchema.safeParse({ full_name: 'Siti Rahmawati', email: 'siti@contoh.id' })
        .success,
    ).toBe(true);
    expect(pseudonymizeCustomerSchema.safeParse({ reason: 'ok' }).success).toBe(false);
  });

  it('memvalidasi berat badan desimal positif & provenance alergi wajib', () => {
    expect(
      createWeightSchema.safeParse({ weight_kg: '0', provenance: 'CLINICIAN_VERIFIED' }).success,
    ).toBe(false);
    expect(
      createWeightSchema.safeParse({ weight_kg: '4.3500', provenance: 'CLINICIAN_VERIFIED' })
        .success,
    ).toBe(true);
    expect(
      createAllergySchema.safeParse({
        allergen_name: 'Amoxicillin',
        allergen_category: 'DRUG',
        severity: 'SEVERE',
        provenance: 'OWNER_REPORTED',
      }).success,
    ).toBe(true);
  });

  it('menolak rentang waktu janji temu tidak valid (ends_at <= starts_at)', () => {
    const uid = '11111111-1111-4111-8111-111111111111';
    expect(
      createAppointmentSchema.safeParse({
        pet_id: uid,
        service_id: uid,
        resource_id: uid,
        starts_at: '2026-12-25T10:00',
        ends_at: '2026-12-25T09:30',
      }).success,
    ).toBe(false);
  });
});
