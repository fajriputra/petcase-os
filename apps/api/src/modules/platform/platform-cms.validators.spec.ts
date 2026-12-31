import { HttpStatus } from '@nestjs/common';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  FALLBACK_ANNOUNCEMENT_BANNER,
  FALLBACK_HOME_LANDING_SECTIONS,
  FALLBACK_LEGAL_DOCUMENTS,
  FALLBACK_PAWRENT_APP_CONTENT,
  FALLBACK_PLAN_PRESENTATIONS,
} from './platform-cms-extended.defaults';
import {
  isSafeCmsLinkHref,
  plainTextToRichBlock,
  sanitizeCmsRichTextBlock,
} from './platform-cms-richtext.util';
import { ALLOWED_CMS_ICON_KEYS, ALLOWED_SETTING_KEYS } from './platform-cms.constants';
import type {
  PlatformAboutConfig,
  PlatformAnnouncementBannerConfig,
  PlatformHelpGuidesConfig,
  PlatformHomeFaqItem,
  PlatformHomeLandingConfig,
  PlatformLegalDocumentsConfig,
  PlatformPawrentAppConfig,
  PlatformPlanPresentationsConfig,
} from './platform-cms.types';
import {
  buildAuditLogsCsv,
  validateSafeCoverImageUrl,
  validateSafeDiscoverHref,
  validateSiteSettingPayload,
} from './platform-cms.validators';

const COOLPAY_CODES = new Set(['QRIS', 'VA_BCA']);

function expect422DomainException(fn: () => unknown) {
  try {
    fn();
    throw new Error('Expected DomainException(422) to be thrown');
  } catch (err) {
    expect(err).toBeInstanceOf(DomainException);
    expect((err as DomainException).getStatus()).toBe(HttpStatus.UNPROCESSABLE_ENTITY);
  }
}

describe('platform-cms.validators (Wave 6D)', () => {
  it('menerima path relatif aman dan URL HTTPS publik', () => {
    expect(validateSafeDiscoverHref('/discover?type=VETERINARY_CLINIC')).toBe(
      '/discover?type=VETERINARY_CLINIC',
    );
    expect(validateSafeCoverImageUrl('/images/guides/vaksin.webp')).toBe(
      '/images/guides/vaksin.webp',
    );
    expect(validateSafeCoverImageUrl('https://cdn.pawsnora.id/guides/vaksin.webp')).toBe(
      'https://cdn.pawsnora.id/guides/vaksin.webp',
    );
    expect(validateSafeCoverImageUrl('   ')).toBeNull();
  });

  it('menolak open redirect (//evil.com, /\\evil.com, backslash) dan SSRF IPv4/IPv6/credentials dengan 422', () => {
    const blocked = [
      '//evil.com/phish',
      '/\\evil.com/phish',
      '/discover\\evil',
      'https://evil.com\\@pawsnora.id/x.png',
      'javascript:alert(1)',
      'http://cdn.pawsnora.id/img.png',
      'https://127.0.0.2/img.png',
      'https://0.0.0.0/img.png',
      'https://100.64.0.1/img.png',
      'https://app.localhost/img.png',
      'https://[::ffff:127.0.0.1]/img.png',
      'https://[fc00::1]/img.png',
      'https://[fe80::1]/img.png',
      'https://user:pass@cdn.pawsnora.id/img.png',
    ];

    for (const candidate of blocked) {
      expect422DomainException(() => validateSafeDiscoverHref(candidate));
      expect422DomainException(() => validateSafeCoverImageUrl(candidate));
    }
  });

  it('menetralkan formula injection CSV termasuk spasi awal dan newline/tab/CR', () => {
    const csv = buildAuditLogsCsv([
      {
        id: '1',
        organization_id: null,
        organization_name: '  =HYPERLINK("https://evil.com")',
        organization_slug: null,
        branch_id: null,
        actor_user_id: null,
        actor_email: '\n+cmd|calc',
        actor_name: '\t@SUM(1,2)',
        actor_type: 'PLATFORM_ADMIN',
        action: ' -1+1',
        resource_type: 'AuditLog',
        resource_id: '\rfoo',
        outcome: 'SUCCESS',
        ip_address: '1.2.3.4',
        correlation_id: 'corr-1',
        metadata: null,
        created_at: '2026-12-29T00:00:00.000Z',
      },
    ]);

    expect(csv).toContain(`"'  =HYPERLINK(""https://evil.com"")"`);
    expect(csv).toContain(`"'\n+cmd|calc"`);
    expect(csv).toContain(`"'\t@SUM(1,2)"`);
    expect(csv).toContain(`"' -1+1"`);
    expect(csv).toContain(`"'\rfoo"`);
  });
});

describe('platform-cms-richtext.util (Paket 1 & 2 WYSIWYG sanitization)', () => {
  it('validates link hrefs strictly (relative, https, http, mailto only)', () => {
    expect(isSafeCmsLinkHref('/discover?city=jakarta')).toBe(true);
    expect(isSafeCmsLinkHref('https://pawsnora.id/docs')).toBe(true);
    expect(isSafeCmsLinkHref('http://example.org/info')).toBe(true);
    expect(isSafeCmsLinkHref('mailto:hellopawsnora@gmail.com')).toBe(true);

    expect(isSafeCmsLinkHref('javascript:alert(1)')).toBe(false);
    expect(isSafeCmsLinkHref('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isSafeCmsLinkHref('vbscript:msgbox(1)')).toBe(false);
    expect(isSafeCmsLinkHref('//evil.com/phish')).toBe(false);
    expect(isSafeCmsLinkHref('/\\evil.com')).toBe(false);
    expect(isSafeCmsLinkHref('https://user:pass@pawsnora.id')).toBe(false);
  });

  it('returns undefined when optional rich text block is omitted and throws 422 when required', () => {
    expect(sanitizeCmsRichTextBlock(undefined, 'Ringkasan', 'mini')).toBeUndefined();
    expect(sanitizeCmsRichTextBlock(null, 'Ringkasan', 'inline')).toBeUndefined();
    expect422DomainException(() =>
      sanitizeCmsRichTextBlock(undefined, 'Kebijakan Privasi', 'full', { required: true }),
    );
    expect422DomainException(() =>
      sanitizeCmsRichTextBlock({ html: '<script>evil()</script>' }, 'Legal', 'full', {
        required: true,
      }),
    );
  });

  it('strips XSS (<script>, onerror, javascript:/data:/vbscript: links) and forces rel="noopener noreferrer" in full mode', () => {
    const dirtyHtml = [
      '<h2>1. Privasi UU PDP</h2>',
      '<h3>1.1 Cakupan</h3>',
      '<p onclick="alert(1)">Hubungi <a href="mailto:hellopawsnora@gmail.com">email kami</a>, ',
      '<a href="/help">bantuan</a>, <a href="https://pawsnora.id">situs resmi</a>, ',
      '<a href="javascript:alert(2)">klik jahat</a>, ',
      '<a href="data:text/html,xss">data jahat</a>, dan ',
      '<a href="vbscript:evil()">vb jahat</a>.</p>',
      '<script>window.evil()</script>',
      '<img src="x" onerror="alert(3)" />',
      '<table><thead><tr><th colspan="99">Kolom</th></tr></thead><tbody><tr><td rowspan="50">Isi</td></tr></tbody></table>',
      '<blockquote>Kutipan resmi</blockquote><hr>',
    ].join('');

    const res = sanitizeCmsRichTextBlock({ html: dirtyHtml }, 'Kebijakan Privasi', 'full', {
      required: true,
    });

    expect(res).toBeDefined();
    expect(res!.json).toBeNull();
    expect(res!.html).toContain('<h2>1. Privasi UU PDP</h2>');
    expect(res!.html).toContain('<h3>1.1 Cakupan</h3>');
    expect(res!.html).toContain('href="mailto:hellopawsnora@gmail.com"');
    expect(res!.html).toContain('href="/help"');
    expect(res!.html).toContain('href="https://pawsnora.id" target="_blank" rel="noopener noreferrer"');
    expect(res!.html).toContain('<th colspan="12">Kolom</th>');
    expect(res!.html).toContain('<td rowspan="20">Isi</td>');
    expect(res!.html).toContain('<blockquote>Kutipan resmi</blockquote>');
    expect(res!.html).toContain('<hr />');
    expect(res!.html).not.toContain('<script');
    expect(res!.html).not.toContain('onerror');
    expect(res!.html).not.toContain('onclick');
    expect(res!.html).not.toContain('<img');
    expect(res!.html).not.toContain('javascript:');
    expect(res!.html).not.toContain('data:text/html');
    expect(res!.html).not.toContain('vbscript:');
    expect(res!.plainText).toContain('1. Privasi UU PDP');
    expect(res!.plainText).toContain('email kami');
  });

  it('strips <h2>, <table>, <img>, <code> in mini mode while allowing lists & inline formatting', () => {
    const htmlInput =
      '<h2>Heading Terlarang</h2><table><tr><td>Sel</td></tr></table><img src="/a.png" onerror="alert(1)" /><ul><li>Poin <strong>penting</strong></li></ul><p>Teks <em>miring</em> <u>garis bawah</u> <s>coret</s> <a href="https://pawsnora.id">link</a></p>';

    const res = sanitizeCmsRichTextBlock({ html: htmlInput }, 'Detail Panduan', 'mini');
    expect(res).toBeDefined();
    expect(res!.html).not.toContain('<h2');
    expect(res!.html).not.toContain('<table');
    expect(res!.html).not.toContain('<img');
    expect(res!.html).not.toContain('onerror');
    expect(res!.html).toContain('<ul><li>Poin <strong>penting</strong></li></ul>');
    expect(res!.html).toContain('<em>miring</em>');
    expect(res!.html).toContain('<u>garis bawah</u>');
    expect(res!.html).toContain('<s>coret</s>');
    expect(res!.html).toContain('rel="noopener noreferrer"');
  });

  it('strips <ul>, <ol>, <li>, <h2>, <s> in inline mode and sanitizes Tiptap JSON AST', () => {
    const htmlInput =
      '<h2>Judul</h2><ul><li>Item A</li></ul><p><strong>Promo</strong> <em>spesial</em> <u>hari ini</u> <s>coret</s> <a href="javascript:alert(1)">bad</a> <a href="/community">Komunitas</a></p>';

    const htmlRes = sanitizeCmsRichTextBlock({ html: htmlInput }, 'Pesan Banner', 'inline');
    expect(htmlRes).toBeDefined();
    expect(htmlRes!.html).not.toContain('<ul');
    expect(htmlRes!.html).not.toContain('<li');
    expect(htmlRes!.html).not.toContain('<h2');
    expect(htmlRes!.html).not.toContain('<s>');
    expect(htmlRes!.html).not.toContain('<span');
    expect(htmlRes!.html).not.toContain('javascript:');
    expect(htmlRes!.html).toContain('<strong>Promo</strong>');
    expect(htmlRes!.html).toContain('<a href="/community">Komunitas</a>');

    const jsonOnlyRes = sanitizeCmsRichTextBlock(
      {
        json: {
          type: 'doc',
          content: [
            {
              type: 'bulletList',
              content: [
                {
                  type: 'listItem',
                  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Dihapus' }] }],
                },
              ],
            },
            {
              type: 'paragraph',
              content: [
                {
                  type: 'text',
                  text: 'Promo aman',
                  marks: [
                    { type: 'bold' },
                    { type: 'strike' },
                    { type: 'link', attrs: { href: 'javascript:alert(9)' } },
                  ],
                },
                {
                  type: 'text',
                  text: ' buka web',
                  marks: [{ type: 'link', attrs: { href: 'https://pawsnora.id' } }],
                },
              ],
            },
          ],
        },
      },
      'Ringkasan Modul',
      'inline',
    );

    expect(jsonOnlyRes).toBeDefined();
    expect(jsonOnlyRes!.html).not.toContain('<ul');
    expect(jsonOnlyRes!.html).not.toContain('<s>');
    expect(jsonOnlyRes!.html).not.toContain('javascript:');
    expect(jsonOnlyRes!.html).toContain('<strong>Promo aman</strong>');
    expect(jsonOnlyRes!.html).toContain(
      '<a href="https://pawsnora.id" target="_blank" rel="noopener noreferrer"> buka web</a>',
    );
    expect(jsonOnlyRes!.plainText).toBe('Promo aman buka web');
  });

  it('rejects deeply nested Tiptap JSON and oversized plain text', () => {
    let deep: Record<string, unknown> = { type: 'text', text: 'leaf' };
    for (let i = 0; i < 18; i += 1) {
      deep = { type: 'blockquote', content: [deep] };
    }
    expect422DomainException(() =>
      sanitizeCmsRichTextBlock({ json: { type: 'doc', content: [deep] } }, 'Legal', 'full'),
    );
    expect422DomainException(() =>
      sanitizeCmsRichTextBlock(
        { html: '<p>Teks ini terlalu panjang untuk batas karakter.</p>' },
        'Banner',
        'inline',
        { maxPlainChars: 15 },
      ),
    );
  });

  it('converts plain text to valid rich block cleanly', () => {
    const block = plainTextToRichBlock('Paragraf satu & aman.\n\nParagraf dua.');
    expect(block.html).toBe('<p>Paragraf satu &amp; aman.</p><p>Paragraf dua.</p>');
    expect(block.json).toEqual({
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Paragraf satu & aman.' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Paragraf dua.' }] },
      ],
    });
  });
});

describe('platform-cms.validators (Paket 1 & 2 CMS settings)', () => {
  it('registers all 11 CMS setting keys and 31 Lucide icon keys', () => {
    expect(ALLOWED_SETTING_KEYS.size).toBe(11);
    for (const key of [
      'announcement_banner',
      'legal_documents',
      'plan_presentations',
      'pawrent_app_content',
      'home_landing_sections',
    ]) {
      expect(ALLOWED_SETTING_KEYS.has(key)).toBe(true);
    }
    expect(ALLOWED_CMS_ICON_KEYS.size).toBe(31);
  });

  it('accepts all fallback default payloads cleanly through validateSiteSettingPayload', () => {
    expect(() =>
      validateSiteSettingPayload('announcement_banner', FALLBACK_ANNOUNCEMENT_BANNER, COOLPAY_CODES),
    ).not.toThrow();
    expect(() =>
      validateSiteSettingPayload('legal_documents', FALLBACK_LEGAL_DOCUMENTS, COOLPAY_CODES),
    ).not.toThrow();
    expect(() =>
      validateSiteSettingPayload('plan_presentations', FALLBACK_PLAN_PRESENTATIONS, COOLPAY_CODES),
    ).not.toThrow();
    expect(() =>
      validateSiteSettingPayload('pawrent_app_content', FALLBACK_PAWRENT_APP_CONTENT, COOLPAY_CODES),
    ).not.toThrow();
    expect(() =>
      validateSiteSettingPayload(
        'home_landing_sections',
        FALLBACK_HOME_LANDING_SECTIONS,
        COOLPAY_CODES,
      ),
    ).not.toThrow();
  });

  it('auto-syncs plain text fields from *_rich in about_content, help_guides, and home_faqs', () => {
    const about = validateSiteSettingPayload(
      'about_content',
      {
        eyebrow: 'Tentang Pawsnora',
        headline: 'Platform Digital Pet Care Indonesia',
        lead: 'teks lama',
        lead_rich: {
          html: '<p>Paragraf <strong>baru</strong> yang disinkronkan otomatis.</p><script>evil()</script>',
          json: null,
        },
        b2b_title: 'Mitra Bisnis',
        b2b_description: 'lama',
        b2b_description_rich: {
          html: '<h2>Diabaikan</h2><p>Sistem operasional klinik dan petshop modern.</p>',
          json: null,
        },
        b2c_title: 'Pemilik Hewan',
        b2c_description: 'Akses direktori, booking, dan buku vaksin digital gratis.',
      },
      COOLPAY_CODES,
    ) as unknown as PlatformAboutConfig;

    expect(about.lead).toBe('Paragraf baru yang disinkronkan otomatis.');
    expect(about.lead_rich?.html).toBe(
      '<p>Paragraf <strong>baru</strong> yang disinkronkan otomatis.</p>',
    );
    expect(about.b2b_description).toContain('Sistem operasional klinik dan petshop modern.');
    expect(about.b2b_description_rich?.html).not.toContain('<h2');
    expect(about.b2c_description_rich).toBeUndefined();

    const guides = validateSiteSettingPayload(
      'help_guides',
      {
        headline: 'Pusat Bantuan Pawsnora',
        business_guides: [
          {
            title: 'Atur Cabang',
            detail: 'lama',
            detail_rich: {
              html: '<p>Buka menu <strong>Pengaturan Cabang</strong> lalu simpan.</p>',
              json: null,
            },
          },
        ],
        pawrent_guides: [
          {
            title: 'Booking Online',
            detail: 'Pilih cabang terdekat dan tentukan jadwal kunjungan Anda.',
          },
        ],
      },
      COOLPAY_CODES,
    ) as unknown as PlatformHelpGuidesConfig;

    expect(guides.business_guides[0]?.detail).toBe('Buka menu Pengaturan Cabang lalu simpan.');
    expect(guides.business_guides[0]?.detail_rich?.html).toContain('<strong>Pengaturan Cabang</strong>');
    expect(guides.pawrent_guides[0]?.detail_rich).toBeUndefined();

    const faqs = validateSiteSettingPayload(
      'home_faqs',
      [
        {
          id: 'trial',
          question: 'Apakah ada uji coba gratis?',
          answer: 'lama',
          answer_rich: {
            html: '<p>Ya, tersedia <strong>uji coba gratis 14 hari</strong> tanpa kartu kredit.</p>',
            json: null,
          },
        },
      ],
      COOLPAY_CODES,
    ) as unknown as PlatformHomeFaqItem[];

    expect(faqs[0]?.answer).toBe('Ya, tersedia uji coba gratis 14 hari tanpa kartu kredit.');
    expect(faqs[0]?.answer_rich?.html).toContain('<strong>uji coba gratis 14 hari</strong>');
  });

  it('validates announcement_banner tone, booleans, inline rich text, and safe cta_href', () => {
    const valid = validateSiteSettingPayload(
      'announcement_banner',
      {
        is_active: true,
        badge: 'Promo Baru',
        title: 'Fitur Komunitas Anabul Hadir',
        message: 'lama',
        message_rich: {
          html: '<ul><li>Dibuang</li></ul><p>Gabung di <strong>Komunitas Anabul</strong> sekarang!</p>',
          json: null,
        },
        cta_label: 'Lihat Komunitas',
        cta_href: '/community',
        tone: 'info',
        show_on_web: true,
        show_on_mobile: false,
      },
      COOLPAY_CODES,
    ) as unknown as PlatformAnnouncementBannerConfig;

    expect(valid.tone).toBe('info');
    expect(valid.message_rich?.html).not.toContain('<ul');
    expect(valid.message).toContain('Gabung di Komunitas Anabul sekarang!');

    // Invalid tone
    expect422DomainException(() =>
      validateSiteSettingPayload(
        'announcement_banner',
        { ...FALLBACK_ANNOUNCEMENT_BANNER, tone: 'danger' },
        COOLPAY_CODES,
      ),
    );
    // Unsafe CTA href
    expect422DomainException(() =>
      validateSiteSettingPayload(
        'announcement_banner',
        { ...FALLBACK_ANNOUNCEMENT_BANNER, cta_href: 'javascript:alert(1)' },
        COOLPAY_CODES,
      ),
    );
    expect422DomainException(() =>
      validateSiteSettingPayload(
        'announcement_banner',
        { ...FALLBACK_ANNOUNCEMENT_BANNER, cta_href: 'https://127.0.0.1/admin' },
        COOLPAY_CODES,
      ),
    );
    // Empty CTA href allowed
    expect(() =>
      validateSiteSettingPayload(
        'announcement_banner',
        { ...FALLBACK_ANNOUNCEMENT_BANNER, cta_label: '', cta_href: '' },
        COOLPAY_CODES,
      ),
    ).not.toThrow();
  });

  it('validates legal_documents requiring non-empty full rich text for both privacy and terms', () => {
    const valid = validateSiteSettingPayload(
      'legal_documents',
      {
        privacy: {
          eyebrow: 'UU PDP',
          title: 'Kebijakan Privasi',
          updated_label: 'Desember 2026',
          content_rich: {
            html: '<h2>Privasi</h2><p>Data aman.</p><script>bad()</script>',
            json: null,
          },
        },
        terms: FALLBACK_LEGAL_DOCUMENTS.terms,
      },
      COOLPAY_CODES,
    ) as unknown as PlatformLegalDocumentsConfig;

    expect(valid.privacy.content_rich.html).toBe('<h2>Privasi</h2><p>Data aman.</p>');

    // Missing terms.content_rich
    expect422DomainException(() =>
      validateSiteSettingPayload(
        'legal_documents',
        {
          privacy: FALLBACK_LEGAL_DOCUMENTS.privacy,
          terms: {
            eyebrow: 'Legal',
            title: 'Syarat Ketentuan',
            updated_label: 'Desember 2026',
            content_rich: { html: '<script>onlyXss()</script>', json: null },
          },
        },
        COOLPAY_CODES,
      ),
    );
  });

  it('validates plan_presentations requiring all 3 canonical codes, valid features, and hardware_tier_label', () => {
    const reordered = validateSiteSettingPayload(
      'plan_presentations',
      {
        items: [
          FALLBACK_PLAN_PRESENTATIONS.items[2],
          FALLBACK_PLAN_PRESENTATIONS.items[0],
          FALLBACK_PLAN_PRESENTATIONS.items[1],
        ],
      },
      COOLPAY_CODES,
    ) as unknown as PlatformPlanPresentationsConfig;

    expect(reordered.items.map((i) => i.code)).toEqual([
      'PETSHOP_STARTER',
      'CLINIC_PRO',
      'HOSPITAL_ENTERPRISE',
    ]);

    // Missing canonical plan
    expect422DomainException(() =>
      validateSiteSettingPayload(
        'plan_presentations',
        { items: FALLBACK_PLAN_PRESENTATIONS.items.slice(0, 2) },
        COOLPAY_CODES,
      ),
    );
    // Unknown plan code
    expect422DomainException(() =>
      validateSiteSettingPayload(
        'plan_presentations',
        {
          items: [
            ...FALLBACK_PLAN_PRESENTATIONS.items.slice(0, 2),
            { ...FALLBACK_PLAN_PRESENTATIONS.items[2], code: 'CUSTOM_UNKNOWN' },
          ],
        },
        COOLPAY_CODES,
      ),
    );
    // Empty features list
    expect422DomainException(() =>
      validateSiteSettingPayload(
        'plan_presentations',
        {
          items: [
            { ...FALLBACK_PLAN_PRESENTATIONS.items[0], features: [] },
            FALLBACK_PLAN_PRESENTATIONS.items[1],
            FALLBACK_PLAN_PRESENTATIONS.items[2],
          ],
        },
        COOLPAY_CODES,
      ),
    );
  });

  it('validates pawrent_app_content icon keys, pillar rich text, and account deletion rich text', () => {
    const sanitized = validateSiteSettingPayload(
      'pawrent_app_content',
      {
        ...FALLBACK_PAWRENT_APP_CONTENT,
        account_deletion_info: 'lama',
        account_deletion_info_rich: {
          html: '<p>Pengajuan hapus akun memiliki <strong>masa tenggang 14 hari</strong> sesuai UU PDP.</p>',
          json: null,
        },
      },
      COOLPAY_CODES,
    ) as unknown as PlatformPawrentAppConfig;

    expect(sanitized.account_deletion_info).toBe(
      'Pengajuan hapus akun memiliki masa tenggang 14 hari sesuai UU PDP.',
    );

    // Disallowed icon_key in app_features
    expect422DomainException(() =>
      validateSiteSettingPayload(
        'pawrent_app_content',
        {
          ...FALLBACK_PAWRENT_APP_CONTENT,
          app_features: [
            { ...FALLBACK_PAWRENT_APP_CONTENT.app_features[0], icon_key: 'UnknownIcon' },
          ],
        },
        COOLPAY_CODES,
      ),
    );
    // Empty mobile_about_pillars allowed (0..6)
    expect(() =>
      validateSiteSettingPayload(
        'pawrent_app_content',
        { ...FALLBACK_PAWRENT_APP_CONTENT, mobile_about_pillars: [] },
        COOLPAY_CODES,
      ),
    ).not.toThrow();
  });

  it('validates home_landing_sections module tabs, inline summary_rich, preview items, and icon keys', () => {
    const sanitized = validateSiteSettingPayload(
      'home_landing_sections',
      {
        ...FALLBACK_HOME_LANDING_SECTIONS,
        modules: [
          {
            ...FALLBACK_HOME_LANDING_SECTIONS.modules[0],
            summary: 'lama',
            summary_rich: {
              html: '<p>Kelola <strong>antrean grooming</strong> bebas bentrok meja &amp; groomer.</p>',
              json: null,
            },
          },
        ],
      },
      COOLPAY_CODES,
    ) as unknown as PlatformHomeLandingConfig;

    expect(sanitized.modules[0]?.summary).toBe(
      'Kelola antrean grooming bebas bentrok meja & groomer.',
    );
    expect(sanitized.modules[0]?.summary_rich?.html).toContain('<strong>antrean grooming</strong>');

    // Disallowed icon_key in modules
    expect422DomainException(() =>
      validateSiteSettingPayload(
        'home_landing_sections',
        {
          ...FALLBACK_HOME_LANDING_SECTIONS,
          modules: [{ ...FALLBACK_HOME_LANDING_SECTIONS.modules[0], icon_key: 'ScriptInjection' }],
        },
        COOLPAY_CODES,
      ),
    );
    // Empty modules rejected
    expect422DomainException(() =>
      validateSiteSettingPayload(
        'home_landing_sections',
        { ...FALLBACK_HOME_LANDING_SECTIONS, modules: [] },
        COOLPAY_CODES,
      ),
    );
  });
});
