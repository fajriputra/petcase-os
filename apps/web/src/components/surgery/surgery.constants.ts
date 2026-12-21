export const SURGERY_STATUS_META: Record<
  string,
  { label: string; tone: 'neutral' | 'ok' | 'warn' | 'danger' | 'forest' | 'ochre' }
> = {
  REQUESTED: { label: 'Diajukan', tone: 'neutral' },
  SCHEDULED: { label: 'Terjadwal', tone: 'ochre' },
  PREPARATION: { label: 'Persiapan Pra-Operasi', tone: 'ochre' },
  IN_PROGRESS: { label: 'Sedang Berlangsung', tone: 'forest' },
  RECOVERY: { label: 'Pemulihan', tone: 'ok' },
  COMPLETED: { label: 'Selesai & Terkunci', tone: 'ok' },
  CANCELLED: { label: 'Dibatalkan', tone: 'danger' },
};

export const SURGERY_STEPS = [
  '1. Penjadwalan',
  '2. Tim Bedah',
  '3. Daftar Periksa Pra-Op',
  '4. Mulai Tindakan',
  '5. Anestesi',
  '6. Catatan Bedah',
  '7. Pemulihan',
  '8. Kunci Catatan',
] as const;
