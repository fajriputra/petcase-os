import { resolveApiMediaUrl } from '@/lib/media-url';
import type { LegacyGuideSectionLike, RichTextHeadingItem } from './rich-text.types';

export function slugifyHeadingId(text: string, index: number): string {
  const base = text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return base ? `${base}-${index + 1}` : `bagian-${index + 1}`;
}

export function legacySectionsToHtml(sections: readonly LegacyGuideSectionLike[]): string {
  if (!sections || sections.length === 0) return '';
  const escape = (str: string) =>
    str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  return sections
    .map((sec) => {
      const parts: string[] = [];
      if (sec.heading.trim()) {
        parts.push(`<h2>${escape(sec.heading.trim())}</h2>`);
      }
      for (const p of sec.paragraphs) {
        if (p.trim()) parts.push(`<p>${escape(p.trim())}</p>`);
      }
      if (sec.checklist && sec.checklist.length > 0) {
        const items = sec.checklist
          .filter((item) => item.trim())
          .map(
            (item) =>
              `<li data-type="taskItem" data-checked="true"><label><input type="checkbox" disabled="disabled" checked="checked"></label><div><p>${escape(item.trim())}</p></div></li>`,
          )
          .join('');
        if (items) parts.push(`<ul data-type="taskList">${items}</ul>`);
      }
      return parts.join('');
    })
    .join('');
}

const DANGEROUS_PAIRED_TAGS_RE =
  /<(script|style|iframe|object|embed|svg|math|form|applet|frame|frameset|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
const DANGEROUS_SINGLE_TAGS_RE =
  /<\/?(?:script|style|iframe|object|embed|svg|math|base|meta|link|form|applet|frame|frameset|template)\b[^>]*>/gi;

function sanitizeTagAttributes(tagName: string, rawAttrs: string): string {
  const attrs: string[] = [];
  const attrRe =
    /([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`/]+)))?/g;
  let match: RegExpExecArray | null;

  while ((match = attrRe.exec(rawAttrs)) !== null) {
    const name = match[1]!;
    const lower = name.toLowerCase();
    if (/^on[a-z]+$/.test(lower) || lower === 'srcdoc' || lower === 'formaction') {
      continue;
    }

    const hasVal = match[2] !== undefined || match[3] !== undefined || match[4] !== undefined;
    if (!hasVal) {
      attrs.push(name);
      continue;
    }

    const quote = match[2] !== undefined ? '"' : match[3] !== undefined ? "'" : '"';
    let val = match[2] ?? match[3] ?? match[4] ?? '';

    if (lower === 'href' || lower === 'src' || lower === 'xlink:href' || lower === 'action') {
      const compact = Array.from(val)
        .filter((ch) => ch.charCodeAt(0) > 0x20)
        .join('');
      if (
        /^(?:javascript|vbscript|data):/i.test(compact) ||
        /^&#/i.test(compact) ||
        compact.startsWith('//')
      ) {
        val = lower === 'href' ? '#' : '';
      } else if (tagName === 'img' && lower === 'src' && val.trim().startsWith('/api/')) {
        val = resolveApiMediaUrl(val.trim()) ?? '';
      }
    }

    const escapedVal = quote === '"' ? val.replace(/"/g, '&quot;') : val.replace(/'/g, '&#39;');
    attrs.push(`${name}=${quote}${escapedVal}${quote}`);
  }

  const selfClose = /\/\s*$/.test(rawAttrs) ? ' /' : '';
  return attrs.length > 0 ? ` ${attrs.join(' ')}${selfClose}` : selfClose;
}

function sanitizeRichTextClientHtml(rawHtml: string): string {
  let clean = rawHtml;
  for (let pass = 0; pass < 3; pass += 1) {
    const next = clean
      .replace(DANGEROUS_PAIRED_TAGS_RE, '')
      .replace(DANGEROUS_SINGLE_TAGS_RE, '');
    if (next === clean) break;
    clean = next;
  }

  return clean.replace(
    /<([a-zA-Z][a-zA-Z0-9-]*)((?:[\s/][^>]*)?)>/g,
    (_full, tag: string, rawAttrs: string) => {
      if (!rawAttrs) return `<${tag}>`;
      const sanitizedAttrs = sanitizeTagAttributes(tag.toLowerCase(), rawAttrs);
      return `<${tag}${sanitizedAttrs}>`;
    },
  );
}

export function injectHeadingIdsAndExtractToc(rawHtml: string): {
  htmlWithIds: string;
  headings: RichTextHeadingItem[];
} {
  // Defense-in-depth tambahan di sisi klien (HTML utama sudah disanitasi sanitize-html di server)
  // sekaligus me-resolve <img src="/api/v1/..."> ke origin API lintas-origin.
  const hardenedHtml = sanitizeRichTextClientHtml(rawHtml);

  const headings: RichTextHeadingItem[] = [];
  let idx = 0;
  const htmlWithIds = hardenedHtml.replace(
    /<(h2|h3)(?:\s+[^>]*)?>([\s\S]*?)<\/\1>/gi,
    (_match, tag: string, inner: string) => {
      const plain = inner.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
      const level = tag.toLowerCase() === 'h3' ? 3 : 2;
      const id = slugifyHeadingId(plain, idx);
      idx += 1;
      if (plain) {
        headings.push({ id, level, text: plain });
      }
      return `<${tag.toLowerCase()} id="${id}">${inner}</${tag.toLowerCase()}>`;
    },
  );
  return { htmlWithIds, headings };
}

export function countWordsFromHtml(html: string): { wordCount: number; readingMinutes: number } {
  const plain = html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;/gi, ' ')
    .trim();
  if (!plain) return { wordCount: 0, readingMinutes: 1 };
  const words = plain.split(/\s+/).filter(Boolean);
  return {
    wordCount: words.length,
    readingMinutes: Math.max(1, Math.min(60, Math.ceil(words.length / 200))),
  };
}

export function richTextHtmlToPlainText(html: string | null | undefined): string {
  if (!html) return '';
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h2|h3|blockquote|tr)>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t\r\n]+/g, ' ')
    .trim();
}

export function plainTextToRichHtml(text: string | null | undefined): string {
  const trimmed = (text ?? '').trim();
  if (!trimmed) return '';
  const escape = (str: string) =>
    str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  return trimmed
    .split(/\n{2,}/)
    .map((paragraph) => `<p>${escape(paragraph).replace(/\n/g, '<br />')}</p>`)
    .join('');
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.readAsDataURL(file);
  });
}
