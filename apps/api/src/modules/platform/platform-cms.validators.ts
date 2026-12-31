import { HttpStatus } from '@nestjs/common';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  resolveTextWithRich,
  validateAnnouncementBanner,
  validateHomeLandingSections,
  validateLegalDocuments,
  validatePawrentAppContent,
  validatePlanPresentations,
  validateSafeUrlOrRelative,
} from './platform-cms-extended.validators';
import { ENTERPRISE_PLAN_CODE } from './platform-cms.constants';
import type { UpdatePlatformPlanDto } from './platform-cms.dto';
import type {
  CmsArticleFaq,
  CmsArticleSection,
  PlatformAboutConfig,
  PlatformGlobalAuditView,
  PlatformHelpGuideEntry,
  PlatformHelpGuidesConfig,
  PlatformHomeFaqItem,
  PlatformHomeHeroConfig,
  PlatformSiteProfileConfig,
} from './platform-cms.types';

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^\+?[0-9\s\-()]{8,25}$/;
const ISO_DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const FORMULA_PREFIX_RE = /^[\t\r\n]|^\s*[=+\-@]/;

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

export function validateSafeDiscoverHref(href: string): string {
  return validateSafeUrlOrRelative(href, 'Tautan CTA Direktori', 200);
}

export function validateSafeCoverImageUrl(url: string | null | undefined): string | null {
  if (url === null || url === undefined) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  return validateSafeUrlOrRelative(trimmed, 'URL Gambar Sampul', 500);
}

export function validateArticleKeywords(keywords: unknown): string[] {
  if (!Array.isArray(keywords)) {
    fail422('Daftar kata kunci artikel harus berupa array.');
  }
  if (keywords.length > 20) {
    fail422('Maksimal 20 kata kunci per artikel.');
  }
  const cleaned: string[] = [];
  for (const item of keywords) {
    if (typeof item !== 'string' || !item.trim()) {
      fail422('Setiap kata kunci artikel harus berupa teks yang tidak kosong.');
    }
    const text = item.trim();
    if (text.length > 80) {
      fail422('Panjang setiap kata kunci maksimal 80 karakter.');
    }
    cleaned.push(text);
  }
  return cleaned;
}

export function validateArticleSections(sections: unknown): CmsArticleSection[] {
  if (!Array.isArray(sections)) {
    fail422('Bagian artikel harus berupa array.');
  }
  if (sections.length > 30) {
    fail422('Maksimal 30 bagian per artikel.');
  }
  return sections.map((raw, idx) => {
    if (!isPlainObject(raw)) {
      fail422(`Bagian artikel ke-${idx + 1} tidak valid.`);
    }
    const heading = typeof raw.heading === 'string' ? raw.heading.trim() : '';
    if (!heading || heading.length > 200) {
      fail422(`Judul bagian artikel ke-${idx + 1} wajib diisi (maksimal 200 karakter).`);
    }
    if (!Array.isArray(raw.paragraphs)) {
      fail422(`Paragraf pada bagian "${heading}" harus berupa daftar teks.`);
    }
    const paragraphs: string[] = [];
    for (const p of raw.paragraphs) {
      if (typeof p !== 'string') {
        fail422(`Semua paragraf pada bagian "${heading}" harus berupa teks.`);
      }
      const trimmed = p.trim();
      if (trimmed.length > 4000) {
        fail422(`Paragraf pada bagian "${heading}" melebihi 4000 karakter.`);
      }
      if (trimmed) paragraphs.push(trimmed);
    }

    const rawList = raw.checklist !== undefined ? raw.checklist : raw.bullets;
    let checklist: string[] | undefined;
    if (rawList !== undefined) {
      if (!Array.isArray(rawList)) {
        fail422(`Daftar poin pada bagian "${heading}" harus berupa array.`);
      }
      if (rawList.length > 30) {
        fail422(`Maksimal 30 poin checklist pada bagian "${heading}".`);
      }
      const normalizedItems: string[] = [];
      for (const item of rawList) {
        if (typeof item !== 'string') {
          fail422(`Setiap poin pada bagian "${heading}" harus berupa teks.`);
        }
        const trimmed = item.trim();
        if (trimmed.length > 500) {
          fail422(`Panjang poin pada bagian "${heading}" maksimal 500 karakter.`);
        }
        if (trimmed) normalizedItems.push(trimmed);
      }
      if (normalizedItems.length > 0) {
        checklist = normalizedItems;
      }
    }

    if (paragraphs.length === 0 && (!checklist || checklist.length === 0)) {
      fail422(`Bagian "${heading}" wajib memiliki minimal 1 paragraf atau 1 poin checklist.`);
    }

    return {
      heading,
      paragraphs,
      ...(checklist ? { checklist } : {}),
    };
  });
}

export function validateArticleFaqs(faqs: unknown): CmsArticleFaq[] {
  if (!Array.isArray(faqs)) {
    fail422('Daftar FAQ artikel harus berupa array.');
  }
  if (faqs.length > 20) {
    fail422('Maksimal 20 item FAQ per artikel.');
  }
  return faqs.map((raw, idx) => {
    if (!isPlainObject(raw)) {
      fail422(`Item FAQ artikel ke-${idx + 1} tidak valid.`);
    }
    const question = typeof raw.question === 'string' ? raw.question.trim() : '';
    const answer = typeof raw.answer === 'string' ? raw.answer.trim() : '';
    if (!question || question.length > 300) {
      fail422(`Pertanyaan FAQ ke-${idx + 1} wajib diisi (maksimal 300 karakter).`);
    }
    if (!answer || answer.length > 2000) {
      fail422(`Jawaban FAQ ke-${idx + 1} wajib diisi (maksimal 2000 karakter).`);
    }
    return { question, answer };
  });
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

export function normalizeFeaturedUntil(
  raw: string | null | undefined,
  isFeatured: boolean,
): string | null {
  if (!isFeatured) {
    return null;
  }
  if (raw === null || raw === undefined) {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  let normalizedIso: string;
  const dateOnlyMatch = ISO_DATE_ONLY_RE.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    if (!isValidCalendarDate(year, month, day)) {
      fail422('Tanggal masa berlaku Mitra Unggulan tidak valid pada kalender.');
    }
    normalizedIso = `${trimmed}T23:59:59+07:00`;
  } else {
    const parsedMs = Date.parse(trimmed);
    if (Number.isNaN(parsedMs)) {
      fail422('Format tanggal masa berlaku Mitra Unggulan harus ISO-8601 yang valid.');
    }
    const wibDate = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(parsedMs));
    normalizedIso = `${wibDate}T23:59:59+07:00`;
  }

  if (Date.parse(normalizedIso) < Date.now()) {
    fail422(
      'Tanggal berlaku Mitra Unggulan tidak boleh di masa lalu. Pilih hari ini atau tanggal mendatang.',
    );
  }

  return normalizedIso;
}

function requireStringField(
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

export function validateSiteSettingPayload(
  key: string,
  value: unknown,
  validCoolpayCodes: ReadonlySet<string>,
): Record<string, unknown> | unknown[] {
  switch (key) {
    case 'site_profile': {
      if (!isPlainObject(value)) {
        fail422('Pengaturan site_profile wajib berupa objek JSON.');
      }
      const supportEmail = requireStringField(value, 'support_email', 'Email Dukungan', 5, 160);
      if (!SIMPLE_EMAIL_RE.test(supportEmail)) {
        fail422('Format Email Dukungan tidak valid.');
      }
      const rawSupportWhatsapp = value['support_whatsapp'];
      if (rawSupportWhatsapp !== undefined && typeof rawSupportWhatsapp !== 'string') {
        fail422('Kolom Nomor WhatsApp Dukungan (support_whatsapp) wajib berupa teks.');
      }
      const supportWhatsapp = typeof rawSupportWhatsapp === 'string' ? rawSupportWhatsapp.trim() : '';
      if (supportWhatsapp !== '' && !PHONE_RE.test(supportWhatsapp)) {
        fail422('Format Nomor WhatsApp Dukungan tidak valid (contoh: +62 812-3456-7890).');
      }
      const sanitized: PlatformSiteProfileConfig = {
        brand_name: requireStringField(value, 'brand_name', 'Nama Brand', 2, 100),
        tagline: requireStringField(value, 'tagline', 'Tagline Situs', 2, 220),
        description: requireStringField(value, 'description', 'Deskripsi Situs', 5, 600),
        support_email: supportEmail,
        support_whatsapp: supportWhatsapp,
        support_hours: requireStringField(value, 'support_hours', 'Jam Layanan', 2, 120),
        whatsapp_sla_label: requireStringField(
          value,
          'whatsapp_sla_label',
          'Label Estimasi Balas WhatsApp',
          2,
          160,
        ),
        footer_summary: requireStringField(value, 'footer_summary', 'Ringkasan Footer', 5, 600),
        country_served: requireStringField(value, 'country_served', 'Negara Layanan', 2, 80),
      };
      return sanitized as unknown as Record<string, unknown>;
    }

    case 'about_content': {
      if (!isPlainObject(value)) {
        fail422('Pengaturan about_content wajib berupa objek JSON.');
      }
      const lead = resolveTextWithRich({
        obj: value,
        plainField: 'lead',
        richField: 'lead_rich',
        label: 'Paragraf Pembuka',
        mode: 'mini',
        minLen: 10,
        maxLen: 1200,
      });
      const b2bDesc = resolveTextWithRich({
        obj: value,
        plainField: 'b2b_description',
        richField: 'b2b_description_rich',
        label: 'Deskripsi B2B',
        mode: 'mini',
        minLen: 10,
        maxLen: 800,
      });
      const b2cDesc = resolveTextWithRich({
        obj: value,
        plainField: 'b2c_description',
        richField: 'b2c_description_rich',
        label: 'Deskripsi B2C',
        mode: 'mini',
        minLen: 10,
        maxLen: 800,
      });
      const sanitized: PlatformAboutConfig = {
        eyebrow: requireStringField(value, 'eyebrow', 'Label Atas (Eyebrow)', 2, 100),
        headline: requireStringField(value, 'headline', 'Judul Utama Tentang', 5, 220),
        lead: lead.plain,
        ...(lead.rich ? { lead_rich: lead.rich } : {}),
        b2b_title: requireStringField(value, 'b2b_title', 'Judul Kartu B2B', 2, 120),
        b2b_description: b2bDesc.plain,
        ...(b2bDesc.rich ? { b2b_description_rich: b2bDesc.rich } : {}),
        b2c_title: requireStringField(value, 'b2c_title', 'Judul Kartu B2C', 2, 120),
        b2c_description: b2cDesc.plain,
        ...(b2cDesc.rich ? { b2c_description_rich: b2cDesc.rich } : {}),
      };
      return sanitized as unknown as Record<string, unknown>;
    }

    case 'home_hero': {
      if (!isPlainObject(value)) {
        fail422('Pengaturan home_hero wajib berupa objek JSON.');
      }
      const sanitized: PlatformHomeHeroConfig = {
        eyebrow: requireStringField(value, 'eyebrow', 'Label Eyebrow Hero', 2, 140),
        headline: requireStringField(value, 'headline', 'Judul Utama Hero', 5, 220),
        subheadline: requireStringField(value, 'subheadline', 'Subjudul Hero', 10, 600),
        primary_cta_label: requireStringField(
          value,
          'primary_cta_label',
          'Label CTA Utama (Bisnis)',
          2,
          80,
        ),
        secondary_cta_label: requireStringField(
          value,
          'secondary_cta_label',
          'Label CTA Sekunder (Pemilik Hewan)',
          2,
          80,
        ),
        trust_note: requireStringField(value, 'trust_note', 'Catatan Kepercayaan Hero', 2, 160),
      };
      return sanitized as unknown as Record<string, unknown>;
    }

    case 'home_faqs': {
      if (!Array.isArray(value)) {
        fail422('Pengaturan home_faqs wajib berupa array JSON.');
      }
      if (value.length > 50) {
        fail422('Maksimal 50 pertanyaan FAQ beranda.');
      }
      const sanitized: PlatformHomeFaqItem[] = value.map((item, idx) => {
        if (!isPlainObject(item)) {
          fail422(`Item FAQ beranda ke-${idx + 1} tidak valid.`);
        }
        const rawId = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `faq-${idx + 1}`;
        if (rawId.length > 80) {
          fail422(`ID FAQ ke-${idx + 1} maksimal 80 karakter.`);
        }
        const answer = resolveTextWithRich({
          obj: item,
          plainField: 'answer',
          richField: 'answer_rich',
          label: `Jawaban FAQ ke-${idx + 1}`,
          mode: 'mini',
          minLen: 3,
          maxLen: 2000,
        });
        return {
          id: rawId,
          question: requireStringField(item, 'question', `Pertanyaan FAQ ke-${idx + 1}`, 3, 300),
          answer: answer.plain,
          ...(answer.rich ? { answer_rich: answer.rich } : {}),
        };
      });
      return sanitized;
    }

    case 'help_guides': {
      if (!isPlainObject(value)) {
        fail422('Pengaturan help_guides wajib berupa objek JSON.');
      }
      const headline = requireStringField(value, 'headline', 'Judul Pusat Bantuan', 3, 200);
      const parseGuideList = (list: unknown, groupLabel: string): PlatformHelpGuideEntry[] => {
        if (!Array.isArray(list)) {
          fail422(`${groupLabel} wajib berupa array.`);
        }
        if (list.length > 30) {
          fail422(`Maksimal 30 item pada ${groupLabel}.`);
        }
        return list.map((item, idx) => {
          if (!isPlainObject(item)) {
            fail422(`Item ke-${idx + 1} pada ${groupLabel} tidak valid.`);
          }
          const detail = resolveTextWithRich({
            obj: item,
            plainField: 'detail',
            richField: 'detail_rich',
            label: `Detail panduan ke-${idx + 1} (${groupLabel})`,
            mode: 'mini',
            minLen: 5,
            maxLen: 1000,
          });
          return {
            title: requireStringField(
              item,
              'title',
              `Judul panduan ke-${idx + 1} (${groupLabel})`,
              2,
              180,
            ),
            detail: detail.plain,
            ...(detail.rich ? { detail_rich: detail.rich } : {}),
          };
        });
      };

      const sanitized: PlatformHelpGuidesConfig = {
        headline,
        business_guides: parseGuideList(value.business_guides, 'Panduan Pemilik Bisnis'),
        pawrent_guides: parseGuideList(value.pawrent_guides, 'Panduan Pemilik Hewan'),
      };
      return sanitized as unknown as Record<string, unknown>;
    }

    case 'coolpay_payment_methods': {
      if (!isPlainObject(value) || !Array.isArray(value.enabled_codes)) {
        fail422('Pengaturan coolpay_payment_methods wajib memiliki array enabled_codes.');
      }
      const cleaned: string[] = [];
      const seen = new Set<string>();
      for (const raw of value.enabled_codes) {
        if (typeof raw !== 'string') {
          fail422('Setiap kode channel CoolPay harus berupa teks.');
        }
        const code = raw.trim().toUpperCase();
        if (!validCoolpayCodes.has(code)) {
          fail422(`Kode channel CoolPay '${code}' tidak dikenal pada katalog resmi.`);
        }
        if (!seen.has(code)) {
          seen.add(code);
          cleaned.push(code);
        }
      }
      if (cleaned.length === 0) {
        fail422('Minimal 1 channel pembayaran CoolPay harus diaktifkan.');
      }
      return { enabled_codes: cleaned };
    }

    case 'announcement_banner':
      return validateAnnouncementBanner(value) as unknown as Record<string, unknown>;

    case 'legal_documents':
      return validateLegalDocuments(value) as unknown as Record<string, unknown>;

    case 'plan_presentations':
      return validatePlanPresentations(value) as unknown as Record<string, unknown>;

    case 'pawrent_app_content':
      return validatePawrentAppContent(value) as unknown as Record<string, unknown>;

    case 'home_landing_sections':
      return validateHomeLandingSections(value) as unknown as Record<string, unknown>;

    default:
      fail422(`Kunci pengaturan '${key}' tidak didukung.`);
  }
}

export function validatePlanUpdateDto(planCode: string, dto: UpdatePlatformPlanDto): void {
  const normalizedCode = planCode.trim().toUpperCase();
  if (dto.price_amount !== undefined) {
    const num = Number(dto.price_amount);
    if (!Number.isFinite(num) || num <= 0 || num > 999_999_999) {
      fail422('Harga paket bulanan harus lebih dari Rp 0 dan maksimal Rp 999.999.999.');
    }
  }
  if (dto.max_branches === null && normalizedCode !== ENTERPRISE_PLAN_CODE) {
    fail422('Kuota cabang tanpa batas (unlimited) hanya tersedia untuk paket Rumah Sakit & Jaringan.');
  }
  if (dto.max_staff === null && normalizedCode !== ENTERPRISE_PLAN_CODE) {
    fail422('Kuota staf tanpa batas (unlimited) hanya tersedia untuk paket Rumah Sakit & Jaringan.');
  }
  if (
    dto.max_branches !== undefined &&
    dto.max_branches !== null &&
    (!Number.isInteger(dto.max_branches) || dto.max_branches < 1 || dto.max_branches > 500)
  ) {
    fail422('Batas maksimum cabang harus bilangan bulat antara 1 hingga 500.');
  }
  if (
    dto.max_staff !== undefined &&
    dto.max_staff !== null &&
    (!Number.isInteger(dto.max_staff) || dto.max_staff < 1 || dto.max_staff > 5000)
  ) {
    fail422('Batas maksimum staf harus bilangan bulat antara 1 hingga 5000.');
  }
}

export function validateAuditDateFilter(
  raw: string | undefined,
  fieldLabel: string,
  endOfDay: boolean,
): string | null {
  if (!raw?.trim()) return null;
  const trimmed = raw.trim();
  const dateOnlyMatch = ISO_DATE_ONLY_RE.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    if (!isValidCalendarDate(year, month, day)) {
      fail422(`Filter ${fieldLabel} tidak valid pada kalender.`);
    }
    return endOfDay ? `${trimmed}T23:59:59.999+07:00` : `${trimmed}T00:00:00.000+07:00`;
  }
  const parsedMs = Date.parse(trimmed);
  if (Number.isNaN(parsedMs)) {
    fail422(`Format tanggal filter ${fieldLabel} harus ISO-8601 yang valid.`);
  }
  return new Date(parsedMs).toISOString();
}

function escapeCsvCell(raw: unknown): string {
  const str = raw === null || raw === undefined ? '' : String(raw);
  const safe = FORMULA_PREFIX_RE.test(str) ? `'${str}` : str;
  const escaped = safe.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function buildAuditLogsCsv(rows: PlatformGlobalAuditView[]): string {
  const headers = [
    'created_at',
    'organization_name',
    'organization_slug',
    'organization_id',
    'branch_id',
    'actor_type',
    'actor_name',
    'actor_email',
    'action',
    'resource_type',
    'resource_id',
    'outcome',
    'ip_address',
    'correlation_id',
    'metadata_json',
  ];
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(
      [
        row.created_at,
        row.organization_name ?? 'Sistem Global (Platform Admin)',
        row.organization_slug ?? '',
        row.organization_id ?? '',
        row.branch_id ?? '',
        row.actor_type,
        row.actor_name ?? '',
        row.actor_email ?? '',
        row.action,
        row.resource_type,
        row.resource_id ?? '',
        row.outcome,
        row.ip_address ?? '',
        row.correlation_id ?? '',
        row.metadata ? JSON.stringify(row.metadata) : '',
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
