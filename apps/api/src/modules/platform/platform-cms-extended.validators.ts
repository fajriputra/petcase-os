import { HttpStatus } from '@nestjs/common';
import { DomainException } from '../../common/exceptions/domain.exception';
import { assertSafeWebhookUrl } from '../integrations/ssrf-guard.util';
import { sanitizeCmsRichTextBlock, type CmsRichTextMode } from './platform-cms-richtext.util';
import {
  ALLOWED_ANNOUNCEMENT_TONES,
  ALLOWED_CMS_ICON_KEYS,
  CANONICAL_PLAN_CODES,
} from './platform-cms.constants';
import type {
  CanonicalPlanCode,
  CmsRichTextBlock,
  PlatformAnnouncementBannerConfig,
  PlatformAnnouncementTone,
  PlatformFeatureCardItem,
  PlatformHomeLandingConfig,
  PlatformHomeModuleTabItem,
  PlatformLegalDocumentEntry,
  PlatformLegalDocumentsConfig,
  PlatformMobileAboutPillar,
  PlatformPawrentAppConfig,
  PlatformPlanPresentationItem,
  PlatformPlanPresentationsConfig,
  PlatformStepCardItem,
} from './platform-cms.types';

const SAFE_RELATIVE_PATH_RE = /^\/(?![/\\])[^\s\\]*$/;
const CANONICAL_PLAN_CODE_SET = new Set<string>(CANONICAL_PLAN_CODES);

function fail422(message: string): never {
  throw new DomainException({
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    code: 'VALIDATION_ERROR',
    message,
  });
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function requireString(
  obj: Record<string, unknown>,
  field: string,
  label: string,
  minLen: number,
  maxLen: number,
): string {
  const val = obj[field];
  if (typeof val !== 'string') {
    fail422(`Kolom ${label} (${field}) wajib berupa teks.`);
  }
  const trimmed = val.trim();
  if (trimmed.length < minLen || trimmed.length > maxLen) {
    fail422(`Kolom ${label} harus berisi ${minLen}–${maxLen} karakter.`);
  }
  return trimmed;
}

function optionalString(
  obj: Record<string, unknown>,
  field: string,
  label: string,
  maxLen: number,
): string {
  const val = obj[field];
  if (val === undefined || val === null) return '';
  if (typeof val !== 'string') {
    fail422(`Kolom ${label} (${field}) wajib berupa teks.`);
  }
  const trimmed = val.trim();
  if (trimmed.length > maxLen) {
    fail422(`Kolom ${label} maksimal ${maxLen} karakter.`);
  }
  return trimmed;
}

function requireBoolean(obj: Record<string, unknown>, field: string, label: string): boolean {
  const val = obj[field];
  if (typeof val !== 'boolean') {
    fail422(`Kolom ${label} (${field}) wajib berupa boolean (true/false).`);
  }
  return val;
}

function requireIconKey(obj: Record<string, unknown>, label: string): string {
  const val = obj.icon_key;
  if (typeof val !== 'string' || !ALLOWED_CMS_ICON_KEYS.has(val.trim())) {
    fail422(`Ikon (icon_key) pada ${label} tidak terdaftar dalam registri ikon CMS.`);
  }
  return val.trim();
}

function validateStringList(
  raw: unknown,
  label: string,
  minItems: number,
  maxItems: number,
  minLen: number,
  maxLen: number,
): string[] {
  if (!Array.isArray(raw)) {
    fail422(`${label} wajib berupa array teks.`);
  }
  if (raw.length < minItems || raw.length > maxItems) {
    fail422(`${label} harus berisi ${minItems}–${maxItems} item.`);
  }
  return raw.map((item, idx) => {
    if (typeof item !== 'string') {
      fail422(`Item ke-${idx + 1} pada ${label} wajib berupa teks.`);
    }
    const trimmed = item.trim();
    if (trimmed.length < minLen || trimmed.length > maxLen) {
      fail422(`Item ke-${idx + 1} pada ${label} harus berisi ${minLen}–${maxLen} karakter.`);
    }
    return trimmed;
  });
}

export function validateSafeUrlOrRelative(raw: string, fieldLabel: string, maxLen: number): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    fail422(`${fieldLabel} tidak boleh kosong.`);
  }
  if (trimmed.length > maxLen) {
    fail422(`${fieldLabel} maksimal ${maxLen} karakter.`);
  }
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    trimmed.includes('\\') ||
    /\s/.test(trimmed)
  ) {
    fail422(`${fieldLabel} menggunakan skema atau karakter tautan yang tidak diizinkan.`);
  }
  if (SAFE_RELATIVE_PATH_RE.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith('/')) {
    fail422(`${fieldLabel} harus berupa path relatif (/...) yang valid.`);
  }
  try {
    assertSafeWebhookUrl(trimmed);
  } catch {
    fail422(`${fieldLabel} hanya menerima path relatif (/...) atau URL publik https:// yang aman.`);
  }
  return trimmed;
}

export function resolveTextWithRich(params: {
  obj: Record<string, unknown>;
  plainField: string;
  richField: string;
  label: string;
  mode: CmsRichTextMode;
  minLen: number;
  maxLen: number;
}): { plain: string; rich?: CmsRichTextBlock } {
  const richRes = sanitizeCmsRichTextBlock(params.obj[params.richField], params.label, params.mode, {
    required: false,
    maxPlainChars: params.maxLen,
  });

  if (richRes && richRes.plainText.length > 0) {
    if (richRes.plainText.length < params.minLen) {
      fail422(`Kolom ${params.label} harus berisi ${params.minLen}–${params.maxLen} karakter.`);
    }
    return {
      plain: richRes.plainText,
      rich: { html: richRes.html, json: richRes.json },
    };
  }

  const plain = requireString(
    params.obj,
    params.plainField,
    params.label,
    params.minLen,
    params.maxLen,
  );
  return { plain };
}

function validateFeatureCards(
  raw: unknown,
  label: string,
  minItems: number,
  maxItems: number,
  idPrefix: string,
): PlatformFeatureCardItem[] {
  if (!Array.isArray(raw)) {
    fail422(`${label} wajib berupa array.`);
  }
  if (raw.length < minItems || raw.length > maxItems) {
    fail422(`${label} harus berisi ${minItems}–${maxItems} kartu.`);
  }
  return raw.map((item, idx) => {
    if (!isPlainObject(item)) {
      fail422(`Kartu ke-${idx + 1} pada ${label} tidak valid.`);
    }
    const rawId =
      typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `${idPrefix}-${idx + 1}`;
    if (rawId.length > 80) {
      fail422(`ID kartu ke-${idx + 1} pada ${label} maksimal 80 karakter.`);
    }
    return {
      id: rawId,
      badge: requireString(item, 'badge', `Badge kartu ke-${idx + 1} (${label})`, 1, 60),
      title: requireString(item, 'title', `Judul kartu ke-${idx + 1} (${label})`, 2, 140),
      description: requireString(
        item,
        'description',
        `Deskripsi kartu ke-${idx + 1} (${label})`,
        5,
        500,
      ),
      icon_key: requireIconKey(item, `kartu ke-${idx + 1} (${label})`),
    };
  });
}

function validateStepCards(
  raw: unknown,
  label: string,
  minItems: number,
  maxItems: number,
): PlatformStepCardItem[] {
  if (!Array.isArray(raw)) {
    fail422(`${label} wajib berupa array.`);
  }
  if (raw.length < minItems || raw.length > maxItems) {
    fail422(`${label} harus berisi ${minItems}–${maxItems} langkah.`);
  }
  return raw.map((item, idx) => {
    if (!isPlainObject(item)) {
      fail422(`Langkah ke-${idx + 1} pada ${label} tidak valid.`);
    }
    return {
      step: requireString(item, 'step', `Nomor langkah ke-${idx + 1} (${label})`, 1, 20),
      title: requireString(item, 'title', `Judul langkah ke-${idx + 1} (${label})`, 2, 140),
      description: requireString(
        item,
        'description',
        `Deskripsi langkah ke-${idx + 1} (${label})`,
        5,
        500,
      ),
      icon_key: requireIconKey(item, `langkah ke-${idx + 1} (${label})`),
    };
  });
}

export function validateAnnouncementBanner(value: unknown): PlatformAnnouncementBannerConfig {
  if (!isPlainObject(value)) {
    fail422('Pengaturan announcement_banner wajib berupa objek JSON.');
  }
  const msg = resolveTextWithRich({
    obj: value,
    plainField: 'message',
    richField: 'message_rich',
    label: 'Pesan Banner Pengumuman',
    mode: 'inline',
    minLen: 3,
    maxLen: 500,
  });
  const rawCtaHref = optionalString(value, 'cta_href', 'Tautan CTA Banner', 300);
  const ctaHref = rawCtaHref ? validateSafeUrlOrRelative(rawCtaHref, 'Tautan CTA Banner', 300) : '';
  const rawTone = typeof value.tone === 'string' ? value.tone.trim() : '';
  if (!ALLOWED_ANNOUNCEMENT_TONES.has(rawTone as PlatformAnnouncementTone)) {
    fail422("Kolom tone pada announcement_banner harus salah satu dari: 'forest', 'warn', 'info'.");
  }

  return {
    is_active: requireBoolean(value, 'is_active', 'Status Aktif Banner'),
    badge: requireString(value, 'badge', 'Label Badge Banner', 1, 60),
    title: requireString(value, 'title', 'Judul Banner Pengumuman', 2, 160),
    message: msg.plain,
    ...(msg.rich ? { message_rich: msg.rich } : {}),
    cta_label: optionalString(value, 'cta_label', 'Label CTA Banner', 80),
    cta_href: ctaHref,
    tone: rawTone as PlatformAnnouncementTone,
    show_on_web: requireBoolean(value, 'show_on_web', 'Tampilkan di Web'),
    show_on_mobile: requireBoolean(value, 'show_on_mobile', 'Tampilkan di Mobile'),
  };
}

function validateLegalDocumentEntry(raw: unknown, docLabel: string): PlatformLegalDocumentEntry {
  if (!isPlainObject(raw)) {
    fail422(`Dokumen ${docLabel} wajib berupa objek JSON.`);
  }
  const contentRich = sanitizeCmsRichTextBlock(raw.content_rich, `Isi ${docLabel}`, 'full', {
    required: true,
    maxPlainChars: 100_000,
  })!;
  return {
    eyebrow: requireString(raw, 'eyebrow', `Eyebrow ${docLabel}`, 2, 140),
    title: requireString(raw, 'title', `Judul ${docLabel}`, 3, 200),
    updated_label: requireString(raw, 'updated_label', `Label Pembaruan ${docLabel}`, 2, 120),
    content_rich: {
      html: contentRich.html,
      json: contentRich.json,
    },
  };
}

export function validateLegalDocuments(value: unknown): PlatformLegalDocumentsConfig {
  if (!isPlainObject(value)) {
    fail422('Pengaturan legal_documents wajib berupa objek JSON.');
  }
  return {
    privacy: validateLegalDocumentEntry(value.privacy, 'Kebijakan Privasi'),
    terms: validateLegalDocumentEntry(value.terms, 'Syarat & Ketentuan'),
  };
}

export function validatePlanPresentations(value: unknown): PlatformPlanPresentationsConfig {
  if (!isPlainObject(value) || !Array.isArray(value.items)) {
    fail422('Pengaturan plan_presentations wajib memiliki array items.');
  }

  const byCode = new Map<CanonicalPlanCode, PlatformPlanPresentationItem>();
  for (let i = 0; i < value.items.length; i += 1) {
    const raw = value.items[i];
    if (!isPlainObject(raw)) {
      fail422(`Item presentasi paket ke-${i + 1} tidak valid.`);
    }
    const rawCode = typeof raw.code === 'string' ? raw.code.trim().toUpperCase() : '';
    if (!CANONICAL_PLAN_CODE_SET.has(rawCode)) {
      fail422(`Kode paket '${rawCode}' tidak valid. Gunakan salah satu dari 3 paket kanonis.`);
    }
    const code = rawCode as CanonicalPlanCode;
    if (byCode.has(code)) {
      fail422(`Kode paket '${code}' duplikat dalam plan_presentations.`);
    }
    if (typeof raw.hardware_tier_label !== 'string') {
      fail422(`Kolom Label Perangkat (${code}) wajib berupa teks.`);
    }
    const hardwareTierLabel = raw.hardware_tier_label.trim();
    if (hardwareTierLabel.length > 80) {
      fail422(`Kolom Label Perangkat (${code}) maksimal 80 karakter.`);
    }
    byCode.set(code, {
      code,
      popular: requireBoolean(raw, 'popular', `Status Populer (${code})`),
      features: validateStringList(raw.features, `Daftar Fitur (${code})`, 1, 10, 1, 240),
      hardware_tier_label: hardwareTierLabel,
    });
  }

  for (const requiredCode of CANONICAL_PLAN_CODES) {
    if (!byCode.has(requiredCode)) {
      fail422(`Paket kanonis '${requiredCode}' wajib ada di dalam plan_presentations.`);
    }
  }

  return {
    items: CANONICAL_PLAN_CODES.map((code) => byCode.get(code)!),
  };
}

export function validatePawrentAppContent(value: unknown): PlatformPawrentAppConfig {
  if (!isPlainObject(value)) {
    fail422('Pengaturan pawrent_app_content wajib berupa objek JSON.');
  }

  const homeDesc = resolveTextWithRich({
    obj: value,
    plainField: 'home_description',
    richField: 'home_description_rich',
    label: 'Deskripsi Pawrents Beranda',
    mode: 'inline',
    minLen: 10,
    maxLen: 800,
  });

  const deletionInfo = resolveTextWithRich({
    obj: value,
    plainField: 'account_deletion_info',
    richField: 'account_deletion_info_rich',
    label: 'Informasi Penghapusan Akun',
    mode: 'mini',
    minLen: 10,
    maxLen: 1500,
  });

  if (!Array.isArray(value.mobile_about_pillars)) {
    fail422('Kolom mobile_about_pillars wajib berupa array.');
  }
  if (value.mobile_about_pillars.length > 6) {
    fail422('Maksimal 6 pilar pada mobile_about_pillars.');
  }
  const pillars: PlatformMobileAboutPillar[] = value.mobile_about_pillars.map((item, idx) => {
    if (!isPlainObject(item)) {
      fail422(`Pilar Mobile Tentang ke-${idx + 1} tidak valid.`);
    }
    const rawId =
      typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `pillar-${idx + 1}`;
    if (rawId.length > 80) {
      fail422(`ID pilar ke-${idx + 1} maksimal 80 karakter.`);
    }
    const desc = resolveTextWithRich({
      obj: item,
      plainField: 'description',
      richField: 'description_rich',
      label: `Deskripsi Pilar ke-${idx + 1}`,
      mode: 'mini',
      minLen: 5,
      maxLen: 1000,
    });
    return {
      id: rawId,
      title: requireString(item, 'title', `Judul Pilar ke-${idx + 1}`, 2, 140),
      description: desc.plain,
      ...(desc.rich ? { description_rich: desc.rich } : {}),
      icon_key: requireIconKey(item, `Pilar Mobile ke-${idx + 1}`),
    };
  });

  return {
    home_badge: requireString(value, 'home_badge', 'Badge Pawrents Beranda', 2, 120),
    home_headline: requireString(value, 'home_headline', 'Judul Pawrents Beranda', 5, 220),
    home_description: homeDesc.plain,
    ...(homeDesc.rich ? { home_description_rich: homeDesc.rich } : {}),
    home_benefits: validateStringList(value.home_benefits, 'Manfaat Pawrents Beranda', 1, 12, 2, 300),
    home_portal_eyebrow: requireString(value, 'home_portal_eyebrow', 'Eyebrow Portal Beranda', 2, 100),
    home_portal_title: requireString(value, 'home_portal_title', 'Judul Portal Beranda', 3, 160),
    home_portal_description: requireString(
      value,
      'home_portal_description',
      'Deskripsi Portal Beranda',
      10,
      600,
    ),
    app_hero_badge: requireString(value, 'app_hero_badge', 'Badge Hero Halaman /app', 2, 120),
    app_hero_headline: requireString(value, 'app_hero_headline', 'Judul Hero Halaman /app', 5, 220),
    app_hero_description: requireString(
      value,
      'app_hero_description',
      'Deskripsi Hero Halaman /app',
      10,
      600,
    ),
    app_features_title: requireString(value, 'app_features_title', 'Judul Fitur /app', 3, 160),
    app_features: validateFeatureCards(value.app_features, 'Fitur Aplikasi Pawrents', 1, 16, 'app-feat'),
    app_steps_title: requireString(value, 'app_steps_title', 'Judul Langkah /app', 3, 160),
    app_steps: validateStepCards(value.app_steps, 'Langkah Aplikasi Pawrents', 1, 6),
    mobile_about_pillars: pillars,
    mobile_home_community_badge: requireString(
      value,
      'mobile_home_community_badge',
      'Badge Banner Komunitas Mobile',
      2,
      80,
    ),
    mobile_home_community_title: requireString(
      value,
      'mobile_home_community_title',
      'Judul Banner Komunitas Mobile',
      3,
      160,
    ),
    mobile_home_community_subtitle: requireString(
      value,
      'mobile_home_community_subtitle',
      'Subjudul Banner Komunitas Mobile',
      5,
      300,
    ),
    account_deletion_title: requireString(
      value,
      'account_deletion_title',
      'Judul Info Hapus Akun',
      3,
      160,
    ),
    account_deletion_info: deletionInfo.plain,
    ...(deletionInfo.rich ? { account_deletion_info_rich: deletionInfo.rich } : {}),
  };
}

export function validateHomeLandingSections(value: unknown): PlatformHomeLandingConfig {
  if (!isPlainObject(value)) {
    fail422('Pengaturan home_landing_sections wajib berupa objek JSON.');
  }
  if (!Array.isArray(value.modules) || value.modules.length < 1 || value.modules.length > 10) {
    fail422('Daftar modul showcase (modules) harus berisi 1–10 tab.');
  }

  const modules: PlatformHomeModuleTabItem[] = value.modules.map((item, idx) => {
    if (!isPlainObject(item)) {
      fail422(`Tab modul ke-${idx + 1} tidak valid.`);
    }
    const rawId =
      typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `module-${idx + 1}`;
    if (rawId.length > 80) {
      fail422(`ID tab modul ke-${idx + 1} maksimal 80 karakter.`);
    }
    const summary = resolveTextWithRich({
      obj: item,
      plainField: 'summary',
      richField: 'summary_rich',
      label: `Ringkasan Modul ke-${idx + 1}`,
      mode: 'inline',
      minLen: 5,
      maxLen: 800,
    });

    if (
      !Array.isArray(item.preview_metrics) ||
      item.preview_metrics.length < 1 ||
      item.preview_metrics.length > 6
    ) {
      fail422(`Metrik pratinjau modul ke-${idx + 1} harus berisi 1–6 item.`);
    }
    const previewMetrics = item.preview_metrics.map((m, mIdx) => {
      if (!isPlainObject(m)) {
        fail422(`Metrik ke-${mIdx + 1} pada modul ke-${idx + 1} tidak valid.`);
      }
      return {
        label: requireString(m, 'label', `Label metrik ke-${mIdx + 1}`, 1, 80),
        value: requireString(m, 'value', `Nilai metrik ke-${mIdx + 1}`, 1, 80),
      };
    });

    if (
      !Array.isArray(item.preview_rows) ||
      item.preview_rows.length < 1 ||
      item.preview_rows.length > 8
    ) {
      fail422(`Baris pratinjau modul ke-${idx + 1} harus berisi 1–8 item.`);
    }
    const previewRows = item.preview_rows.map((r, rIdx) => {
      if (!isPlainObject(r)) {
        fail422(`Baris pratinjau ke-${rIdx + 1} pada modul ke-${idx + 1} tidak valid.`);
      }
      return {
        title: requireString(r, 'title', `Judul baris ke-${rIdx + 1}`, 1, 120),
        detail: requireString(r, 'detail', `Detail baris ke-${rIdx + 1}`, 1, 200),
        status: requireString(r, 'status', `Status baris ke-${rIdx + 1}`, 1, 60),
      };
    });

    return {
      id: rawId,
      label: requireString(item, 'label', `Label tab modul ke-${idx + 1}`, 2, 80),
      icon_key: requireIconKey(item, `tab modul ke-${idx + 1}`),
      headline: requireString(item, 'headline', `Judul modul ke-${idx + 1}`, 5, 220),
      summary: summary.plain,
      ...(summary.rich ? { summary_rich: summary.rich } : {}),
      bullets: validateStringList(item.bullets, `Poin Modul ke-${idx + 1}`, 1, 10, 2, 300),
      preview_title: requireString(item, 'preview_title', `Judul pratinjau modul ke-${idx + 1}`, 2, 140),
      preview_badge: requireString(item, 'preview_badge', `Badge pratinjau modul ke-${idx + 1}`, 1, 60),
      preview_metrics: previewMetrics,
      preview_rows: previewRows,
    };
  });

  return {
    modules_eyebrow: requireString(value, 'modules_eyebrow', 'Eyebrow Modul', 2, 120),
    modules_headline: requireString(value, 'modules_headline', 'Judul Modul', 5, 220),
    modules_subheadline: requireString(value, 'modules_subheadline', 'Subjudul Modul', 5, 400),
    modules,
    advantages_eyebrow: requireString(value, 'advantages_eyebrow', 'Eyebrow Keunggulan', 2, 120),
    advantages_headline: requireString(value, 'advantages_headline', 'Judul Keunggulan', 5, 220),
    advantages: validateFeatureCards(value.advantages, 'Kartu Keunggulan', 1, 18, 'adv'),
    trust_eyebrow: requireString(value, 'trust_eyebrow', 'Eyebrow Kepercayaan', 2, 120),
    trust_headline: requireString(value, 'trust_headline', 'Judul Kepercayaan', 5, 220),
    trust_cards: validateFeatureCards(value.trust_cards, 'Kartu Kepercayaan', 1, 8, 'trust'),
    onboarding_eyebrow: requireString(value, 'onboarding_eyebrow', 'Eyebrow Onboarding', 2, 120),
    onboarding_headline: requireString(value, 'onboarding_headline', 'Judul Onboarding', 5, 220),
    onboarding_steps: validateStepCards(value.onboarding_steps, 'Langkah Onboarding', 1, 6),
    bottom_cta_eyebrow: requireString(value, 'bottom_cta_eyebrow', 'Eyebrow CTA Bawah', 2, 120),
    bottom_cta_headline: requireString(value, 'bottom_cta_headline', 'Judul CTA Bawah', 5, 220),
    bottom_cta_description: requireString(
      value,
      'bottom_cta_description',
      'Deskripsi CTA Bawah',
      5,
      500,
    ),
  };
}
