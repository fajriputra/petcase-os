import { describe, expect, it } from 'vitest';
import { ApiClientError, describeApiError } from '@/lib/api-client';
import { businessEntityLabel } from '@/lib/format';
import {
  branchCreateSchema,
  branchEditSchema,
  customRoleSchema,
  forgotPasswordSchema,
  inferRegionFromCity,
  loginSchema,
  mfaSchema,
  onboardingSchema,
  orgSettingsSchema,
  registerSchema,
  resetPasswordSchema,
  slugify,
  staffInviteSchema,
} from '@/lib/forms/schemas';

describe('Zod form schemas (Bahasa Indonesia, tanpa validasi browser bawaan)', () => {
  it('loginSchema menolak email kosong/salah dan menerima kredensial valid', () => {
    const bad = loginSchema.safeParse({ email: 'bukan-email', password: '' });
    expect(bad.success).toBe(false);
    if (!bad.success) {
      expect(bad.error.issues.some((i) => i.path[0] === 'email')).toBe(true);
      expect(bad.error.issues.some((i) => i.path[0] === 'password')).toBe(true);
    }

    const ok = loginSchema.safeParse({
      email: 'pemilik@demo.petcare.test',
      password: 'PetCare#2026',
    });
    expect(ok.success).toBe(true);
  });

  it('mfaSchema menerima 6 digit TOTP atau 10 karakter kode pemulihan', () => {
    expect(mfaSchema.safeParse({ code: '123456' }).success).toBe(true);
    expect(mfaSchema.safeParse({ code: 'AB12CD34EF' }).success).toBe(true);
    expect(mfaSchema.safeParse({ code: '123' }).success).toBe(false);
  });

  it('registerSchema menolak konfirmasi kata sandi berbeda dan nomor telepon tidak valid', () => {
    const res = registerSchema.safeParse({
      fullName: 'Sari',
      email: 'sari@klinik.id',
      phone: 'abc',
      password: 'Password!123',
      confirmPassword: 'Berbeda!123',
    });
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.error.issues.some((i) => i.path[0] === 'confirmPassword')).toBe(true);
      expect(res.error.issues.some((i) => i.path[0] === 'phone')).toBe(true);
    }
  });

  it('onboardingSchema memvalidasi slug & kota, serta inferRegionFromCity menebak zona waktu', () => {
    expect(slugify('Klinik Hewan Nusantara #1!')).toBe('klinik-hewan-nusantara-1');
    expect(inferRegionFromCity('Denpasar').timezone).toBe('Asia/Makassar');
    expect(inferRegionFromCity('Jayapura').timezone).toBe('Asia/Jayapura');
    expect(inferRegionFromCity('Singapura')).toMatchObject({
      countryCode: 'SG',
      currencyCode: 'SGD',
    });
    expect(inferRegionFromCity('Kuala Lumpur')).toMatchObject({
      countryCode: 'MY',
      currencyCode: 'MYR',
    });
    expect(inferRegionFromCity('Jakarta Selatan')).toMatchObject({
      countryCode: 'ID',
      timezone: 'Asia/Jakarta',
      currencyCode: 'IDR',
    });

    const badSlug = onboardingSchema.safeParse({
      businessType: 'VETERINARY_CLINIC',
      name: 'Klinik A',
      city: 'Jakarta',
      slug: 'Tidak Valid!',
      countryCode: 'ID',
      timezone: 'Asia/Jakarta',
      currencyCode: 'IDR',
      branchName: 'Cabang Utama',
    });
    expect(badSlug.success).toBe(false);
  });

  it('forgotPasswordSchema & resetPasswordSchema memvalidasi email dan kecocokan kata sandi', () => {
    expect(forgotPasswordSchema.safeParse({ email: 'salah' }).success).toBe(false);
    expect(forgotPasswordSchema.safeParse({ email: 'pemilik@klinik.id' }).success).toBe(true);
    expect(
      resetPasswordSchema.safeParse({ password: 'Password!123', confirmPassword: 'Beda' }).success,
    ).toBe(false);
    expect(
      resetPasswordSchema.safeParse({ password: 'Password!123', confirmPassword: 'Password!123' })
        .success,
    ).toBe(true);
  });

  it('orgSettingsSchema mewajibkan NPWP bila isTaxRegistered = true', () => {
    const missingTax = orgSettingsSchema.safeParse({
      name: 'Klinik Nusantara',
      blindStockOpname: true,
      isTaxRegistered: true,
      taxRegistrationNo: '',
    });
    expect(missingTax.success).toBe(false);
    if (!missingTax.success) {
      expect(missingTax.error.issues[0]?.path[0]).toBe('taxRegistrationNo');
    }
  });

  it('branchCreateSchema & staffInviteSchema menolak kode/email tidak valid', () => {
    expect(
      branchCreateSchema.safeParse({
        code: 'jkt sel',
        name: 'Cabang',
        is24Hours: false,
        isEmergencyReady: false,
      }).success,
    ).toBe(false);

    expect(
      staffInviteSchema.safeParse({
        fullName: 'Budi Santoso',
        email: 'budi@klinik.id',
        branchScopeMode: 'EXPLICIT',
      }).success,
    ).toBe(true);
  });

  it('branchEditSchema dan customRoleSchema memvalidasi input edit cabang & peran kustom', () => {
    expect(
      branchEditSchema.safeParse({
        editName: 'A',
        editIs24Hours: false,
        editIsEmergencyReady: true,
        editIsActive: true,
      }).success,
    ).toBe(false);
    expect(
      branchEditSchema.safeParse({
        editName: 'Cabang Bintaro',
        editIs24Hours: true,
        editIsEmergencyReady: true,
        editIsActive: true,
      }).success,
    ).toBe(true);

    expect(
      customRoleSchema.safeParse({
        code: 'senior groomer',
        name: 'G',
        description: '',
        permissionCodes: [],
      }).success,
    ).toBe(false);
    expect(
      customRoleSchema.safeParse({
        code: 'SENIOR_GROOMER',
        name: 'Groomer Senior',
        description: 'Koordinator tim grooming.',
        permissionCodes: ['org.branch.read'],
      }).success,
    ).toBe(true);
  });

  it('businessEntityLabel memetakan label Opsi 2 untuk seluruh tipe bisnis', () => {
    expect(businessEntityLabel('PETSHOP')).toBe('Petshop');
    expect(businessEntityLabel('VETERINARY_PRACTICE')).toBe('Praktik');
    expect(businessEntityLabel('VETERINARY_CLINIC')).toBe('Klinik');
    expect(businessEntityLabel('ANIMAL_HOSPITAL')).toBe('Rumah Sakit');
    expect(businessEntityLabel('MIXED')).toBe('Bisnis');
    expect(businessEntityLabel(undefined)).toBe('Bisnis');
  });

  it('describeApiError meneruskan pesan 403 kuota/eskalasi namun menyamarkan 403 generik', () => {
    const quotaErr = new ApiClientError(403, {
      code: 'FORBIDDEN',
      sub_code: 'ENTITLEMENT_REQUIRED',
      message: 'Kuota cabang maksimum (3) telah tercapai.',
      details: [],
      request_id: 'req-1',
    });
    expect(describeApiError(quotaErr, 'fallback')).toBe(
      'Kuota cabang maksimum (3) telah tercapai.',
    );

    const verifyErr = new ApiClientError(403, {
      code: 'FORBIDDEN',
      sub_code: 'EMAIL_VERIFICATION_REQUIRED',
      message: 'Verifikasi email Anda terlebih dahulu sebelum mengundang staf.',
      details: [],
      request_id: 'req-3',
    });
    expect(describeApiError(verifyErr, 'fallback')).toBe(
      'Verifikasi email Anda terlebih dahulu sebelum mengundang staf.',
    );

    const genericForbidden = new ApiClientError(403, {
      code: 'FORBIDDEN',
      sub_code: null,
      message: 'Internal denied detail',
      details: [],
      request_id: 'req-2',
    });
    expect(describeApiError(genericForbidden, 'fallback')).toBe(
      'Anda tidak memiliki izin untuk melakukan tindakan ini.',
    );
  });
});
