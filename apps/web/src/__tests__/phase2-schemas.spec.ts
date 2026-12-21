import { describe, expect, it } from 'vitest';
import { storeProfileSchema } from '@/components/ecommerce/ecommerce.schemas';
import {
  createLabOrderSchema,
  createLabResultSchema,
} from '@/components/laboratory/laboratory.schemas';
import {
  accountDeletionSchema,
  emailOtpVerifySchema,
  publicBookingSchema,
  publicCheckoutSchema,
} from '@/components/public/public.schemas';

describe('Skema Zod Fase 2 (EP-14 & EP-15)', () => {
  it('mewajibkan alamat pengiriman saat metode bukan PICKUP pada checkout toko online', () => {
    const failed = publicCheckoutSchema.safeParse({
      customer_name: 'Nadia',
      customer_phone: '081234567890',
      customer_email: '',
      delivery_method: 'THIRD_PARTY_COURIER',
      courier_provider: 'GOSEND',
      shipping_address: '',
      notes: '',
    });
    expect(failed.success).toBe(false);

    const passedPickup = publicCheckoutSchema.safeParse({
      customer_name: 'Nadia',
      customer_phone: '081234567890',
      customer_email: '',
      delivery_method: 'PICKUP',
      courier_provider: 'SELF_PICKUP',
      shipping_address: '',
      notes: '',
    });
    expect(passedPickup.success).toBe(true);
  });

  it('memvalidasi booking online, OTP 6-digit, dan penghapusan akun UU PDP', () => {
    expect(
      publicBookingSchema.safeParse({
        service_name: 'Vaksinasi',
        customer_name: 'Budi',
        customer_phone: '081299887766',
        customer_email: '',
        pet_name: 'Mochi',
        species_label: 'Kucing',
        requested_start_at: '2026-12-25T10:00',
        notes: '',
      }).success,
    ).toBe(true);

    expect(
      emailOtpVerifySchema.safeParse({ email: 'user@klinik.id', code: '123456' }).success,
    ).toBe(true);
    expect(emailOtpVerifySchema.safeParse({ email: 'user@klinik.id', code: '12AB' }).success).toBe(
      false,
    );
    expect(accountDeletionSchema.safeParse({ reason: 'Tidak digunakan lagi' }).success).toBe(true);
  });

  it('memvalidasi order laboratorium, hasil parameter lab, dan profil toko cabang', () => {
    expect(
      createLabOrderSchema.safeParse({
        pet_id: '11111111-1111-4111-8111-111111111111',
        panel_name: 'Hematologi Lengkap (CBC)',
        priority: 'URGENT',
        clinical_notes: '',
      }).success,
    ).toBe(true);

    expect(
      createLabResultSchema.safeParse({
        parameter_code: 'WBC',
        parameter_name: 'Leukosit',
        result_value: '11.2',
        unit: '10^9/L',
        reference_range: '5.5-19.5',
        flag: 'NORMAL',
        notes: '',
      }).success,
    ).toBe(true);

    expect(
      storeProfileSchema.safeParse({
        is_listed: true,
        headline: 'Klinik 24 Jam',
        description: 'Layanan lengkap',
        accepts_online_booking: true,
        accepts_ecommerce: true,
        delivery_radius_km: '15',
        base_shipping_fee: '15000',
      }).success,
    ).toBe(true);
  });
});
