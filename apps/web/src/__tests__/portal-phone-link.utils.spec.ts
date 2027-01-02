import { describe, expect, it } from 'vitest';
import {
  formatPortalVerifiedAt,
  isSamePortalPhone,
  normalizePortalPhoneDigits,
  resolvePortalPhoneLinkViewState,
} from '@/lib/portal-phone-link.utils';

describe('portal-phone-link.utils', () => {
  it('hides verification form and shows verified summary when phone is OTP-verified and not editing', () => {
    const state = resolvePortalPhoneLinkViewState({
      savedPhone: '087770121814',
      phoneVerifiedAt: '2026-12-31T08:00:00.000Z',
      isEditingPhone: false,
    });

    expect(state.isVerified).toBe(true);
    expect(state.showVerifiedSummary).toBe(true);
    expect(state.showVerificationForm).toBe(false);
    expect(state.showUnverifiedSavedBanner).toBe(false);
  });

  it('reveals verification form only when user explicitly clicks change phone while verified', () => {
    const state = resolvePortalPhoneLinkViewState({
      savedPhone: '087770121814',
      phoneVerifiedAt: '2026-12-31T08:00:00.000Z',
      isEditingPhone: true,
    });

    expect(state.isVerified).toBe(true);
    expect(state.showVerifiedSummary).toBe(false);
    expect(state.showVerificationForm).toBe(true);
    expect(state.showUnverifiedSavedBanner).toBe(false);
  });

  it('shows unverified saved phone banner and verification form when phone_verified_at is null', () => {
    const state = resolvePortalPhoneLinkViewState({
      savedPhone: '087770121814',
      phoneVerifiedAt: null,
      isEditingPhone: false,
      currentPhoneInput: '',
    });

    expect(state.isVerified).toBe(false);
    expect(state.showVerifiedSummary).toBe(false);
    expect(state.showVerificationForm).toBe(true);
    expect(state.showUnverifiedSavedBanner).toBe(true);
  });

  it('matches normalized Indonesian phone formats identically', () => {
    expect(normalizePortalPhoneDigits('0877-7012-1814')).toBe('6287770121814');
    expect(isSamePortalPhone('087770121814', '+62 877-7012-1814')).toBe(true);
    expect(isSamePortalPhone('087770121814', '081299998888')).toBe(false);
    expect(formatPortalVerifiedAt('2026-12-31T08:00:00.000Z')).toMatch(/\b(AM|PM)\b/);
    expect(formatPortalVerifiedAt('invalid-date')).toBeNull();
  });
});
