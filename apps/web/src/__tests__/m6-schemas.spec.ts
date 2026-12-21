import { describe, expect, it } from 'vitest';
import {
  createAdmissionSchema,
  createEmergencySchema,
  createWardSchema,
} from '@/components/hospital/hospital.schemas';
import {
  createBoardingReservationSchema,
  createBoardingRoomSchema,
  createGroomingSchema,
} from '@/components/pet-services/pet-services.schemas';
import { createAnesthesiaSchema, createSurgerySchema } from '@/components/surgery/surgery.schemas';

describe('Validasi Skema Zod Milestone M6 (Grooming, Boarding, Hospital & Surgery)', () => {
  const validUuid = '11111111-1111-4111-8111-111111111111';

  it('menolak jadwal grooming ketika waktu selesai <= waktu mulai', () => {
    const res = createGroomingSchema.safeParse({
      customer_id: validUuid,
      pet_id: validUuid,
      service_id: validUuid,
      scheduled_starts_at: '2026-12-20T10:00',
      scheduled_ends_at: '2026-12-20T09:00',
    });
    expect(res.success).toBe(false);
  });

  it('memvalidasi kamar dan reservasi boarding dengan benar', () => {
    expect(
      createBoardingRoomSchema.safeParse({
        code: 'CONDO-1',
        name: 'Cat Condo 1',
        room_tier: 'CAT_CONDO',
        daily_rate: '150000',
      }).success,
    ).toBe(true);

    expect(
      createBoardingReservationSchema.safeParse({
        customer_id: validUuid,
        pet_id: validUuid,
        planned_check_in: '2026-12-20T10:00',
        planned_check_out: '2026-12-22T10:00',
      }).success,
    ).toBe(true);
  });

  it('memvalidasi bangsal, rawat inap, IGD, dan pembedahan', () => {
    expect(createWardSchema.safeParse({ code: 'ICU', name: 'Bangsal ICU' }).success).toBe(true);
    expect(
      createAdmissionSchema.safeParse({
        pet_id: validUuid,
        acuity_level: 'SERIOUS',
        reason: 'Monitoring pasca bedah',
      }).success,
    ).toBe(true);
    expect(
      createEmergencySchema.safeParse({
        pet_id: validUuid,
        chief_complaint: 'Kejang akut',
        acuity_level: 'CRITICAL',
      }).success,
    ).toBe(true);
    expect(
      createSurgerySchema.safeParse({
        pet_id: validUuid,
        procedure_name: 'Ovariohisterektomi',
      }).success,
    ).toBe(true);
    expect(
      createAnesthesiaSchema.safeParse({
        protocol_summary: 'Isoflurane 1.5%',
      }).success,
    ).toBe(true);
  });
});
