import { describe, expect, it } from 'vitest';
import {
  categoryCreateSchema,
  diagnosisCreateSchema,
  procedureCreateSchema,
  resourceCreateSchema,
  serviceCreateSchema,
  taxRateCreateSchema,
  uomCreateSchema,
} from '@/components/catalogs/catalogs.schemas';
import { formatFileSize } from '@/components/files/files.constants';
import { createGrantSchema } from '@/components/platform/platform.schemas';

describe('Skema Zod M1B (Katalog Master, Berkas Privat & Platform Break-Glass)', () => {
  it('memvalidasi layanan, pajak desimal string, kategori, satuan, sumber daya & klinis', () => {
    expect(
      serviceCreateSchema.safeParse({
        code: 'KONSUL-1',
        name: 'Konsultasi Umum',
        category: 'CONSULTATION',
        durationMinutes: 30,
        defaultPrice: '150000.00',
      }).success,
    ).toBe(true);
    expect(
      serviceCreateSchema.safeParse({
        code: 'salah kode',
        name: 'A',
        category: 'CONSULTATION',
        durationMinutes: 2,
        defaultPrice: 'abc',
      }).success,
    ).toBe(false);

    expect(
      taxRateCreateSchema.safeParse({
        code: 'PPN_11',
        name: 'PPN 11%',
        ratePercent: '11.00',
        effectiveFrom: '2026-01-01',
        isInclusive: false,
      }).success,
    ).toBe(true);

    expect(
      uomCreateSchema.safeParse({ code: 'ML', name: 'Mililiter', isFractional: true }).success,
    ).toBe(true);
    expect(categoryCreateSchema.safeParse({ code: 'PAKAN', name: 'Pakan Hewan' }).success).toBe(
      true,
    );
    expect(
      resourceCreateSchema.safeParse({ type: 'EXAM_ROOM', code: 'POLI-1', name: 'Ruang Periksa 1' })
        .success,
    ).toBe(true);
    expect(
      diagnosisCreateSchema.safeParse({
        codeSystem: 'LOCAL',
        code: 'DERM-1',
        displayName: 'Dermatitis',
      }).success,
    ).toBe(true);
    expect(
      procedureCreateSchema.safeParse({
        code: 'SCALING',
        name: 'Scaling Gigi',
        category: 'Dental',
        defaultPrice: '350000',
      }).success,
    ).toBe(true);
  });

  it('memvalidasi form grant Break-Glass Platform Admin & formatFileSize', () => {
    expect(
      createGrantSchema.safeParse({
        organizationId: '11111111-2222-4333-8444-555555555555',
        scope: 'METADATA_ONLY',
        durationHours: 2,
        ticketRef: 'SUP-01',
        reason: 'Investigasi outbox event gagal pada tenant.',
      }).success,
    ).toBe(true);
    expect(
      createGrantSchema.safeParse({
        organizationId: 'bukan-uuid',
        scope: 'METADATA_ONLY',
        durationHours: 48,
        ticketRef: '',
        reason: 'pendek',
      }).success,
    ).toBe(false);

    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(2048)).toBe('2.0 KB');
    expect(formatFileSize(5 * 1024 * 1024)).toBe('5.0 MB');
  });
});
