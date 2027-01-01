export interface PortalPhoneLinkViewState {
  savedPhone: string | null;
  isVerified: boolean;
  showVerifiedSummary: boolean;
  showVerificationForm: boolean;
  showUnverifiedSavedBanner: boolean;
}

/**
 * Menentukan visibilitas UI panel penautan nomor HP pada Portal Anabul.
 * Jika nomor sudah terverifikasi OTP (`phoneVerifiedAt != null`), seluruh input
 * nomor & OTP disembunyikan kecuali pengguna secara eksplisit memilih "Ganti Nomor HP".
 */
export function resolvePortalPhoneLinkViewState(params: {
  savedPhone?: string | null;
  phoneVerifiedAt?: string | null;
  isEditingPhone: boolean;
  currentPhoneInput?: string;
}): PortalPhoneLinkViewState {
  const savedPhone = params.savedPhone?.trim() || null;
  const isVerified = Boolean(savedPhone && params.phoneVerifiedAt);
  const showVerifiedSummary = isVerified && !params.isEditingPhone;
  const showVerificationForm = !isVerified || params.isEditingPhone;
  const showUnverifiedSavedBanner =
    Boolean(savedPhone) && !isVerified && !(params.currentPhoneInput?.trim());

  return {
    savedPhone,
    isVerified,
    showVerifiedSummary,
    showVerificationForm,
    showUnverifiedSavedBanner,
  };
}

export function normalizePortalPhoneDigits(raw?: string | null): string | null {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed) return null;
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('620') && digits.length >= 10) return `62${digits.slice(3)}`;
  if (digits.startsWith('0') && digits.length >= 8) return `62${digits.slice(1)}`;
  if (digits.startsWith('8') && digits.length >= 9 && digits.length <= 13) return `62${digits}`;
  return digits;
}

export function isSamePortalPhone(a?: string | null, b?: string | null): boolean {
  const normA = normalizePortalPhoneDigits(a);
  const normB = normalizePortalPhoneDigits(b);
  return normA !== null && normA === normB;
}

export function formatPortalVerifiedAt(iso?: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
