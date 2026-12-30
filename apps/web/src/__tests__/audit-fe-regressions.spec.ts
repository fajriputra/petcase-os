import { afterEach, describe, expect, it } from 'vitest';
import { resolveSafeGuideUrl } from '@/components/public/guides.constants';
import { injectHeadingIdsAndExtractToc } from '@/components/rich-text/rich-text.utils';
import { toAbsoluteMediaUrl } from '@/lib/seo';

describe('FE audit regressions (media URL resolution & HTML defense-in-depth)', () => {
  const origApiBase = process.env.NEXT_PUBLIC_API_BASE_URL;
  const origSitePublic = process.env.SITE_PUBLIC_URL;

  afterEach(() => {
    if (origApiBase === undefined) {
      delete process.env.NEXT_PUBLIC_API_BASE_URL;
    } else {
      process.env.NEXT_PUBLIC_API_BASE_URL = origApiBase;
    }
    if (origSitePublic === undefined) {
      delete process.env.SITE_PUBLIC_URL;
    } else {
      process.env.SITE_PUBLIC_URL = origSitePublic;
    }
  });

  it('resolveSafeGuideUrl resolves /api/ paths to API origin while keeping safe paths & rejecting unsafe schemes', () => {
    const resolved = resolveSafeGuideUrl('/api/v1/public/media/tok_abc');
    expect(resolved).toMatch(/^https?:\/\/[^/]+\/api\/v1\/public\/media\/tok_abc$/);
    expect(resolveSafeGuideUrl('/discover?business_type=VETERINARY_CLINIC')).toBe(
      '/discover?business_type=VETERINARY_CLINIC',
    );
    expect(resolveSafeGuideUrl('https://cdn.pawsnora.com/cover.webp')).toBe(
      'https://cdn.pawsnora.com/cover.webp',
    );
    expect(resolveSafeGuideUrl('//evil.example/x.png')).toBeNull();
    expect(resolveSafeGuideUrl('javascript:alert(1)')).toBeNull();
  });

  it('injectHeadingIdsAndExtractToc rewrites /api/v1/ img src and strips dangerous tags & event handlers', () => {
    const raw = [
      '<h2>Panduan Vaksin</h2>',
      '<p><img src="/api/v1/public/media/img_double" alt="Kucing"></p>',
      "<p><img alt='Anjing' src='/api/v1/public/media/img_single'></p>",
      '<img/onerror=alert(1) src="/api/v1/public/media/img_slash">',
      '<svg onload=alert(1)><circle r="10"/></svg>',
      '<embed src="https://evil.example/x.swf">',
      '<math><mtext>x</mtext></math>',
      '<base href="https://evil.example/">',
      '<meta http-equiv="refresh" content="0;url=https://evil.example">',
      '<link rel="stylesheet" href="https://evil.example/a.css">',
      '<form action="https://evil.example"><p>form</p></form>',
      '<a href="javascript:alert(1)" onclick=alert(2)>bad</a>',
      '<a href="//evil.example/phish">proto-rel</a>',
      '<ul data-type="taskList"><li data-type="taskItem"><label><input type="checkbox" disabled="disabled" checked="checked"></label><div><p>Task</p></div></li></ul>',
    ].join('');

    const { htmlWithIds, headings } = injectHeadingIdsAndExtractToc(raw);
    expect(headings).toHaveLength(1);
    expect(headings[0]?.text).toBe('Panduan Vaksin');

    // /api/v1/ images resolved to full API origin
    expect(htmlWithIds).toMatch(/src="https?:\/\/[^"]+\/api\/v1\/public\/media\/img_double"/);
    expect(htmlWithIds).toMatch(/src='https?:\/\/[^']+\/api\/v1\/public\/media\/img_single'/);
    expect(htmlWithIds).toMatch(/src="https?:\/\/[^"]+\/api\/v1\/public\/media\/img_slash"/);

    // Dangerous tags and event handlers stripped
    expect(htmlWithIds).not.toMatch(/<(?:svg|embed|math|base|meta|link|form)\b/i);
    expect(htmlWithIds).not.toMatch(/\bon(?:error|load|click)\s*=/i);
    expect(htmlWithIds).not.toContain('javascript:');
    expect(htmlWithIds).not.toContain('//evil.example');

    // TaskList checkbox input preserved
    expect(htmlWithIds).toContain('<input type="checkbox"');
  });

  it('toAbsoluteMediaUrl resolves /api/ paths against NEXT_PUBLIC_API_BASE_URL origin with site fallback', () => {
    process.env.SITE_PUBLIC_URL = 'https://pawsnora.com';
    process.env.NEXT_PUBLIC_API_BASE_URL = 'https://api.pawsnora.com/api/v1';

    expect(toAbsoluteMediaUrl('/api/v1/public/media/abc')).toBe(
      'https://api.pawsnora.com/api/v1/public/media/abc',
    );
    expect(toAbsoluteMediaUrl('/opengraph-image')).toBe('https://pawsnora.com/opengraph-image');
    expect(toAbsoluteMediaUrl('https://cdn.example.com/a.jpg')).toBe('https://cdn.example.com/a.jpg');
    expect(toAbsoluteMediaUrl('//evil.example/a.jpg')).toBeNull();
    expect(toAbsoluteMediaUrl('javascript:alert(1)')).toBeNull();

    // Relative NEXT_PUBLIC_API_BASE_URL falls back to SITE_PUBLIC_URL
    process.env.NEXT_PUBLIC_API_BASE_URL = '/api/v1';
    expect(toAbsoluteMediaUrl('/api/v1/public/media/abc')).toBe(
      'https://pawsnora.com/api/v1/public/media/abc',
    );
  });
});
