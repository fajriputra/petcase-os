import {
  assertPetParentCategoryAllowed,
  estimateReadingMinutes,
  isSafeMediaOrRelativeUrl,
  renderTiptapJsonToSafeHtml,
  sanitizeArticleHtml,
  sanitizeTiptapJson,
} from './article-richtext.util';

describe('article-richtext.util', () => {
  it('strips XSS scripts, event handlers, javascript: links, and unsafe iframes from HTML', () => {
    const dirty =
      '<h2>Judul Aman</h2><p onclick="alert(1)">Halo <a href="javascript:alert(2)">klik</a> <a href="https://pawsnora.com">resmi</a></p><script>evil()</script><iframe src="https://evil.com"></iframe><img src="data:image/svg+xml,<svg onload=alert(1)>" /><img src="/api/v1/public/media/abc.sig" alt="Anabul" />';
    const clean = sanitizeArticleHtml(dirty);
    expect(clean).toContain('<h2>Judul Aman</h2>');
    expect(clean).toContain('href="https://pawsnora.com"');
    expect(clean).toContain('rel="noopener noreferrer nofollow"');
    expect(clean).toContain('/api/v1/public/media/abc.sig');
    expect(clean).not.toContain('script');
    expect(clean).not.toContain('iframe');
    expect(clean).not.toContain('onclick');
    expect(clean).not.toContain('javascript:');
    expect(clean).not.toContain('data:image/svg+xml');
  });

  it('sanitizes Tiptap JSON AST and drops unsafe image/link protocols while rendering clean HTML', () => {
    const doc = sanitizeTiptapJson({
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: 'Persiapan Vaksinasi' }],
        },
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'Bawa buku vaksin',
              marks: [{ type: 'bold' }, { type: 'link', attrs: { href: 'javascript:alert(1)' } }],
            },
          ],
        },
        {
          type: 'image',
          attrs: { src: 'javascript:evil()', alt: 'bad' },
        },
        {
          type: 'image',
          attrs: { src: '/api/v1/public/media/tok.sig', alt: 'Kucing sehat' },
        },
        {
          type: 'taskList',
          content: [
            {
              type: 'taskItem',
              attrs: { checked: true },
              content: [
                { type: 'paragraph', content: [{ type: 'text', text: 'Pastikan suhu normal' }] },
              ],
            },
          ],
        },
      ],
    });

    const html = renderTiptapJsonToSafeHtml(doc);
    expect(html).toContain('<h2>Persiapan Vaksinasi</h2>');
    expect(html).toContain('<strong>Bawa buku vaksin</strong>');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('/api/v1/public/media/tok.sig');
    expect(html).toContain('type="checkbox"');
    expect(html).toContain('disabled="disabled"');
  });

  it('blocks medical categories for pet parents and allows community categories', () => {
    expect(() => assertPetParentCategoryAllowed('Cerita & Pengalaman')).not.toThrow();
    expect(() => assertPetParentCategoryAllowed('Tips Harian')).not.toThrow();
    expect(() => assertPetParentCategoryAllowed('Darurat IGD')).toThrow();
    expect(() => assertPetParentCategoryAllowed('Kesehatan & Vaksin')).toThrow();
  });

  it('estimates reading minutes accurately from Tiptap JSON', () => {
    const text = Array.from({ length: 420 }, () => 'kucing').join(' ');
    const { wordCount, readingMinutes } = estimateReadingMinutes({
      contentJson: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
      },
    });
    expect(wordCount).toBe(420);
    expect(readingMinutes).toBe(3);
  });

  it('clamps colspan (1..12) and rowspan (1..20) on td and th in raw HTML', () => {
    const html = sanitizeArticleHtml(
      '<table><tr><th colspan="999999" rowspan="500">H</th><td colspan="3" rowspan="4">OK</td><td colspan="-5" rowspan="abc">Bad</td></tr></table>',
    );
    expect(html).toContain('<th colspan="12" rowspan="20">H</th>');
    expect(html).toContain('<td colspan="3" rowspan="4">OK</td>');
    expect(html).toContain('<td>Bad</td>');
    expect(html).not.toContain('999999');
    expect(html).not.toContain('500');
  });

  it('preserves and clamps orderedList start attribute when rendering Tiptap JSON to HTML', () => {
    const doc = sanitizeTiptapJson({
      type: 'doc',
      content: [
        {
          type: 'orderedList',
          attrs: { start: 5 },
          content: [
            {
              type: 'listItem',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Langkah lima' }] }],
            },
          ],
        },
        {
          type: 'orderedList',
          attrs: { start: 999999 },
          content: [
            {
              type: 'listItem',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Terbatas' }] }],
            },
          ],
        },
      ],
    });
    const html = renderTiptapJsonToSafeHtml(doc);
    expect(html).toContain('<ol start="5"><li><p>Langkah lima</p></li></ol>');
    expect(html).toContain('<ol start="9999"><li><p>Terbatas</p></li></ol>');
  });

  it('blocks loopback, link-local, and RFC1918 private HTTPS image URLs while allowing safe URLs', () => {
    expect(isSafeMediaOrRelativeUrl('/api/v1/public/media/abc.sig')).toBe(true);
    expect(isSafeMediaOrRelativeUrl('https://cdn.pawsnora.com/photo.webp')).toBe(true);
    expect(isSafeMediaOrRelativeUrl('https://localhost/pixel.png')).toBe(false);
    expect(isSafeMediaOrRelativeUrl('https://127.0.0.1/pixel.png')).toBe(false);
    expect(isSafeMediaOrRelativeUrl('https://[::1]/pixel.png')).toBe(false);
    expect(isSafeMediaOrRelativeUrl('https://[::ffff:127.0.0.1]/pixel.png')).toBe(false);
    expect(isSafeMediaOrRelativeUrl('https://169.254.169.254/latest/meta-data')).toBe(false);
    expect(isSafeMediaOrRelativeUrl('https://10.0.0.5/internal.png')).toBe(false);
    expect(isSafeMediaOrRelativeUrl('https://192.168.1.50/internal.png')).toBe(false);
    expect(isSafeMediaOrRelativeUrl('https://172.16.0.1/internal.png')).toBe(false);
    expect(isSafeMediaOrRelativeUrl('https://172.31.255.254/internal.png')).toBe(false);
    expect(isSafeMediaOrRelativeUrl('https://user:pass@cdn.pawsnora.com/photo.webp')).toBe(false);

    const sanitized = sanitizeArticleHtml(
      '<img src="https://127.0.0.1/secret.png" alt="bad" /><img src="https://cdn.pawsnora.com/ok.png" alt="ok" />',
    );
    expect(sanitized).not.toContain('127.0.0.1');
    expect(sanitized).toContain('https://cdn.pawsnora.com/ok.png');
  });
});
