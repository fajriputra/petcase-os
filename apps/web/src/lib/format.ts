/** Utilitas format tampilan (Bahasa Indonesia). */

const RELATIVE_UNITS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
];

export function formatRelativeTime(iso: string, now: Date = new Date()): string {
  const diffSeconds = Math.round((new Date(iso).getTime() - now.getTime()) / 1000);
  const abs = Math.abs(diffSeconds);
  if (abs < 45) {
    return 'baru saja';
  }
  const rtf = new Intl.RelativeTimeFormat('id-ID', { numeric: 'auto' });
  for (const [unit, secondsInUnit] of RELATIVE_UNITS) {
    if (abs >= secondsInUnit) {
      return rtf.format(Math.round(diffSeconds / secondsInUnit), unit);
    }
  }
  return rtf.format(Math.round(diffSeconds / 60), 'minute');
}

export function formatHmToAmPm(hm?: string | null): string {
  if (!hm) return '-';
  const trimmed = hm.trim();
  if (!trimmed) return '-';
  if (/\b(am|pm)\b/i.test(trimmed)) {
    const amPmMatch = /^(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)$/i.exec(trimmed);
    if (amPmMatch && amPmMatch[1] && amPmMatch[2] && amPmMatch[3]) {
      const h = Number.parseInt(amPmMatch[1], 10);
      if (Number.isFinite(h) && h >= 1 && h <= 12) {
        return `${String(h).padStart(2, '0')}:${amPmMatch[2]} ${amPmMatch[3].toUpperCase()}`;
      }
    }
    return trimmed;
  }
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(trimmed);
  if (!match || !match[1] || !match[2]) return trimmed;
  const hh = Number.parseInt(match[1], 10);
  const mm = match[2];
  if (!Number.isFinite(hh) || hh < 0 || hh > 24) return trimmed;
  const normalizedHour = hh === 24 ? 0 : hh;
  const period = normalizedHour >= 12 ? 'PM' : 'AM';
  const hour12 = normalizedHour % 12 === 0 ? 12 : normalizedHour % 12;
  return `${String(hour12).padStart(2, '0')}:${mm} ${period}`;
}

export function formatTimeAmPm(
  isoOrDate: string | Date | null | undefined,
  timeZone?: string,
): string {
  if (!isoOrDate) return '-';
  const parsed = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(parsed.getTime())) {
    return typeof isoOrDate === 'string' ? isoOrDate : '-';
  }
  const parts = new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone,
  }).formatToParts(parsed);
  const hour = parts.find((p) => p.type === 'hour')?.value ?? '12';
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  const dayPeriod = (parts.find((p) => p.type === 'dayPeriod')?.value ?? 'AM').toUpperCase();
  return `${hour}:${minute} ${dayPeriod}`;
}

export function formatDateTime(
  iso: string | Date | null | undefined,
  timeZone?: string,
): string {
  if (!iso) return '-';
  const parsed = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return typeof iso === 'string' ? iso : '-';
  }
  const datePart = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone,
  }).format(parsed);
  const timePart = formatTimeAmPm(parsed, timeZone);
  return `${datePart}, ${timePart}`;
}

export function formatDate(
  iso: string | Date | null | undefined,
  timeZone?: string,
): string {
  if (!iso) return '-';
  const parsed = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return typeof iso === 'string' ? iso : '-';
  }
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone,
  }).format(parsed);
}

export function formatLongDate(date: Date, timeZone?: string): string {
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone,
  }).format(date);
}

export function greetingForHour(date: Date, timeZone?: string): string {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone }).format(date),
  );
  if (hour < 11) return 'Selamat pagi';
  if (hour < 15) return 'Selamat siang';
  if (hour < 18) return 'Selamat sore';
  return 'Selamat malam';
}

export function firstName(fullName: string): string {
  const cleaned = fullName.replace(/^(drh?\.?|dr\.?)\s+/i, '').trim();
  return cleaned.split(/\s+/)[0] ?? fullName;
}

export function initials(fullName: string): string {
  const parts = fullName
    .replace(/^(drh?\.?|dr\.?)\s+/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const letters = [parts[0]?.[0], parts.length > 1 ? parts[parts.length - 1]?.[0] : parts[0]?.[1]];
  return letters.filter(Boolean).join('').toUpperCase();
}

export function formatCurrencyString(amount: string, currency = 'IDR'): string {
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) {
    return `${currency} ${amount}`;
  }
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency,
    maximumFractionDigits: currency === 'IDR' ? 0 : 2,
  }).format(numeric);
}

export const formatMoney = formatCurrencyString;

const BUSINESS_TYPE_LABELS: Record<string, string> = {
  PETSHOP: 'Petshop, grooming & boarding',
  VETERINARY_PRACTICE: 'Praktik dokter hewan',
  VETERINARY_CLINIC: 'Klinik hewan',
  ANIMAL_HOSPITAL: 'Rumah sakit hewan',
  MIXED: 'Grup multi-layanan',
};

export function businessTypeLabel(value: string): string {
  return BUSINESS_TYPE_LABELS[value] ?? value;
}

const BUSINESS_ENTITY_LABELS: Record<string, string> = {
  PETSHOP: 'Petshop',
  VETERINARY_PRACTICE: 'Praktik',
  VETERINARY_CLINIC: 'Klinik',
  ANIMAL_HOSPITAL: 'Rumah Sakit',
  MIXED: 'Bisnis',
};

/** Label entitas dinamis di dalam ruang kerja sesuai tipe bisnis (Opsi 2). */
export function businessEntityLabel(value?: string | null): string {
  return (value && BUSINESS_ENTITY_LABELS[value]) ?? 'Bisnis';
}

const SUBSCRIPTION_STATUS_LABELS: Record<string, string> = {
  TRIALING: 'Masa uji coba',
  ACTIVE: 'Aktif',
  PAST_DUE: 'Tertunggak',
  GRACE_PERIOD: 'Masa tenggang',
  SUSPENDED: 'Ditangguhkan',
  CANCELLED: 'Dibatalkan',
};

export function subscriptionStatusLabel(value: string): string {
  return SUBSCRIPTION_STATUS_LABELS[value] ?? value;
}

const ENTITLEMENT_LABELS: Record<string, string> = {
  'limit.max_branches': 'Batas cabang',
  'limit.max_staff': 'Batas staf',
  'module.clinical': 'Klinis',
  'module.pharmacy': 'Farmasi',
  'module.inventory': 'Inventaris',
  'module.procurement': 'Pengadaan',
  'module.hospital': 'Rawat inap',
  'module.surgery': 'Bedah',
  'module.pos': 'Kasir (POS)',
  'module.grooming': 'Grooming',
  'module.boarding': 'Boarding',
  'module.webhooks': 'Webhook',
  'module.whatsapp': 'WhatsApp',
  'module.loyalty': 'Promo & loyalitas',
};

export function entitlementLabel(code: string): string {
  return ENTITLEMENT_LABELS[code] ?? code;
}

const AUDIT_ACTION_LABELS: Record<string, string> = {
  ORGANIZATION_CREATED: 'Bisnis dibuat',
  ORGANIZATION_UPDATED: 'Profil bisnis diperbarui',
  BRANCH_CREATED: 'Cabang ditambahkan',
  BRANCH_UPDATED: 'Data cabang diperbarui',
  BRANCH_UPDATE_NOT_FOUND: 'Percobaan ubah cabang yang tidak ditemukan',
  BRANCH_OPERATING_HOURS_UPDATED: 'Jam operasional diperbarui',
  BRANCH_HOLIDAY_UPSERTED: 'Hari libur cabang disimpan',
  BRANCH_HOLIDAY_DELETED: 'Hari libur cabang dihapus',
  BRANCH_STATIC_QRIS_UPDATED: 'QRIS statis cabang diperbarui',
  FILE_UPLOAD_REQUESTED: 'Permintaan unggah berkas privat',
  FILE_UPLOAD_CONFIRMED: 'Berkas privat terverifikasi',
  FILE_UPLOAD_REJECTED: 'Berkas ditolak pemindaian keamanan',
  FILE_DELETED: 'Berkas privat dihapus',
  CATALOG_SERVICE_CREATED: 'Layanan baru ditambahkan',
  CATALOG_SERVICE_UPDATED: 'Layanan diperbarui',
  CATALOG_TAX_RATE_CREATED: 'Tarif pajak ditambahkan',
  CATALOG_TAX_RATE_UPDATED: 'Tarif pajak diperbarui',
  CATALOG_CATEGORY_CREATED: 'Kategori produk ditambahkan',
  CATALOG_CATEGORY_UPDATED: 'Kategori produk diperbarui',
  CATALOG_UOM_CREATED: 'Satuan ukuran ditambahkan',
  CATALOG_RESOURCE_CREATED: 'Sumber daya cabang ditambahkan',
  CATALOG_RESOURCE_UPDATED: 'Sumber daya cabang diperbarui',
  CATALOG_DIAGNOSIS_CREATED: 'Diagnosis kustom ditambahkan',
  CATALOG_PROCEDURE_CREATED: 'Prosedur klinis ditambahkan',
  CATALOG_PROCEDURE_UPDATED: 'Prosedur klinis diperbarui',
  PLATFORM_BREAK_GLASS_GRANTED: 'Akses break-glass platform dibuat',
  PLATFORM_BREAK_GLASS_REVOKED: 'Akses break-glass platform dicabut',
  PLATFORM_DIAGNOSTICS_READ: 'Diagnostik metadata dibaca platform',
  DEPARTMENT_CREATED: 'Departemen ditambahkan',
  DEPARTMENT_UPDATED: 'Departemen diperbarui',
  ROLE_CREATED: 'Peran kustom dibuat',
  ROLE_UPDATED: 'Peran kustom diperbarui',
  MEMBERSHIP_INVITED: 'Staf ditambahkan',
  MEMBERSHIP_STATUS_UPDATED: 'Status staf diubah',
  MEMBERSHIP_BRANCHES_UPDATED: 'Akses cabang staf diubah',
  MEMBERSHIP_ROLES_UPDATED: 'Peran staf diubah',
  SUBSCRIPTION_PLAN_CHANGED: 'Paket langganan diubah',
  AUTHZ_PERMISSION_DENIED: 'Akses ditolak: izin tidak mencukupi',
  AUTHZ_BRANCH_DENIED: 'Akses ditolak: cabang di luar cakupan',
  AUTHZ_BRANCH_MISMATCH: 'Akses ditolak: konteks cabang tidak cocok',
  AUTHZ_ORG_DENIED: 'Akses ditolak: bisnis tidak valid',
  AUTHZ_MEMBERSHIP_DENIED: 'Akses ditolak: bukan anggota bisnis',
  AUTHZ_SURFACE_MISMATCH: 'Akses ditolak: tipe akun tidak sesuai',
};

export function auditActionLabel(action: string): string {
  return AUDIT_ACTION_LABELS[action] ?? action;
}

/** Alias praktis format Rupiah (IDR). */
export function formatIdr(amount: string | number): string {
  return formatMoney(String(amount), 'IDR');
}

const COMMON_ENUM_LABELS: Readonly<Record<string, string>> = {
  // Trust badges & public directory
  RATING_TERBAIK: 'Rating Terbaik',
  MITRA_UNGGULAN: 'Mitra Unggulan',
  SIAGA_24_JAM: 'Siaga 24 Jam',
  TOKO_ONLINE: 'Toko Online',
  BOOKING_24_7: 'Booking 24/7',
  GOOGLE_REVIEWS: 'Google Reviews',
  // Storefront & delivery
  PENDING_PAYMENT: 'Menunggu Pembayaran',
  PAID: 'Lunas',
  PACKING: 'Sedang Dikemas',
  READY_FOR_PICKUP: 'Siap Diambil',
  SHIPPED: 'Dikirim',
  COMPLETED: 'Selesai',
  CANCELLED: 'Dibatalkan',
  PICKUP: 'Ambil di Toko',
  SELF_PICKUP: 'Ambil di Toko',
  BRANCH_COURIER: 'Kurir Cabang',
  BRANCH_DRIVER: 'Kurir Cabang',
  THIRD_PARTY_COURIER: 'Kurir Pihak Ketiga',
  QRIS_DYNAMIC: 'QRIS Dinamis',
  QRIS_STATIC: 'QRIS Statis',
  PAY_ON_DELIVERY: 'Bayar di Lokasi',
  ONLINE_ORDER: 'Pesanan Online',
  ONLINE_BOOKING: 'Booking Online',
  CLINIC_VISIT: 'Kunjungan Klinik',
  POS_SALE: 'Transaksi Kasir',
  ECOMMERCE_ORDER: 'Pesanan Online',
  // Booking, grooming, boarding, clinical & inventory
  PENDING: 'Menunggu',
  CONFIRMED: 'Dikonfirmasi',
  REJECTED: 'Ditolak',
  CONVERTED: 'Masuk Jadwal',
  SCHEDULED: 'Terjadwal',
  CHECKED_IN: 'Sudah Check-In',
  CHECKED_OUT: 'Sudah Check-Out',
  IN_PROGRESS: 'Sedang Berlangsung',
  NO_SHOW: 'Tidak Hadir',
  FINALIZED: 'Difinalisasi',
  DRAFT: 'Draf',
  OPEN: 'Terbuka',
  CLOSED: 'Ditutup',
  VOID: 'Dibatalkan',
  PARTIALLY_PAID: 'Dibayar Sebagian',
  PARTIALLY_DISPENSED: 'Diserahkan Sebagian',
  PARTIALLY_RECEIVED: 'Diterima Sebagian',
  DISPENSED: 'Diserahkan',
  AUTHORIZED: 'Disetujui',
  APPROVED: 'Disetujui',
  SUBMITTED: 'Diajukan',
  RECEIVED: 'Diterima',
  IN_TRANSIT: 'Dalam Perjalanan',
  AVAILABLE: 'Tersedia',
  RESERVED: 'Direservasi',
  CONSUMED: 'Terpakai',
  RELEASED: 'Dilepas',
  EXPIRED: 'Kedaluwarsa',
  ACTIVE: 'Aktif',
  INACTIVE: 'Nonaktif',
  SUCCESS: 'Berhasil',
  FAILED: 'Gagal',
  IN_APP: 'Di Aplikasi',
  LIFE_THREATENING: 'Mengancam Jiwa',
  TRIALING: 'Masa Uji Coba',
  PAST_DUE: 'Tertunggak',
  GRACE_PERIOD: 'Masa Tenggang',
  SUSPENDED: 'Ditangguhkan',
  // Platform, clinical consent, incidents, lab, AI, EDI & integrations
  METADATA_ONLY: 'Metadata Saja',
  CLINICAL_EMERGENCY_APPROVED: 'Darurat Klinis Disetujui',
  PENDING_SIGNATURE: 'Menunggu Tanda Tangan',
  SIGNED: 'Ditandatangani',
  REVOKED: 'Dicabut',
  OWNER: 'Pemilik Hewan',
  CAREGIVER: 'Wali / Pendamping',
  WITNESS: 'Saksi',
  CLINICIAN: 'Dokter Hewan',
  RESOLVED: 'Selesai',
  REMISSION: 'Remisi',
  UNDER_REVIEW: 'Dalam Peninjauan',
  REPORTED: 'Dilaporkan',
  UNDER_INVESTIGATION: 'Dalam Investigasi',
  ACTION_REQUIRED: 'Perlu Tindakan',
  MILD: 'Ringan',
  MODERATE: 'Sedang',
  SEVERE: 'Berat',
  MEDICATION_ERROR: 'Kesalahan Obat',
  SURGERY_COMPLICATION: 'Komplikasi Bedah',
  BOARDING_INCIDENT: 'Kejadian Penitipan',
  SAFETY: 'Keselamatan Fasilitas',
  TRIAGE: 'Triase Gawat Darurat',
  SURGERY_CHECKLIST: 'Daftar Periksa Bedah',
  MONITORING: 'Pemantauan Rawat Inap',
  ANESTHESIA: 'Panduan Anestesi',
  PURCHASE_ORDER: 'Purchase Order',
  STOCK_COUNT: 'Stock Opname',
  REFUND: 'Pengembalian Dana',
  STOCK_TRANSFER: 'Transfer Stok',
  VIEW: 'Lihat',
  DOWNLOAD_SIGNED_URL: 'Unduh Berkas',
  EXPORT: 'Ekspor',
  ENCOUNTER: 'Kunjungan Klinis',
  MEDICAL_FILE: 'Berkas Medis',
  PATIENT_TIMELINE: 'Linimasa Pasien',
  ADMISSION: 'Rawat Inap',
  SURGERY: 'Pembedahan',
  ROUTINE: 'Rutin',
  URGENT: 'Mendesak',
  STAT: 'Darurat (STAT)',
  COLLECTED: 'Diambil',
  NORMAL: 'Normal',
  LOW: 'Rendah',
  HIGH: 'Tinggi',
  CRITICAL: 'Kritis',
  SOAP_DRAFT: 'Draf SOAP',
  DISCHARGE_SUMMARY: 'Ringkasan Pulang',
  CLINICAL_SUMMARY: 'Ikhtisar Kasus',
  ADMIN_REPLY: 'Balasan Admin',
  ASN_INBOUND: 'ASN Masuk',
  INVOICE_INBOUND: 'Faktur Masuk',
  PO_OUTBOUND: 'PO Keluar',
  INBOUND: 'Masuk',
  OUTBOUND: 'Keluar',
  SENT: 'Terkirim',
  SENT_TO_SUPPLIER: 'Dikirim ke Pemasok',
  ORDERED: 'Dipesan',
  ACKNOWLEDGED: 'Dikonfirmasi Pemasok',
  DISCREPANCY: 'Selisih Dokumen',
  PROCESSED: 'Diproses',
  FAILURE: 'Gagal',
  DENIED: 'Ditolak',
  SURGERY_CASE: 'Tindakan Bedah',
  PRESCRIPTION: 'Resep Obat',
  MANUAL_HOLD: 'Penahanan Manual',
  COOLPAY: 'CoolPay',
  WHATSAPP_CLOUD: 'WhatsApp Cloud API',
  WHATSAPP_QR: 'WhatsApp Scan QR',
  BITESHIP: 'Biteship',
  SMTP_CUSTOM: 'SMTP Kustom',
  SETTLEMENT: 'Lunas',
  DENY: 'Ditolak',
  // Payment & accounting
  QRIS: 'QRIS',
  VA_BCA: 'VA BCA',
  VA_MANDIRI: 'VA Mandiri',
  VA_BNI: 'VA BNI',
  VA_BRI: 'VA BRI',
  VA_CIMB: 'VA CIMB Niaga',
  VA_BSS: 'VA Bank Sahabat Sampoerna',
  VA_SINARMAS: 'VA Bank Sinarmas',
  RETAIL_ALFAMART: 'Alfamart',
  RETAIL_ALFAMIDI: 'Alfamidi',
  RETAIL_POS_INDONESIA: 'Pos Indonesia',
  RETAIL_PEGADAIAN: 'Pegadaian',
  RETAIL_DANDAN: 'Dan+Dan',
  BANK_TRANSFER: 'Transfer Bank',
  CREDIT_CARD: 'Kartu Kredit',
  CASH: 'Tunai',
  MANUAL_TRANSFER: 'Transfer Manual',
  DEBIT: 'Debit',
  CREDIT: 'Kredit',
  ASSET: 'Aset',
  LIABILITY: 'Kewajiban',
  EQUITY: 'Ekuitas',
  REVENUE: 'Pendapatan',
  EXPENSE: 'Beban',
};

const PURE_ENUM_CODE_REGEX = /^[A-Z0-9]+(?:_[A-Z0-9]+)+$/;

/**
 * Mengubah kode enum/status mentah (mis. `RATING_TERBAIK`, `PENDING_PAYMENT`, `THIRD_PARTY_COURIER`)
 * menjadi teks tampilan yang rapi tanpa karakter underscore (`_`).
 */
export function formatEnumLabel(value: string | null | undefined): string {
  if (!value) return '—';
  const trimmed = value.trim();
  if (!trimmed) return '—';
  const mapped = COMMON_ENUM_LABELS[trimmed.toUpperCase()];
  if (mapped) return mapped;
  if (!trimmed.includes('_')) return trimmed;
  return trimmed
    .split('_')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

/**
 * Digunakan oleh komponen tampilan (seperti `<Badge>`) untuk membersihkan otomatis
 * teks kode `UPPER_SNAKE_CASE` yang lolos tanpa formatter eksplisit.
 */
export function formatEnumStringIfCode(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return text;
  if (PURE_ENUM_CODE_REGEX.test(trimmed)) {
    return formatEnumLabel(trimmed);
  }
  return text;
}
